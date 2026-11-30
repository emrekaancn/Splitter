using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Split.Data;
using Split.Models;
using Split.Services;

namespace Split.Controllers;

[Route("api/expenses")]
public class ExpenseController : ApiControllerBase
{
    private readonly AppDbContext _context;

    public ExpenseController(AppDbContext context)
    {
        _context = context;
    }

    [HttpGet("user/{userId}/paid")]
    public async Task<IActionResult> GetUserPaidExpenses(int userId)
    {
        if (!IsCurrentUser(userId)) return NotYourAccount();

        var expenses = await _context.Expenses
            .Include(e => e.Group!)
                .ThenInclude(g => g.Members)
            .Where(e => e.UserId == userId && e.Group != null)
            .OrderByDescending(e => e.Date)
            .Select(e => new
            {
                id = e.Id,
                description = e.Description ?? e.Category,
                amount = e.Amount,
                category = e.Category,
                groupName = e.Group != null ? e.Group.Name : "",
                date = e.Date,
                memberCount = e.Group != null ? e.Group.Members.Count : 0
            })
            .ToListAsync();

        return Ok(expenses);
    }

    [HttpGet("user/{userId}/stats")]
    public async Task<IActionResult> GetUserExpenseStats(int userId)
    {
        if (!IsCurrentUser(userId)) return NotYourAccount();

        var currentMonthStart = new DateTime(DateTime.UtcNow.Year, DateTime.UtcNow.Month, 1, 0, 0, 0, DateTimeKind.Utc);

        var userExpenses = await _context.Expenses
            .Include(e => e.Group)
            .Where(e => e.UserId == userId)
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
            .Where(e => e.Group != null)
            .GroupBy(e => new { e.GroupId, e.Group!.Name })
            .Select(group => new
            {
                name = group.Key.Name,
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

    // POST api/expenses — ödeyen token'daki kullanıcıdır.
    [HttpPost]
    public async Task<IActionResult> CreateExpense([FromBody] CreateExpenseRequest request)
    {
        if (!await _context.IsGroupMemberAsync(request.GroupId, CurrentUserId))
            return GroupNotFound();

        if (request.Amount <= 0)
            return BadRequestMessage("Tutar sıfırdan büyük olmalı");

        if (string.IsNullOrWhiteSpace(request.Category))
            return BadRequestMessage("Kategori zorunlu");

        var expense = new Expense
        {
            Amount = request.Amount,
            Category = request.Category.Trim(),
            Description = string.IsNullOrWhiteSpace(request.Description) ? null : request.Description.Trim(),
            UserId = CurrentUserId,
            GroupId = request.GroupId,
            Date = DateTime.UtcNow
        };

        _context.Expenses.Add(expense);
        await _context.SaveChangesAsync();

        var createdExpense = await _context.Expenses
            .Where(e => e.Id == expense.Id)
            .Select(e => new
            {
                id = e.Id,
                amount = e.Amount,
                category = e.Category,
                description = e.Description,
                groupName = e.Group != null ? e.Group.Name : "",
                userName = e.User != null ? e.User.Name : "",
                date = e.Date
            })
            .FirstAsync();

        return Ok(createdExpense);
    }

    [HttpGet("group/{groupId}")]
    public async Task<IActionResult> GetGroupExpenses(int groupId)
    {
        if (!await _context.IsGroupMemberAsync(groupId, CurrentUserId))
            return GroupNotFound();

        var expenses = await _context.Expenses
            .Where(e => e.GroupId == groupId)
            .OrderByDescending(e => e.Date)
            .Select(e => new
            {
                id = e.Id,
                amount = e.Amount,
                category = e.Category,
                description = e.Description,
                groupName = e.Group != null ? e.Group.Name : "",
                userName = e.User != null ? e.User.Name : "",
                date = e.Date
            })
            .ToListAsync();

        return Ok(expenses);
    }
}

public class CreateExpenseRequest
{
    public decimal Amount { get; set; }
    public string Category { get; set; } = string.Empty;
    public string? Description { get; set; }
    public int GroupId { get; set; }
}
