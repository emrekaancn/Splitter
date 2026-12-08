using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Split.Data;
using Split.Services;

namespace Split.Controllers;

/// <summary>
/// Kullanıcı bazlı harcama sorguları. Harcama ekleme/düzenleme api/Split/groups/{groupId}/expenses altındadır.
/// </summary>
[Route("api/expenses")]
public class ExpenseController : ApiControllerBase
{
    private readonly AppDbContext _context;

    public ExpenseController(AppDbContext context)
    {
        _context = context;
    }

    // GET api/expenses/user/{userId}/paid — kullanıcının ödediği harcamalar
    [HttpGet("user/{userId}/paid")]
    public async Task<IActionResult> GetUserPaidExpenses(int userId)
    {
        if (!IsCurrentUser(userId)) return NotYourAccount();

        var expenses = await _context.Expenses
            .Where(e => e.PaidByUserId == userId && e.Group != null)
            .OrderByDescending(e => e.Date)
            .Select(e => new
            {
                id = e.Id,
                groupId = e.GroupId,
                description = e.Description ?? e.Category,
                amount = e.Amount,
                currency = e.Group!.Currency,
                category = e.Category,
                groupName = e.Group.Name,
                date = e.Date,
                memberCount = e.Group.Members.Count,
                participantCount = e.Shares.Count
            })
            .ToListAsync();

        return Ok(expenses);
    }

    // GET api/expenses/user/{userId}/stats — kullanıcının ödediği harcamaların özeti.
    // Tutarlar farklı para birimlerinde olabileceği için toplamlar birim bazında döner; birimler arası toplama yapılmaz.
    [HttpGet("user/{userId}/stats")]
    public async Task<IActionResult> GetUserExpenseStats(int userId)
    {
        if (!IsCurrentUser(userId)) return NotYourAccount();

        var now = DateTime.UtcNow;
        var currentMonthStart = new DateTime(now.Year, now.Month, 1, 0, 0, 0, DateTimeKind.Utc);

        var userExpenses = await _context.Expenses
            .Where(e => e.PaidByUserId == userId)
            .Select(e => new
            {
                e.Amount,
                e.Category,
                e.Date,
                e.GroupId,
                GroupName = e.Group != null ? e.Group.Name : "",
                Currency = e.Group != null ? e.Group.Currency : Currencies.Default
            })
            .ToListAsync();

        // [{ currency, total, count }] — en çok harcama kaydı olan birim önce.
        var monthlyTotals = userExpenses
            .Where(e => e.Date >= currentMonthStart)
            .GroupBy(e => e.Currency)
            .Select(g => new { currency = g.Key, total = Money.Round(g.Sum(e => e.Amount)), count = g.Count() })
            .OrderByDescending(t => t.count)
            .ThenBy(t => t.currency)
            .ToList();

        // Sıralama yalnızca kayıt sayısına göre (farklı birimlerdeki tutarlar karşılaştırılamaz).
        var topCategory = userExpenses
            .Where(e => !string.IsNullOrWhiteSpace(e.Category))
            .GroupBy(e => e.Category)
            .Select(group => new { name = group.Key, count = group.Count() })
            .OrderByDescending(category => category.count)
            .ThenBy(category => category.name)
            .FirstOrDefault();

        var activeGroup = userExpenses
            .GroupBy(e => new { e.GroupId, e.GroupName, e.Currency })
            .Select(group => new
            {
                name = group.Key.GroupName,
                count = group.Count(),
                currency = group.Key.Currency,
                total = Money.Round(group.Sum(e => e.Amount))
            })
            .OrderByDescending(group => group.count)
            .ThenBy(group => group.name)
            .FirstOrDefault();

        return Ok(new
        {
            monthlyTotals,
            totalExpenses = userExpenses.Count,
            topCategory,
            activeGroup
        });
    }
}
