using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Split.Data;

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

    // GET api/expenses/user/{userId}/stats — kullanıcının ödediği harcamaların özeti
    [HttpGet("user/{userId}/stats")]
    public async Task<IActionResult> GetUserExpenseStats(int userId)
    {
        if (!IsCurrentUser(userId)) return NotYourAccount();

        var now = DateTime.UtcNow;
        var currentMonthStart = new DateTime(now.Year, now.Month, 1, 0, 0, 0, DateTimeKind.Utc);

        var userExpenses = await _context.Expenses
            .Where(e => e.PaidByUserId == userId)
            .Select(e => new { e.Amount, e.Category, e.Date, e.GroupId, GroupName = e.Group != null ? e.Group.Name : "" })
            .ToListAsync();

        var monthlyTotal = userExpenses
            .Where(e => e.Date >= currentMonthStart)
            .Sum(e => e.Amount);

        var topCategory = userExpenses
            .Where(e => !string.IsNullOrWhiteSpace(e.Category))
            .GroupBy(e => e.Category)
            .Select(group => new
            {
                name = group.Key,
                count = group.Count(),
                total = group.Sum(e => e.Amount)
            })
            .OrderByDescending(category => category.count)
            .ThenByDescending(category => category.total)
            .FirstOrDefault();

        var activeGroup = userExpenses
            .GroupBy(e => new { e.GroupId, e.GroupName })
            .Select(group => new
            {
                name = group.Key.GroupName,
                count = group.Count(),
                total = group.Sum(e => e.Amount)
            })
            .OrderByDescending(group => group.count)
            .ThenByDescending(group => group.total)
            .FirstOrDefault();

        return Ok(new
        {
            monthlyTotal,
            totalExpenses = userExpenses.Count,
            topCategory,
            activeGroup
        });
    }
}
