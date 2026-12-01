using Split.Services;

namespace Split.Tests;

public class BalanceCalculatorTests
{
    private static LedgerExpense Expense(int payer, decimal amount, params (int userId, decimal share)[] shares) =>
        new(payer, amount, shares.Select(s => new LedgerShare(s.userId, s.share)).ToList());

    private static Dictionary<int, decimal> Balances(IReadOnlyDictionary<int, MemberBalance> balances) =>
        balances.ToDictionary(b => b.Key, b => b.Value.Balance);

    [Fact]
    public void Balance_IsPaidMinusOwed()
    {
        // 1 ödedi 90, üç kişi eşit
        var balances = Balances(BalanceCalculator.ComputeBalances(
            new[] { 1, 2, 3 },
            new[] { Expense(1, 90m, (1, 30m), (2, 30m), (3, 30m)) },
            Array.Empty<LedgerSettlement>()));

        Assert.Equal(60m, balances[1]);
        Assert.Equal(-30m, balances[2]);
        Assert.Equal(-30m, balances[3]);
        Assert.Equal(0m, balances.Values.Sum());
    }

    [Fact]
    public void ConfirmedSettlementReducesDebt()
    {
        var balances = Balances(BalanceCalculator.ComputeBalances(
            new[] { 1, 2 },
            new[] { Expense(1, 100m, (1, 50m), (2, 50m)) },
            new[] { new LedgerSettlement(2, 1, 20m) }));

        Assert.Equal(30m, balances[1]);
        Assert.Equal(-30m, balances[2]);
    }

    [Fact]
    public void MemberWithoutExpensesHasZeroBalance()
    {
        var balances = Balances(BalanceCalculator.ComputeBalances(
            new[] { 1, 2, 3 },
            new[] { Expense(1, 50m, (1, 25m), (2, 25m)) },
            Array.Empty<LedgerSettlement>()));

        Assert.Equal(0m, balances[3]);
    }

    [Fact]
    public void LateJoinerDoesNotShareEarlierExpenses()
    {
        // 3 numara sonradan katıldı; ilk harcamada payı yok.
        var balances = Balances(BalanceCalculator.ComputeBalances(
            new[] { 1, 2, 3 },
            new[]
            {
                Expense(1, 100m, (1, 50m), (2, 50m)),
                Expense(3, 30m, (1, 10m), (2, 10m), (3, 10m))
            },
            Array.Empty<LedgerSettlement>()));

        Assert.Equal(40m, balances[1]);
        Assert.Equal(-60m, balances[2]);
        Assert.Equal(20m, balances[3]);
    }

    [Fact]
    public void MinimizeTransfers_SettlesEveryone()
    {
        var balances = new Dictionary<int, decimal> { [1] = 60m, [2] = -30m, [3] = -30m };

        var transfers = BalanceCalculator.MinimizeTransfers(balances);

        Assert.Equal(2, transfers.Count);
        Assert.All(transfers, t => Assert.Equal(1, t.ToUserId));
        Assert.Equal(60m, transfers.Sum(t => t.Amount));
    }

    [Fact]
    public void MinimizeTransfers_PrefersExactMatches()
    {
        // Açgözlü eşleştirme 3 transfer üretirdi; birebir eşleşmelerle 2 yeterli.
        var balances = new Dictionary<int, decimal> { [1] = 70m, [2] = 30m, [3] = -30m, [4] = -70m };

        var transfers = BalanceCalculator.MinimizeTransfers(balances);

        Assert.Equal(2, transfers.Count);
        Assert.Contains(new SuggestedTransfer(3, 2, 30m), transfers);
        Assert.Contains(new SuggestedTransfer(4, 1, 70m), transfers);
    }

    [Fact]
    public void MinimizeTransfers_AtMostNMinusOne()
    {
        var balances = new Dictionary<int, decimal>
        {
            [1] = 100m, [2] = 45.5m, [3] = -20.25m, [4] = -60m, [5] = -65.25m
        };

        var transfers = BalanceCalculator.MinimizeTransfers(balances);

        Assert.True(transfers.Count <= balances.Count - 1);
        AssertSettles(balances, transfers);
    }

    [Fact]
    public void MinimizeTransfers_EmptyWhenAllSettled()
    {
        var balances = new Dictionary<int, decimal> { [1] = 0m, [2] = 0m };
        Assert.Empty(BalanceCalculator.MinimizeTransfers(balances));
    }

    [Fact]
    public void MinimizeTransfers_RandomGroupsAlwaysSettle()
    {
        var random = new Random(42);
        for (var round = 0; round < 200; round++)
        {
            var memberCount = random.Next(2, 9);
            var members = Enumerable.Range(1, memberCount).ToArray();
            var expenses = new List<LedgerExpense>();

            for (var e = 0; e < random.Next(1, 12); e++)
            {
                var amount = random.Next(1, 500_00) / 100m;
                var participants = members.Where(_ => random.NextDouble() < 0.7).ToList();
                if (participants.Count == 0) participants.Add(members[0]);

                var shares = Money.Allocate(amount, participants.Select(_ => 1m).ToList());
                expenses.Add(new LedgerExpense(
                    members[random.Next(memberCount)], amount,
                    participants.Select((p, i) => new LedgerShare(p, shares[i])).ToList()));
            }

            var balances = BalanceCalculator.ComputeBalances(members, expenses, Array.Empty<LedgerSettlement>())
                .ToDictionary(b => b.Key, b => b.Value.Balance);

            Assert.Equal(0m, balances.Values.Sum());

            var transfers = BalanceCalculator.MinimizeTransfers(balances);
            Assert.True(transfers.Count <= memberCount - 1);
            AssertSettles(balances, transfers);
        }
    }

    private static void AssertSettles(IReadOnlyDictionary<int, decimal> balances, IEnumerable<SuggestedTransfer> transfers)
    {
        var remaining = balances.ToDictionary(b => b.Key, b => b.Value);
        foreach (var t in transfers)
        {
            Assert.True(t.Amount > 0);
            remaining[t.FromUserId] += t.Amount;
            remaining[t.ToUserId] -= t.Amount;
        }
        Assert.All(remaining.Values, v => Assert.Equal(0m, v));
    }
}
