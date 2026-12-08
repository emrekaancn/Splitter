using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Split.Controllers;
using Split.Models;

namespace Split.Tests.Integration;

public class UpdateExpenseTests : IDisposable
{
    private const int Admin = 1;
    private readonly TestDb _db = new();
    private readonly int _groupId;

    public UpdateExpenseTests()
    {
        _db.SeedUsers(3);
        _groupId = _db.SeedGroup(1, 2, 3);
    }

    private static List<ExpenseParticipantRequest> People(params int[] ids) =>
        ids.Select(id => new ExpenseParticipantRequest(id, null)).ToList();

    private async Task<int> CreateAsync(decimal amount, List<ExpenseParticipantRequest>? participants = null)
    {
        using var context = _db.NewContext();
        var result = await TestDb.SplitControllerFor(context, Admin).AddExpense(_groupId,
            new SaveExpenseRequest(amount, "Yemek", null, null, Admin, SplitType.Equal, participants));

        Assert.IsType<CreatedResult>(result);
        return context.Expenses.Single().Id;
    }

    private async Task<IActionResult> UpdateAsync(int expenseId, SaveExpenseRequest request)
    {
        using var context = _db.NewContext();
        return await TestDb.SplitControllerFor(context, Admin).UpdateExpense(_groupId, expenseId, request);
    }

    private (Expense Expense, Dictionary<int, ExpenseShare> Shares) Load(int expenseId)
    {
        using var context = _db.NewContext();
        var expense = context.Expenses.AsNoTracking().Include(e => e.Shares).Single(e => e.Id == expenseId);
        return (expense, expense.Shares.ToDictionary(s => s.UserId));
    }

    [Fact]
    public async Task AmountChange_UpdatesExistingShares()
    {
        var id = await CreateAsync(90m);
        Assert.Equal(30m, Load(id).Shares[2].ShareAmount);

        var result = await UpdateAsync(id, new SaveExpenseRequest(120m, "Yemek", null, null, Admin, SplitType.Equal, null));

        Assert.IsType<OkObjectResult>(result);
        var (expense, shares) = Load(id);
        Assert.Equal(120m, expense.Amount);
        Assert.Equal(new[] { 1, 2, 3 }, shares.Keys.OrderBy(k => k));
        Assert.All(shares.Values, s => Assert.Equal(40m, s.ShareAmount));
        Assert.Equal(expense.Amount, shares.Values.Sum(s => s.ShareAmount));
        Assert.NotNull(expense.UpdatedAt);
    }

    [Fact]
    public async Task ParticipantAddedAndRemoved()
    {
        var id = await CreateAsync(100m, People(1, 2));

        var result = await UpdateAsync(id,
            new SaveExpenseRequest(100m, "Yemek", null, null, Admin, SplitType.Equal, People(2, 3)));

        Assert.IsType<OkObjectResult>(result);
        var (expense, shares) = Load(id);
        Assert.Equal(new[] { 2, 3 }, shares.Keys.OrderBy(k => k)); // 1 silindi, 3 eklendi
        Assert.Equal(50m, shares[2].ShareAmount);
        Assert.Equal(50m, shares[3].ShareAmount);
        Assert.Equal(expense.Amount, shares.Values.Sum(s => s.ShareAmount));

        using var context = _db.NewContext();
        Assert.Equal(2, context.ExpenseShares.Count(s => s.ExpenseId == id)); // artık satır kalmadı
    }

    [Fact]
    public async Task EqualToPercentage_StoresValuesAndAmounts()
    {
        var id = await CreateAsync(100m);
        Assert.Null(Load(id).Shares[1].Value);

        var result = await UpdateAsync(id, new SaveExpenseRequest(100m, "Yemek", null, null, Admin, SplitType.Percentage,
            new List<ExpenseParticipantRequest> { new(1, 50m), new(2, 30m), new(3, 20m) }));

        Assert.IsType<OkObjectResult>(result);
        var (expense, shares) = Load(id);
        Assert.Equal(SplitType.Percentage, expense.SplitType);
        Assert.Equal(50m, shares[1].ShareAmount);
        Assert.Equal(30m, shares[2].ShareAmount);
        Assert.Equal(20m, shares[3].ShareAmount);
        Assert.Equal(50m, shares[1].Value);
        Assert.Equal(20m, shares[3].Value);
    }

    [Fact]
    public async Task InvalidUpdate_LeavesSharesUntouched()
    {
        var id = await CreateAsync(90m);

        var result = await UpdateAsync(id, new SaveExpenseRequest(90m, "Yemek", null, null, Admin, SplitType.Percentage,
            new List<ExpenseParticipantRequest> { new(1, 50m), new(2, 40m) }));

        Assert.IsType<BadRequestObjectResult>(result);
        var (expense, shares) = Load(id);
        Assert.Equal(SplitType.Equal, expense.SplitType);
        Assert.Equal(3, shares.Count);
        Assert.All(shares.Values, s => Assert.Equal(30m, s.ShareAmount));
    }

    public void Dispose() => _db.Dispose();
}
