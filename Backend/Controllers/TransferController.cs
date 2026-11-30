using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Split.Data;
using Split.Models;

namespace Split.Controllers;

[ApiController]
[Route("api/transfers")]
public class TransferController : ControllerBase
{
    private readonly AppDbContext _context;

    public TransferController(AppDbContext context)
    {
        _context = context;
    }

    [HttpGet("user/{userId}")]
    public async Task<IActionResult> GetUserTransfers(int userId)
    {
        try
        {
            var transfers = new List<object>();

            var userExpenses = await _context.Expenses
                .Include(e => e.Group)
                .Include(e => e.User)
                .Where(e => e.Group != null && e.Group.Members.Any(gm => gm.UserId == userId))
                .ToListAsync();

            foreach (var expense in userExpenses)
            {
                var payments = await _context.Payments
                    .Include(p => p.FromUser)
                    .Include(p => p.ToUser)
                    .Where(p => p.ExpenseId == expense.Id &&
                           (p.FromUserId == userId || p.ToUserId == userId))
                    .ToListAsync();

                foreach (var payment in payments)
                {
                    if (payment.IsPaid)
                    {
                        var transfer = new
                        {
                            id = payment.Id,
                            fromUser = payment.FromUser?.Name ?? "",
                            toUser = payment.ToUser?.Name ?? "",
                            amount = payment.Amount,
                            purpose = expense.Description,
                            groupName = expense.Group?.Name ?? "",
                            date = payment.PaidAt?.ToString("yyyy-MM-ddTHH:mm:ss") ?? payment.CreatedAt.ToString("yyyy-MM-ddTHH:mm:ss"),
                            type = payment.ToUserId == userId ? "incoming" : "outgoing"
                        };

                        transfers.Add(transfer);
                    }
                }
            }

            var sortedTransfers = transfers
                .OrderByDescending(t => DateTime.Parse(((dynamic)t).date))
                .ToList();

            return Ok(sortedTransfers);
        }
        catch (Exception ex)
        {
            return StatusCode(500, new { error = "Transferler getirilirken hata oluştu", details = ex.Message });
        }
    }

    [HttpGet("mock/{userId}")]
    public IActionResult GetMockTransfers(int userId)
    {
        var mockTransfers = new[]
        {
            new
            {
                id = 1,
                fromUser = "Ahmet Yılmaz",
                toUser = "Sen",
                amount = 250.00,
                purpose = "Restoran hesabı",
                groupName = "Arkadaşlar",
                date = DateTime.Now.AddDays(-1).ToString("yyyy-MM-ddTHH:mm:ss"),
                type = "incoming"
            },
            new
            {
                id = 2,
                fromUser = "Sen",
                toUser = "Mehmet Kaya",
                amount = 150.00,
                purpose = "Sinema biletleri",
                groupName = "Film Grubu",
                date = DateTime.Now.AddDays(-2).ToString("yyyy-MM-ddTHH:mm:ss"),
                type = "outgoing"
            },
            new
            {
                id = 3,
                fromUser = "Ayşe Demir",
                toUser = "Sen",
                amount = 75.50,
                purpose = "Kahve ikramı",
                groupName = "İş Arkadaşları",
                date = DateTime.Now.AddDays(-3).ToString("yyyy-MM-ddTHH:mm:ss"),
                type = "incoming"
            },
            new
            {
                id = 4,
                fromUser = "Sen",
                toUser = "Fatma Çelik",
                amount = 320.00,
                purpose = "Market alışverişi",
                groupName = "Ev Arkadaşları",
                date = DateTime.Now.AddDays(-4).ToString("yyyy-MM-ddTHH:mm:ss"),
                type = "outgoing"
            }
        };

        return Ok(mockTransfers);
    }

    [HttpGet("frequent/{userId}")]
    public async Task<IActionResult> GetFrequentUsers(int userId)
    {
        try
        {
            var userPayments = await _context.Payments
                .Include(p => p.FromUser)
                .Include(p => p.ToUser)
                .Where(p => (p.FromUserId == userId || p.ToUserId == userId) && p.IsPaid)
                .ToListAsync();

            var frequentUsers = userPayments
                .Where(p => !(p.FromUserId == userId && p.ToUserId == userId))
                .GroupBy(p => p.FromUserId == userId ? p.ToUserId : p.FromUserId)
                .Select(g =>
                {
                    var otherUser = g.First().FromUserId == userId ? g.First().ToUser : g.First().FromUser;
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
        catch (Exception ex)
        {
            return StatusCode(500, new { error = "Sık kullanılanlar getirilirken hata oluştu", details = ex.Message });
        }
    }

    [HttpGet("mock/frequent/{userId}")]
    public IActionResult GetMockFrequentUsers(int userId)
    {
        var mockFrequentUsers = new[]
        {
            new { id = 1, name = "Ahmet Yılmaz",  transactionCount = 15, totalAmount = 1250.00, lastTransaction = DateTime.Now.AddDays(-1).ToString("yyyy-MM-dd") },
            new { id = 2, name = "Mehmet Kaya",   transactionCount = 12, totalAmount = 890.00,  lastTransaction = DateTime.Now.AddDays(-2).ToString("yyyy-MM-dd") },
            new { id = 3, name = "Ayşe Demir",    transactionCount = 8,  totalAmount = 450.00,  lastTransaction = DateTime.Now.AddDays(-3).ToString("yyyy-MM-dd") },
            new { id = 4, name = "Fatma Çelik",   transactionCount = 6,  totalAmount = 320.00,  lastTransaction = DateTime.Now.AddDays(-4).ToString("yyyy-MM-dd") },
            new { id = 5, name = "Ali Veli",       transactionCount = 4,  totalAmount = 180.00,  lastTransaction = DateTime.Now.AddDays(-5).ToString("yyyy-MM-dd") }
        };

        return Ok(mockFrequentUsers);
    }
}