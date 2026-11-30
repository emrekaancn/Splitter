using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Split.Data;

namespace Split.Controllers;

[Route("api/transfers")]
public class TransferController : ApiControllerBase
{
    private readonly AppDbContext _context;

    public TransferController(AppDbContext context)
    {
        _context = context;
    }

    [HttpGet("user/{userId}")]
    public async Task<IActionResult> GetUserTransfers(int userId)
    {
        if (!IsCurrentUser(userId)) return NotYourAccount();

        var payments = await _context.Payments
            .Where(p => p.IsPaid && (p.FromUserId == userId || p.ToUserId == userId))
            .Include(p => p.FromUser)
            .Include(p => p.ToUser)
            .Include(p => p.Expense!)
                .ThenInclude(e => e.Group)
            .AsNoTracking()
            .ToListAsync();

        var transfers = payments
            .Select(p => new
            {
                id = p.Id,
                fromUser = p.FromUser?.Name ?? "",
                toUser = p.ToUser?.Name ?? "",
                amount = p.Amount,
                purpose = p.Expense?.Description,
                groupName = p.Expense?.Group?.Name ?? "",
                date = p.PaidAt ?? p.CreatedAt,
                type = p.ToUserId == userId ? "incoming" : "outgoing"
            })
            .OrderByDescending(t => t.date)
            .ToList();

        return Ok(transfers);
    }

    [HttpGet("frequent/{userId}")]
    public async Task<IActionResult> GetFrequentUsers(int userId)
    {
        if (!IsCurrentUser(userId)) return NotYourAccount();

        var userPayments = await _context.Payments
            .Include(p => p.FromUser)
            .Include(p => p.ToUser)
            .Where(p => (p.FromUserId == userId || p.ToUserId == userId) && p.IsPaid)
            .AsNoTracking()
            .ToListAsync();

        var frequentUsers = userPayments
            .Where(p => !(p.FromUserId == userId && p.ToUserId == userId))
            .GroupBy(p => p.FromUserId == userId ? p.ToUserId : p.FromUserId)
            .Select(g =>
            {
                var first = g.First();
                var otherUser = first.FromUserId == userId ? first.ToUser : first.FromUser;
                return new
                {
                    id = g.Key,
                    name = otherUser?.Name ?? "",
                    transactionCount = g.Count(),
                    totalAmount = g.Sum(p => p.Amount),
                    lastTransaction = g.Max(p => p.PaidAt ?? p.CreatedAt)
                };
            })
            .OrderByDescending(u => u.transactionCount)
            .ThenByDescending(u => u.totalAmount)
            .Take(5)
            .ToList();

        return Ok(frequentUsers);
    }
}
