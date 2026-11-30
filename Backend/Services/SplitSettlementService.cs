using Split.Models;

namespace Split.Services;

public class SplitSettlementService
{
    public Dictionary<string, decimal> Calculate(List<User> users, List<Expense> expenses)
    {
        var balances = users.ToDictionary(u => u.Name, _ => 0m);

        foreach (var expense in expenses)
        {
            if (expense.User == null) continue;
            if (!balances.ContainsKey(expense.User.Name)) continue;

            balances[expense.User.Name] += expense.Amount;
        }

        var total     = balances.Values.Sum();
        var perPerson = users.Count > 0 ? total / users.Count : 0m;

        return balances.ToDictionary(
            kvp => kvp.Key,
            kvp => kvp.Value - perPerson
        );
    }

    public List<TransferView> CalculateTransfers(List<User> users, List<Expense> expenses, List<Payment>? paidPayments = null)
    {
        var balances = users.ToDictionary(u => u.Id, _ => 0m);
        var names = users.ToDictionary(u => u.Id, u => u.Name);

        foreach (var expense in expenses)
        {
            if (!balances.ContainsKey(expense.UserId)) continue;
            balances[expense.UserId] += expense.Amount;
        }

        var total = expenses.Sum(e => e.Amount);
        var perPerson = users.Count > 0 ? total / users.Count : 0m;

        foreach (var user in users)
        {
            balances[user.Id] -= perPerson;
        }

        foreach (var payment in paidPayments ?? new List<Payment>())
        {
            if (!payment.IsPaid) continue;
            if (!balances.ContainsKey(payment.FromUserId) || !balances.ContainsKey(payment.ToUserId)) continue;

            balances[payment.FromUserId] += payment.Amount;
            balances[payment.ToUserId] -= payment.Amount;
        }

        var debtors = balances
            .Where(kvp => kvp.Value < -0.01m)
            .Select(kvp => new { UserId = kvp.Key, Name = names[kvp.Key], Amount = Math.Abs(kvp.Value) })
            .OrderBy(x => x.Amount)
            .ToList();

        var creditors = balances
            .Where(kvp => kvp.Value > 0.01m)
            .Select(kvp => new { UserId = kvp.Key, Name = names[kvp.Key], Amount = kvp.Value })
            .OrderByDescending(x => x.Amount)
            .ToList();

        var debtorAmounts   = debtors.Select(d => d.Amount).ToList();
        var creditorAmounts = creditors.Select(c => c.Amount).ToList();

        var transfers = new List<TransferView>();
        int i = 0, j = 0;

        while (i < debtors.Count && j < creditors.Count)
        {
            var amount = Math.Min(debtorAmounts[i], creditorAmounts[j]);
            amount = Math.Round(amount, 2);

            transfers.Add(new TransferView
            {
                FromUserId = debtors[i].UserId,
                ToUserId   = creditors[j].UserId,
                From       = debtors[i].Name,
                To         = creditors[j].Name,
                Amount     = amount
            });

            debtorAmounts[i]   -= amount;
            creditorAmounts[j] -= amount;

            if (debtorAmounts[i]   < 0.01m) i++;
            if (creditorAmounts[j] < 0.01m) j++;
        }

        return transfers;
    }
}
