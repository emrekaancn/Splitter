using Microsoft.EntityFrameworkCore;
using Split.Data;
using Split.Models;

namespace Split.Services;

public record LedgerMemberView(
    int UserId, string Name, string Username, string? AvatarKey, bool IsMember,
    decimal Paid, decimal Owed, decimal Sent, decimal Received, decimal Balance);

public record LedgerTransferView(
    int FromUserId, string From, int ToUserId, string To, decimal Amount, decimal PendingAmount);

public record GroupLedger(
    int GroupId, string Currency, decimal TotalSpent,
    IReadOnlyList<LedgerMemberView> Members,
    IReadOnlyList<LedgerTransferView> Transfers);

/// <summary>
/// Bir grubun harcama ve ödemelerini yükleyip bakiyeleri ve önerilen transferleri hesaplar.
/// </summary>
public class GroupLedgerService
{
    private readonly AppDbContext _context;

    public GroupLedgerService(AppDbContext context)
    {
        _context = context;
    }

    public async Task<GroupLedger?> BuildAsync(int groupId)
    {
        var group = await _context.Groups.AsNoTracking().FirstOrDefaultAsync(g => g.Id == groupId);
        if (group == null) return null;

        var memberIds = await _context.GroupMembers
            .Where(gm => gm.GroupId == groupId)
            .Select(gm => gm.UserId)
            .ToListAsync();

        var expenses = await _context.Expenses
            .Where(e => e.GroupId == groupId)
            .Select(e => new LedgerExpense(
                e.PaidByUserId,
                e.Amount,
                e.Shares.Select(s => new LedgerShare(s.UserId, s.ShareAmount)).ToList()))
            .ToListAsync();

        var settlements = await _context.Settlements
            .Where(s => s.GroupId == groupId && s.Status != SettlementStatus.Rejected)
            .Select(s => new { s.FromUserId, s.ToUserId, s.Amount, s.Status })
            .ToListAsync();

        var confirmed = settlements
            .Where(s => s.Status == SettlementStatus.Confirmed)
            .Select(s => new LedgerSettlement(s.FromUserId, s.ToUserId, s.Amount));

        var balances = BalanceCalculator.ComputeBalances(memberIds, expenses, confirmed);
        var transfers = BalanceCalculator.MinimizeTransfers(balances.ToDictionary(b => b.Key, b => b.Value.Balance));

        var userIds = balances.Keys.ToList();
        var users = await _context.Users
            .Where(u => userIds.Contains(u.Id))
            .Select(u => new { u.Id, u.Name, u.Username, u.AvatarKey })
            .ToDictionaryAsync(u => u.Id);

        string NameOf(int id) => users.TryGetValue(id, out var u) ? u.Name : "Bilinmeyen kullanıcı";

        var pending = settlements
            .Where(s => s.Status == SettlementStatus.Pending)
            .GroupBy(s => (s.FromUserId, s.ToUserId))
            .ToDictionary(g => g.Key, g => g.Sum(s => s.Amount));

        var members = balances.Values
            .Select(b => new LedgerMemberView(
                b.UserId,
                NameOf(b.UserId),
                users.TryGetValue(b.UserId, out var u) ? u.Username : "",
                users.TryGetValue(b.UserId, out var u2) ? u2.AvatarKey : null,
                memberIds.Contains(b.UserId),
                b.Paid, b.Owed, b.Sent, b.Received, b.Balance))
            .OrderByDescending(m => m.Balance)
            .ThenBy(m => m.Name)
            .ToList();

        var transferViews = transfers
            .Select(t => new LedgerTransferView(
                t.FromUserId, NameOf(t.FromUserId),
                t.ToUserId, NameOf(t.ToUserId),
                t.Amount,
                pending.GetValueOrDefault((t.FromUserId, t.ToUserId))))
            .ToList();

        return new GroupLedger(
            group.Id,
            group.Currency,
            Money.Round(expenses.Sum(e => e.Amount)),
            members,
            transferViews);
    }
}
