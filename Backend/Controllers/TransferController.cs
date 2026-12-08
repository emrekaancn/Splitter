using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Split.Data;
using Split.Models;
using Split.Services;

namespace Split.Controllers;

/// <summary>
/// Kullanıcının tüm gruplardaki geri ödeme (settlement) geçmişi.
/// </summary>
[Route("api/transfers")]
public class TransferController : ApiControllerBase
{
    private readonly AppDbContext _context;

    public TransferController(AppDbContext context)
    {
        _context = context;
    }

    // GET api/transfers/user/{userId} — onaylı ve bekleyen ödemeler (reddedilenler hariç)
    [HttpGet("user/{userId}")]
    public async Task<IActionResult> GetUserTransfers(int userId)
    {
        if (!IsCurrentUser(userId)) return NotYourAccount();

        var transfers = await _context.Settlements
            .Where(s => s.Status != SettlementStatus.Rejected && (s.FromUserId == userId || s.ToUserId == userId))
            .OrderByDescending(s => s.ConfirmedAt ?? s.CreatedAt)
            .Select(s => new
            {
                id = s.Id,
                groupId = s.GroupId,
                fromUserId = s.FromUserId,
                toUserId = s.ToUserId,
                fromUser = s.FromUser != null ? s.FromUser.Name : "",
                toUser = s.ToUser != null ? s.ToUser.Name : "",
                amount = s.Amount,
                currency = s.Group != null ? s.Group.Currency : "TRY",
                purpose = s.Note,
                groupName = s.Group != null ? s.Group.Name : "",
                date = s.ConfirmedAt ?? s.CreatedAt,
                status = s.Status,
                type = s.ToUserId == userId ? "incoming" : "outgoing"
            })
            .ToListAsync();

        return Ok(transfers);
    }

    // GET api/transfers/frequent/{userId} — en sık onaylı ödeme yapılan/alınan kişiler
    [HttpGet("frequent/{userId}")]
    public async Task<IActionResult> GetFrequentUsers(int userId)
    {
        if (!IsCurrentUser(userId)) return NotYourAccount();

        var settlements = await _context.Settlements
            .Where(s => s.Status == SettlementStatus.Confirmed && (s.FromUserId == userId || s.ToUserId == userId))
            .Select(s => new
            {
                OtherUserId = s.FromUserId == userId ? s.ToUserId : s.FromUserId,
                OtherName = s.FromUserId == userId
                    ? (s.ToUser != null ? s.ToUser.Name : "")
                    : (s.FromUser != null ? s.FromUser.Name : ""),
                s.Amount,
                Currency = s.Group != null ? s.Group.Currency : "TRY",
                Date = s.ConfirmedAt ?? s.CreatedAt
            })
            .ToListAsync();

        var frequentUsers = settlements
            .GroupBy(s => s.OtherUserId)
            .Select(g => new
            {
                id = g.Key,
                name = g.First().OtherName,
                transactionCount = g.Count(),
                // Farklı gruplar farklı para biriminde olabilir: toplam birim bazında.
                totals = g.GroupBy(s => s.Currency)
                    .Select(c => new { currency = c.Key, total = Money.Round(c.Sum(s => s.Amount)) })
                    .ToList(),
                lastTransaction = g.Max(s => s.Date)
            })
            .OrderByDescending(u => u.transactionCount)
            .ThenByDescending(u => u.lastTransaction)
            .Take(5)
            .ToList();

        return Ok(frequentUsers);
    }
}
