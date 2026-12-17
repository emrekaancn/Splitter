using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Split.Data;
using Split.Models;
using Split.Services;

namespace Split.Controllers;

/// <summary>
/// Oturumdaki kullanıcının kendi özet verileri.
/// </summary>
[Route("api/me")]
public class MeController : ApiControllerBase
{
    private readonly AppDbContext _context;
    private readonly GroupLedgerService _ledgerService;

    public MeController(AppDbContext context, GroupLedgerService ledgerService)
    {
        _context = context;
        _ledgerService = ledgerService;
    }

    // GET api/me/balances
    // Tüm gruplarımdaki bakiyem, para birimine göre toplamlar ve "kime ne borçluyum / kim bana borçlu" listesi.
    [HttpGet("balances")]
    public async Task<IActionResult> GetBalances()
    {
        var me = CurrentUserId;

        var groupIds = await _context.GroupMembers
            .Where(gm => gm.UserId == me)
            .Select(gm => gm.GroupId)
            .ToListAsync();

        var ledgers = await _ledgerService.BuildManyAsync(groupIds, me);

        var groups = ledgers
            .Select(l => new
            {
                groupId = l.GroupId,
                groupName = l.GroupName,
                currency = l.Currency,
                isExpired = l.IsExpired,
                totalSpent = l.TotalSpent,
                balance = l.Members.FirstOrDefault(m => m.UserId == me)?.Balance ?? 0m
            })
            // Farklı para birimleri karşılaştırılmaz: önce aktif, sonra açık bakiyesi olan, sonra ada göre.
            .OrderBy(g => g.isExpired)
            .ThenBy(g => g.balance == 0)
            .ThenBy(g => g.groupName)
            .ToList();

        var totals = groups
            .GroupBy(g => g.currency)
            .Select(g => new
            {
                currency = g.Key,
                receivable = Money.Round(g.Where(x => x.balance > 0).Sum(x => x.balance)),
                payable = Money.Round(g.Where(x => x.balance < 0).Sum(x => -x.balance)),
                net = Money.Round(g.Sum(x => x.balance)),
                openGroups = g.Count(x => x.balance != 0),
                groupCount = g.Count()
            })
            // Öne çıkan birim tutara göre değil (birimler karşılaştırılamaz), grup sayısına göre seçilir.
            .OrderByDescending(t => t.openGroups)
            .ThenByDescending(t => t.groupCount)
            .ThenBy(t => t.currency)
            .ToList();

        // Önerilen transferlerden beni ilgilendirenler, kişi + para birimi bazında.
        // amount > 0: o bana borçlu; amount < 0: ben ona borçluyum; 0: gruplarda karşılıklı borç var.
        // Ödeme grup bazında yapıldığından, net tutar sıfır olsa da açık grubu olan kişi listede kalır;
        // groups[].amount yönü taşır. iban yalnızca en az bir grupta ona borçluysam dolu gelir.
        var people = ledgers
            .SelectMany(l => l.Transfers
                .Where(t => t.FromUserId == me || t.ToUserId == me)
                .Select(t => new
                {
                    Ledger = l,
                    Transfer = t,
                    OtherUserId = t.FromUserId == me ? t.ToUserId : t.FromUserId,
                    Signed = t.FromUserId == me ? -t.Amount : t.Amount
                }))
            .GroupBy(x => (x.OtherUserId, x.Ledger.Currency))
            .Select(g =>
            {
                var first = g.First();
                var iOwe = first.Transfer.FromUserId == me;
                return new
                {
                    userId = g.Key.OtherUserId,
                    name = iOwe ? first.Transfer.To : first.Transfer.From,
                    avatarKey = iOwe ? first.Transfer.ToAvatarKey : first.Transfer.FromAvatarKey,
                    currency = g.Key.Currency,
                    amount = Money.Round(g.Sum(x => x.Signed)),
                    iban = g.Select(x => x.Transfer.ToIban).FirstOrDefault(i => i != null),
                    groups = g.Select(x => new
                        {
                            groupId = x.Ledger.GroupId,
                            groupName = x.Ledger.GroupName,
                            amount = x.Signed,
                            pendingAmount = x.Transfer.PendingAmount
                        })
                        .ToList()
                };
            })
            .OrderBy(p => p.amount) // önce borçlarım
            .ToList();

        var pendingToConfirm = await _context.Settlements
            .CountAsync(s => s.ToUserId == me && s.Status == SettlementStatus.Pending);

        return Ok(new { totals, groups, people, pendingToConfirm });
    }
}
