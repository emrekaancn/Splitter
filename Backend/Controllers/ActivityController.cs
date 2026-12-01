using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Split.Data;
using Split.Models;
using Split.Services;

namespace Split.Controllers;

[Route("api/activity")]
public class ActivityController : ApiControllerBase
{
    private readonly AppDbContext _context;

    public ActivityController(AppDbContext context)
    {
        _context = context;
    }

    [HttpGet("user/{userId}")]
    public async Task<IActionResult> GetUserActivity(int userId, [FromQuery] string view = "day")
    {
        if (!IsCurrentUser(userId)) return NotYourAccount();

        var activityData = new List<object>();
        var now = DateTime.UtcNow;

        if (view == "day")
        {
            for (int i = 6; i >= 0; i--)
            {
                var date = now.Date.AddDays(-i);
                var nextDate = date.AddDays(1);

                var expenses = await CalculateUserExpenseShare(userId, date, nextDate);

                var income = await CalculateIncome(userId, date, nextDate);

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

                var income = await CalculateIncome(userId, weekStart, weekEnd);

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

                var income = await CalculateIncome(userId, monthStart, monthEnd);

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

    // Kullanıcının bu aralıktaki harcamalardan payına düşen toplam.
    private async Task<decimal> CalculateUserExpenseShare(int userId, DateTime start, DateTime end)
    {
        var total = await _context.ExpenseShares
            .Where(s => s.UserId == userId && s.Expense!.Date >= start && s.Expense.Date < end)
            .SumAsync(s => s.ShareAmount);
        return Money.Round(total);
    }

    // Kullanıcının bu aralıkta aldığı onaylı geri ödemeler.
    private async Task<decimal> CalculateIncome(int userId, DateTime start, DateTime end)
    {
        var total = await _context.Settlements
            .Where(s => s.ToUserId == userId && s.Status == SettlementStatus.Confirmed &&
                        s.ConfirmedAt >= start && s.ConfirmedAt < end)
            .SumAsync(s => s.Amount);
        return Money.Round(total);
    }
}
