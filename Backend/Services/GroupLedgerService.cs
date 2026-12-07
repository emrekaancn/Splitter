using Microsoft.EntityFrameworkCore;
using Split.Data;
using Split.Models;

namespace Split.Services;

public record LedgerMemberView(
    int UserId, string Name, string Username, string? AvatarKey, bool IsMember,
    decimal Paid, decimal Owed, decimal Sent, decimal Received, decimal Balance);

/// <summary>
/// Önerilen transfer. <see cref="ToIban"/> yalnızca görüntüleyen kişi bu transferin borçlusuysa doldurulur.
/// </summary>
public record LedgerTransferView(
    int FromUserId, string From, string? FromAvatarKey,
    int ToUserId, string To, string? ToAvatarKey,
    decimal Amount, decimal PendingAmount, string? ToIban);

public record GroupLedger(
    int GroupId, string GroupName, string Currency, bool IsExpired, decimal TotalSpent,
    IReadOnlyList<LedgerMemberView> Members,
    IReadOnlyList<LedgerTransferView> Transfers);

/// <summary>
/// Grupların harcama ve ödemelerini toplu yükleyip bakiyeleri ve önerilen transferleri hesaplar.
/// Kaç grup istenirse istensin sabit sayıda sorgu atar.
/// </summary>
public class GroupLedgerService
{
    private readonly AppDbContext _context;

    public GroupLedgerService(AppDbContext context)
    {
        _context = context;
    }

    public async Task<GroupLedger?> BuildAsync(int groupId, int viewerUserId)
    {
        var ledgers = await BuildManyAsync(new[] { groupId }, viewerUserId);
        return ledgers.FirstOrDefault();
    }

    public async Task<IReadOnlyList<GroupLedger>> BuildManyAsync(IReadOnlyCollection<int> groupIds, int viewerUserId)
    {
        if (groupIds.Count == 0) return Array.Empty<GroupLedger>();

        var groups = await _context.Groups
            .AsNoTracking()
            .Where(g => groupIds.Contains(g.Id))
            .Select(g => new { g.Id, g.Name, g.Currency, g.DeadlineAt })
            .ToListAsync();

        var membersByGroup = (await _context.GroupMembers
                .Where(gm => groupIds.Contains(gm.GroupId))
                .Select(gm => new { gm.GroupId, gm.UserId })
                .ToListAsync())
            .ToLookup(m => m.GroupId, m => m.UserId);

        var expensesByGroup = (await _context.Expenses
                .Where(e => groupIds.Contains(e.GroupId))
                .Select(e => new
                {
                    e.GroupId,
                    Ledger = new LedgerExpense(
                        e.PaidByUserId,
                        e.Amount,
                        e.Shares.Select(s => new LedgerShare(s.UserId, s.ShareAmount)).ToList())
                })
                .ToListAsync())
            .ToLookup(e => e.GroupId, e => e.Ledger);

        var settlementsByGroup = (await _context.Settlements
                .Where(s => groupIds.Contains(s.GroupId) && s.Status != SettlementStatus.Rejected)
                .Select(s => new { s.GroupId, s.FromUserId, s.ToUserId, s.Amount, s.Status })
                .ToListAsync())
            .ToLookup(s => s.GroupId);

        var now = DateTime.UtcNow;
        var computed = groups.Select(group =>
        {
            var memberIds = membersByGroup[group.Id].ToList();
            var expenses = expensesByGroup[group.Id].ToList();
            var settlements = settlementsByGroup[group.Id].ToList();

            var balances = BalanceCalculator.ComputeBalances(
                memberIds,
                expenses,
                settlements
                    .Where(s => s.Status == SettlementStatus.Confirmed)
                    .Select(s => new LedgerSettlement(s.FromUserId, s.ToUserId, s.Amount)));

            var transfers = BalanceCalculator.MinimizeTransfers(
                balances.ToDictionary(b => b.Key, b => b.Value.Balance));

            var pending = settlements
                .Where(s => s.Status == SettlementStatus.Pending)
                .GroupBy(s => (s.FromUserId, s.ToUserId))
                .ToDictionary(g => g.Key, g => g.Sum(s => s.Amount));

            return new
            {
                Group = group,
                MemberIds = memberIds,
                Balances = balances,
                Transfers = transfers,
                Pending = pending,
                TotalSpent = Money.Round(expenses.Sum(e => e.Amount))
            };
        }).ToList();

        // Kişi bilgileri tek sorguda; IBAN yalnızca görüntüleyenin borçlu olduğu alacaklılar için.
        var userIds = computed.SelectMany(c => c.Balances.Keys).Distinct().ToList();
        var users = await _context.Users
            .Where(u => userIds.Contains(u.Id))
            .Select(u => new { u.Id, u.Name, u.Username, u.AvatarKey, u.IBAN })
            .ToDictionaryAsync(u => u.Id);

        string NameOf(int id) => users.TryGetValue(id, out var u) ? u.Name : "Bilinmeyen kullanıcı";
        string? AvatarOf(int id) => users.TryGetValue(id, out var u) ? u.AvatarKey : null;

        return computed.Select(c => new GroupLedger(
                c.Group.Id,
                c.Group.Name,
                c.Group.Currency,
                c.Group.DeadlineAt.HasValue && c.Group.DeadlineAt.Value <= now,
                c.TotalSpent,
                c.Balances.Values
                    .Select(b => new LedgerMemberView(
                        b.UserId, NameOf(b.UserId),
                        users.TryGetValue(b.UserId, out var u) ? u.Username : "",
                        AvatarOf(b.UserId),
                        c.MemberIds.Contains(b.UserId),
                        b.Paid, b.Owed, b.Sent, b.Received, b.Balance))
                    .OrderByDescending(m => m.Balance)
                    .ThenBy(m => m.Name)
                    .ToList(),
                c.Transfers
                    .Select(t => new LedgerTransferView(
                        t.FromUserId, NameOf(t.FromUserId), AvatarOf(t.FromUserId),
                        t.ToUserId, NameOf(t.ToUserId), AvatarOf(t.ToUserId),
                        t.Amount,
                        c.Pending.GetValueOrDefault((t.FromUserId, t.ToUserId)),
                        t.FromUserId == viewerUserId && users.TryGetValue(t.ToUserId, out var creditor) && creditor.IBAN != null
                            ? Iban.Format(creditor.IBAN)
                            : null))
                    .ToList()))
            .ToList();
    }
}
