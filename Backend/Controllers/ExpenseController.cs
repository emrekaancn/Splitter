using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Split.Data;
using Split.Models;

namespace Split.Controllers;

[ApiController]
[Route("api/expenses")]
public class ExpenseController : ControllerBase
{
    private readonly AppDbContext _context;

    public ExpenseController(AppDbContext context)
    {
        _context = context;
    }

    [HttpGet("user/{userId}/paid")]
    public async Task<IActionResult> GetUserPaidExpenses(int userId)
    {
        try
        {
            var expenses = await _context.Expenses
                .Include(e => e.Group!)
                    .ThenInclude(g => g.Members)
                .Include(e => e.User)
                .Where(e => e.UserId == userId && e.Group != null)
                .Select(e => new
                {
                    id = e.Id,
                    description = e.Description ?? e.Category,
                    amount = e.Amount,
                    category = e.Category,
                    groupName = e.Group != null ? e.Group.Name : "",
                    date = e.Date.ToString("yyyy-MM-ddTHH:mm:ss"),
                    memberCount = e.Group != null ? e.Group.Members.Count : 0
                })
                .OrderByDescending(e => e.date)
                .ToListAsync();

            return Ok(expenses);
        }
        catch (Exception ex)
        {
            return StatusCode(500, new { error = "Harcamalar getirilirken hata oluştu", details = ex.Message });
        }
    }

    [HttpGet("user/{userId}/stats")]
    public async Task<IActionResult> GetUserExpenseStats(int userId)
    {
        try
        {
            var currentMonthStart = new DateTime(DateTime.UtcNow.Year, DateTime.UtcNow.Month, 1);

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
        catch (Exception ex)
        {
            return StatusCode(500, new { error = "Kullanıcı istatistikleri getirilirken hata oluştu", details = ex.Message });
        }
    }

    [HttpGet("mock/{userId}/paid")]
    public IActionResult GetMockUserPaidExpenses(int userId)
    {
        var mockExpenses = new[]
        {
            new
            {
                id = 1,
                description = "Restoran hesabı",
                amount = 450.00,
                category = "Yemek",
                groupName = "Arkadaşlar",
                date = DateTime.Now.AddDays(-1).ToString("yyyy-MM-ddTHH:mm:ss"),
                memberCount = 4
            },
            new
            {
                id = 2,
                description = "Taksi ücreti",
                amount = 85.00,
                category = "Ulaşım",
                groupName = "İş Arkadaşları",
                date = DateTime.Now.AddDays(-2).ToString("yyyy-MM-ddTHH:mm:ss"),
                memberCount = 3
            },
            new
            {
                id = 3,
                description = "Market alışverişi",
                amount = 320.50,
                category = "Market",
                groupName = "Ev Arkadaşları",
                date = DateTime.Now.AddDays(-3).ToString("yyyy-MM-ddTHH:mm:ss"),
                memberCount = 2
            },
            new
            {
                id = 4,
                description = "Sinema biletleri",
                amount = 180.00,
                category = "Eğlence",
                groupName = "Film Grubu",
                date = DateTime.Now.AddDays(-4).ToString("yyyy-MM-ddTHH:mm:ss"),
                memberCount = 5
            },
            new
            {
                id = 5,
                description = "Kahve ikramı",
                amount = 65.00,
                category = "İçecek",
                groupName = "İş Arkadaşları",
                date = DateTime.Now.AddDays(-5).ToString("yyyy-MM-ddTHH:mm:ss"),
                memberCount = 3
            }
        };

        return Ok(mockExpenses);
    }

    [HttpPost]
    public async Task<IActionResult> CreateExpense([FromBody] CreateExpenseRequest request)
    {
        try
        {
            var isMember = await _context.GroupMembers
                .AnyAsync(gm => gm.GroupId == request.GroupId && gm.UserId == request.UserId);

            if (!isMember)
            {
                return BadRequest(new { error = "Kullanıcı grubun üyesi değil" });
            }

            var expense = new Expense
            {
                Amount = request.Amount,
                Category = request.Category,
                Description = request.Description,
                UserId = request.UserId,
                GroupId = request.GroupId,
                Date = DateTime.UtcNow
            };

            _context.Expenses.Add(expense);
            await _context.SaveChangesAsync();

            var createdExpense = await _context.Expenses
                .Include(e => e.Group)
                .Include(e => e.User)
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
                .FirstOrDefaultAsync();

            return Ok(createdExpense);
        }
        catch (Exception ex)
        {
            return StatusCode(500, new { error = "Harcama oluşturulurken hata oluştu", details = ex.Message });
        }
    }

    [HttpGet("group/{groupId}")]
    public async Task<IActionResult> GetGroupExpenses(int groupId)
    {
        try
        {
            var expenses = await _context.Expenses
                .Include(e => e.Group)
                .Include(e => e.User)
                .Where(e => e.GroupId == groupId)
                .Select(e => new
                {
                    id = e.Id,
                    amount = e.Amount,
                    category = e.Category,
                    description = e.Description,
                    groupName = e.Group != null ? e.Group.Name : "",
                    userName = e.User != null ? e.User.Name : "",
                    date = e.Date.ToString("yyyy-MM-ddTHH:mm:ss")
                })
                .OrderByDescending(e => e.date)
                .ToListAsync();

            return Ok(expenses);
        }
        catch (Exception ex)
        {
            return StatusCode(500, new { error = "Grup harcamaları getirilirken hata oluştu", details = ex.Message });
        }
    }
}

public class CreateExpenseRequest
{
    public decimal Amount { get; set; }
    public string Category { get; set; } = string.Empty;
    public string? Description { get; set; }
    public int UserId { get; set; }
    public int GroupId { get; set; }
}
