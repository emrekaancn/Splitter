using System.Globalization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Split.Data;
using Split.Models;
using Split.Services;

namespace Split.Controllers;

/// <summary>
/// Kullanıcının zaman içindeki harcama payları (expenses) ve aldığı onaylı ödemeler (income).
/// Gün/hafta/ay sınırları istemcinin saat diliminde hesaplanır; hafta pazartesi başlar.
/// </summary>
[Route("api/activity")]
public class ActivityController : ApiControllerBase
{
    private static readonly CultureInfo Turkish = new("tr-TR");
    private const int MaxOffsetMinutes = 14 * 60;

    private readonly AppDbContext _context;

    public ActivityController(AppDbContext context)
    {
        _context = context;
    }

    /// <param name="view">day (son 7 gün) | week (son 4 hafta) | month (son 6 ay)</param>
    /// <param name="tzOffset">JavaScript <c>Date.getTimezoneOffset()</c> değeri (dakika; Türkiye için -180).</param>
    [HttpGet("user/{userId}")]
    public async Task<IActionResult> GetUserActivity(int userId, [FromQuery] string view = "day", [FromQuery] int tzOffset = 0)
    {
        if (!IsCurrentUser(userId)) return NotYourAccount();

        var offset = TimeSpan.FromMinutes(Math.Clamp(tzOffset, -MaxOffsetMinutes, MaxOffsetMinutes));
        var buckets = BuildBuckets(view, DateTime.UtcNow - offset);

        // Yerel aralıkları UTC'ye çevir (yerel = UTC − offset ⇒ UTC = yerel + offset).
        var rangeStart = DateTime.SpecifyKind(buckets[0].Start + offset, DateTimeKind.Utc);
        var rangeEnd = DateTime.SpecifyKind(buckets[^1].End + offset, DateTimeKind.Utc);

        var shares = await _context.ExpenseShares
            .Where(s => s.UserId == userId && s.Expense!.Date >= rangeStart && s.Expense.Date < rangeEnd)
            .Select(s => new { Date = s.Expense!.Date, s.ShareAmount })
            .ToListAsync();

        var incomes = await _context.Settlements
            .Where(s => s.ToUserId == userId && s.Status == SettlementStatus.Confirmed &&
                        s.ConfirmedAt >= rangeStart && s.ConfirmedAt < rangeEnd)
            .Select(s => new { Date = s.ConfirmedAt!.Value, s.Amount })
            .ToListAsync();

        var result = buckets.Select(bucket =>
        {
            bool InBucket(DateTime utc)
            {
                var local = utc - offset;
                return local >= bucket.Start && local < bucket.End;
            }

            return new
            {
                date = bucket.Start.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture),
                income = Money.Round(incomes.Where(i => InBucket(i.Date)).Sum(i => i.Amount)),
                expenses = Money.Round(shares.Where(s => InBucket(s.Date)).Sum(s => s.ShareAmount)),
                label = bucket.Label
            };
        });

        return Ok(result);
    }

    private record Bucket(DateTime Start, DateTime End, string Label);

    /// <summary>Yerel saatte, eskiden yeniye sıralı aralıklar.</summary>
    private static List<Bucket> BuildBuckets(string view, DateTime localNow)
    {
        var today = localNow.Date;
        var buckets = new List<Bucket>();

        switch (view)
        {
            case "week":
            {
                var weekStart = StartOfWeek(today);
                for (var i = 3; i >= 0; i--)
                {
                    var start = weekStart.AddDays(-7 * i);
                    var end = start.AddDays(7);
                    var label = $"{start.ToString("d MMM", Turkish)} – {end.AddDays(-1).ToString("d MMM", Turkish)}";
                    buckets.Add(new Bucket(start, end, label));
                }
                break;
            }
            case "month":
            {
                var monthStart = new DateTime(today.Year, today.Month, 1);
                for (var i = 5; i >= 0; i--)
                {
                    var start = monthStart.AddMonths(-i);
                    buckets.Add(new Bucket(start, start.AddMonths(1), start.ToString("MMM", Turkish)));
                }
                break;
            }
            default:
            {
                for (var i = 6; i >= 0; i--)
                {
                    var start = today.AddDays(-i);
                    buckets.Add(new Bucket(start, start.AddDays(1), start.ToString("ddd d", Turkish)));
                }
                break;
            }
        }

        return buckets;
    }

    /// <summary>Pazartesi başlangıçlı hafta (pazar günü bir önceki pazartesiye döner).</summary>
    public static DateTime StartOfWeek(DateTime date) =>
        date.Date.AddDays(-(((int)date.DayOfWeek + 6) % 7));
}
