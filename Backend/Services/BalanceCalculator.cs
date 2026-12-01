namespace Split.Services;

public record LedgerShare(int UserId, decimal Amount);

public record LedgerExpense(int PaidByUserId, decimal Amount, IReadOnlyCollection<LedgerShare> Shares);

public record LedgerSettlement(int FromUserId, int ToUserId, decimal Amount);

public record MemberBalance(int UserId, decimal Paid, decimal Owed, decimal Sent, decimal Received)
{
    /// <summary>Pozitif: alacaklı, negatif: borçlu.</summary>
    public decimal Balance => Paid - Owed + Sent - Received;
}

public record SuggestedTransfer(int FromUserId, int ToUserId, decimal Amount);

/// <summary>
/// Grup bakiyesi ve borç kapatma önerileri. Veritabanından bağımsız, saf hesaplama.
/// Bakiye = ödediği − payına düşen + gönderdiği onaylı ödeme − aldığı onaylı ödeme.
/// </summary>
public static class BalanceCalculator
{
    public static IReadOnlyDictionary<int, MemberBalance> ComputeBalances(
        IEnumerable<int> memberIds,
        IEnumerable<LedgerExpense> expenses,
        IEnumerable<LedgerSettlement> confirmedSettlements)
    {
        var paid = new Dictionary<int, decimal>();
        var owed = new Dictionary<int, decimal>();
        var sent = new Dictionary<int, decimal>();
        var received = new Dictionary<int, decimal>();
        var ids = new SortedSet<int>(memberIds);

        static void Add(Dictionary<int, decimal> target, int userId, decimal amount) =>
            target[userId] = target.GetValueOrDefault(userId) + amount;

        foreach (var expense in expenses)
        {
            Add(paid, expense.PaidByUserId, expense.Amount);
            ids.Add(expense.PaidByUserId);

            foreach (var share in expense.Shares)
            {
                Add(owed, share.UserId, share.Amount);
                ids.Add(share.UserId);
            }
        }

        foreach (var settlement in confirmedSettlements)
        {
            Add(sent, settlement.FromUserId, settlement.Amount);
            Add(received, settlement.ToUserId, settlement.Amount);
            ids.Add(settlement.FromUserId);
            ids.Add(settlement.ToUserId);
        }

        return ids.ToDictionary(
            id => id,
            id => new MemberBalance(
                id,
                Money.Round(paid.GetValueOrDefault(id)),
                Money.Round(owed.GetValueOrDefault(id)),
                Money.Round(sent.GetValueOrDefault(id)),
                Money.Round(received.GetValueOrDefault(id))));
    }

    /// <summary>
    /// Bakiyeleri kapatan transfer listesini üretir: önce birebir eşleşen borçlu/alacaklı çiftleri,
    /// sonra en büyük borçluyu en büyük alacaklıyla eşleştirir. En fazla (kişi sayısı − 1) transfer çıkar.
    /// Hesap kuruş (tam sayı) üzerinden yapılır; sonuç deterministiktir.
    /// </summary>
    public static IReadOnlyList<SuggestedTransfer> MinimizeTransfers(IReadOnlyDictionary<int, decimal> balances)
    {
        var debtors = new List<(int UserId, long Cents)>();
        var creditors = new List<(int UserId, long Cents)>();

        foreach (var (userId, balance) in balances.OrderBy(kvp => kvp.Key))
        {
            var cents = Money.ToCents(balance);
            if (cents < 0) debtors.Add((userId, -cents));
            else if (cents > 0) creditors.Add((userId, cents));
        }

        var transfers = new List<SuggestedTransfer>();

        // 1) Tutarı birebir eşleşen çiftler tek transferle kapanır.
        foreach (var debtor in debtors.ToList())
        {
            var matchIndex = creditors.FindIndex(c => c.Cents == debtor.Cents);
            if (matchIndex < 0) continue;

            transfers.Add(new SuggestedTransfer(debtor.UserId, creditors[matchIndex].UserId, Money.FromCents(debtor.Cents)));
            creditors.RemoveAt(matchIndex);
            debtors.Remove(debtor);
        }

        // 2) Kalanlar: en büyük borçlu → en büyük alacaklı.
        while (debtors.Count > 0 && creditors.Count > 0)
        {
            var debtorIndex = IndexOfLargest(debtors);
            var creditorIndex = IndexOfLargest(creditors);
            var debtor = debtors[debtorIndex];
            var creditor = creditors[creditorIndex];
            var cents = Math.Min(debtor.Cents, creditor.Cents);

            transfers.Add(new SuggestedTransfer(debtor.UserId, creditor.UserId, Money.FromCents(cents)));

            if (debtor.Cents == cents) debtors.RemoveAt(debtorIndex);
            else debtors[debtorIndex] = (debtor.UserId, debtor.Cents - cents);

            if (creditor.Cents == cents) creditors.RemoveAt(creditorIndex);
            else creditors[creditorIndex] = (creditor.UserId, creditor.Cents - cents);
        }

        return transfers;
    }

    private static int IndexOfLargest(List<(int UserId, long Cents)> items)
    {
        var best = 0;
        for (var i = 1; i < items.Count; i++)
        {
            if (items[i].Cents > items[best].Cents ||
                (items[i].Cents == items[best].Cents && items[i].UserId < items[best].UserId))
                best = i;
        }
        return best;
    }
}
