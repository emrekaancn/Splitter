using System.Security.Claims;
using System.Text.Json;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Split.Controllers;
using Split.Models;
using Split.Services;

namespace Split.Tests.Integration;

public class MeBalancesTests : IDisposable
{
    private readonly TestDb _db = new();

    public MeBalancesTests()
    {
        _db.SeedUsers(2);
    }

    private async Task AddExpenseAsync(int groupId, int payerId, decimal amount)
    {
        using var context = _db.NewContext();
        var result = await TestDb.SplitControllerFor(context, payerId).AddExpense(groupId,
            new SaveExpenseRequest(amount, "Yemek", null, null, payerId, SplitType.Equal, null));
        Assert.IsType<CreatedResult>(result);
    }

    private async Task<JsonElement> GetBalancesAsync(int userId)
    {
        using var context = _db.NewContext();
        var controller = new MeController(context, new GroupLedgerService(context))
        {
            ControllerContext = new ControllerContext
            {
                HttpContext = new DefaultHttpContext
                {
                    User = new ClaimsPrincipal(new ClaimsIdentity(
                        new[] { new Claim(ClaimTypes.NameIdentifier, userId.ToString()) }, "test"))
                }
            }
        };

        var result = Assert.IsType<OkObjectResult>(await controller.GetBalances());
        return JsonDocument.Parse(JsonSerializer.Serialize(result.Value)).RootElement.Clone();
    }

    [Fact]
    public async Task PersonWithOffsettingGroups_StaysListedWithDirectionPerGroup()
    {
        var groupA = _db.SeedGroup(1, 2);
        var groupB = _db.SeedGroup(1, 2);
        await AddExpenseAsync(groupA, payerId: 1, amount: 100m); // 2, 1'e 50 borçlu
        await AddExpenseAsync(groupB, payerId: 2, amount: 100m); // 1, 2'ye 50 borçlu

        var summary = await GetBalancesAsync(1);

        var person = Assert.Single(summary.GetProperty("people").EnumerateArray());
        Assert.Equal(2, person.GetProperty("userId").GetInt32());
        Assert.Equal(0m, person.GetProperty("amount").GetDecimal());

        var groups = person.GetProperty("groups").EnumerateArray()
            .ToDictionary(g => g.GetProperty("groupId").GetInt32(), g => g.GetProperty("amount").GetDecimal());
        Assert.Equal(50m, groups[groupA]);
        Assert.Equal(-50m, groups[groupB]);

        var total = Assert.Single(summary.GetProperty("totals").EnumerateArray());
        Assert.Equal(50m, total.GetProperty("receivable").GetDecimal());
        Assert.Equal(50m, total.GetProperty("payable").GetDecimal());
        Assert.Equal(0m, total.GetProperty("net").GetDecimal());
    }

    [Fact]
    public async Task SettledGroups_ProduceNoPeople()
    {
        var group = _db.SeedGroup(1, 2);
        await AddExpenseAsync(group, payerId: 1, amount: 100m);
        await AddExpenseAsync(group, payerId: 2, amount: 100m);

        var summary = await GetBalancesAsync(1);

        Assert.Empty(summary.GetProperty("people").EnumerateArray());
    }

    public void Dispose() => _db.Dispose();

    [Fact]
    public async Task Totals_PreferCurrencyWithMoreOpenGroups_NotLargerAmount()
    {
        var tryGroup1 = _db.SeedGroup(1, 2);
        var tryGroup2 = _db.SeedGroup(1, 2);
        var eurGroup = _db.SeedGroup(1, 2);
        using (var context = _db.NewContext())
        {
            context.Groups.Single(g => g.Id == eurGroup).Currency = "EUR";
            context.SaveChanges();
        }
        await AddExpenseAsync(tryGroup1, payerId: 1, amount: 10m);
        await AddExpenseAsync(tryGroup2, payerId: 1, amount: 10m);
        await AddExpenseAsync(eurGroup, payerId: 1, amount: 1000m);

        var summary = await GetBalancesAsync(1);

        var currencies = summary.GetProperty("totals").EnumerateArray()
            .Select(t => t.GetProperty("currency").GetString()).ToList();
        Assert.Equal(new[] { "TRY", "EUR" }, currencies);
    }
}
