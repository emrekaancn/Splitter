using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Split.Data;
using Split.Models;

namespace Split.Controllers;

[ApiController]
[Route("api/activity")]
public class ActivityController : ControllerBase
{
    private readonly AppDbContext _context;

    public ActivityController(AppDbContext context)
    {
        _context = context;
    }

    [HttpGet("user/{userId}")]
    public async Task<IActionResult> GetUserActivity(int userId, [FromQuery] string view = "day")
    {
        try
        {
            var activityData = new List<object>();
            var now = DateTime.UtcNow;

            if (view == "day")
            {
                for (int i = 6; i >= 0; i--)
                {
                    var date = now.Date.AddDays(-i);
                    var nextDate = date.AddDays(1);

                    var expenses = await CalculateUserExpenseShare(userId, date, nextDate);

                    var income = await _context.Payments
                        .Where(p => p.ToUserId == userId && p.IsPaid && p.PaidAt.HasValue &&
                               p.PaidAt.Value >= date && p.PaidAt.Value < nextDate)
                        .SumAsync(p => p.Amount);

                    activityData.Add(new
                    {
                        date = date.ToString("yyyy-MM-dd"),
                        income,
                        expenses,
                        label = date.ToString("ddd d", new System.Globalization.CultureInfo("tr-TR"))
                    });
                }
            }
            else if (view == "week")
            {
                for (int i = 3; i >= 0; i--)
                {
                    var weekStart = now.Date.AddDays(-(int)(now.DayOfWeek - 1) - (i * 7));
                    var weekEnd = weekStart.AddDays(7);

                    var expenses = await CalculateUserExpenseShare(userId, weekStart, weekEnd);

                    var income = await _context.Payments
                        .Where(p => p.ToUserId == userId && p.IsPaid && p.PaidAt.HasValue &&
                               p.PaidAt.Value >= weekStart && p.PaidAt.Value < weekEnd)
                        .SumAsync(p => p.Amount);

                    activityData.Add(new
                    {
                        date = weekStart.ToString("yyyy-MM-dd"),
                        income,
                        expenses,
                        label = $"Hafta {4 - i}"
                    });
                }
            }
            else
            {
                for (int i = 5; i >= 0; i--)
                {
                    var month = now.Date.AddMonths(-i);
                    var monthStart = new DateTime(month.Year, month.Month, 1);
                    var monthEnd = monthStart.AddMonths(1);

                    var expenses = await CalculateUserExpenseShare(userId, monthStart, monthEnd);

                    var income = await _context.Payments
                        .Where(p => p.ToUserId == userId && p.IsPaid && p.PaidAt.HasValue &&
                               p.PaidAt.Value >= monthStart && p.PaidAt.Value < monthEnd)
                        .SumAsync(p => p.Amount);

                    activityData.Add(new
                    {
                        date = monthStart.ToString("yyyy-MM-dd"),
                        income,
                        expenses,
                        label = monthStart.ToString("MMM", new System.Globalization.CultureInfo("tr-TR"))
                    });
                }
            }

            return Ok(activityData);
        }
        catch (Exception ex)
        {
            return StatusCode(500, new { error = "Aktivite verileri getirilirken hata oluştu", details = ex.Message });
        }
    }

    private async Task<decimal> CalculateUserExpenseShare(int userId, DateTime start, DateTime end)
    {
        var groupIds = await _context.GroupMembers
            .Where(gm => gm.UserId == userId)
            .Select(gm => gm.GroupId)
            .ToListAsync();

        if (groupIds.Count == 0) return 0m;

        var memberCounts = await _context.GroupMembers
            .Where(gm => groupIds.Contains(gm.GroupId))
            .GroupBy(gm => gm.GroupId)
            .Select(group => new
            {
                GroupId = group.Key,
                Count = group.Count()
            })
            .ToDictionaryAsync(group => group.GroupId, group => group.Count);

        var expenses = await _context.Expenses
            .Where(e => groupIds.Contains(e.GroupId) && e.Date >= start && e.Date < end)
            .Select(e => new
            {
                e.GroupId,
                e.Amount
            })
            .ToListAsync();

        return Math.Round(expenses.Sum(expense =>
        {
            var memberCount = memberCounts.GetValueOrDefault(expense.GroupId, 1);
            return memberCount > 0 ? expense.Amount / memberCount : expense.Amount;
        }), 2);
    }

    [HttpGet("mock/{userId}")]
    public IActionResult GetMockUserActivity(int userId, [FromQuery] string view = "day")
    {
        var mockData = new List<object>();
        var now = DateTime.UtcNow;
        var rng = new Random();

        if (view == "day")
        {
            for (int i = 6; i >= 0; i--)
            {
                var date = now.Date.AddDays(-i);
                mockData.Add(new
                {
                    date = date.ToString("yyyy-MM-dd"),
                    income = Math.Round(rng.NextDouble() * 500 + 100, 2),
                    expenses = Math.Round(rng.NextDouble() * 400 + 50, 2),
                    label = date.ToString("ddd d", new System.Globalization.CultureInfo("tr-TR"))
                });
            }
        }
        else if (view == "week")
        {
            for (int i = 3; i >= 0; i--)
            {
                var weekStart = now.Date.AddDays(-(int)(now.DayOfWeek - 1) - (i * 7));
                mockData.Add(new
                {
                    date = weekStart.ToString("yyyy-MM-dd"),
                    income = Math.Round(rng.NextDouble() * 2000 + 500, 2),
                    expenses = Math.Round(rng.NextDouble() * 1500 + 300, 2),
                    label = $"Hafta {4 - i}"
                });
            }
        }
        else
        {
            for (int i = 5; i >= 0; i--)
            {
                var month = now.Date.AddMonths(-i);
                mockData.Add(new
                {
                    date = month.ToString("yyyy-MM-01"),
                    income = Math.Round(rng.NextDouble() * 8000 + 2000, 2),
                    expenses = Math.Round(rng.NextDouble() * 6000 + 1000, 2),
                    label = month.ToString("MMM", new System.Globalization.CultureInfo("tr-TR"))
                });
            }
        }

        return Ok(mockData);
    }
}
