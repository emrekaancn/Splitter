using Split.Models;
using Split.Services;

namespace Split.Tests;

public class ExpenseSplitCalculatorTests
{
    private static SplitParticipant P(int userId, decimal? value = null) => new(userId, value);

    private static Dictionary<int, decimal> Shares(IEnumerable<CalculatedShare> shares) =>
        shares.ToDictionary(s => s.UserId, s => s.ShareAmount);

    [Fact]
    public void Equal_SplitsEvenlyAndKeepsTotal()
    {
        var shares = Shares(ExpenseSplitCalculator.Calculate(100m, SplitType.Equal, new[] { P(1), P(2), P(3) }));

        Assert.Equal(33.34m, shares[1]);
        Assert.Equal(33.33m, shares[2]);
        Assert.Equal(33.33m, shares[3]);
        Assert.Equal(100m, shares.Values.Sum());
    }

    [Fact]
    public void Equal_OnlySelectedParticipantsShare()
    {
        var shares = Shares(ExpenseSplitCalculator.Calculate(90m, SplitType.Equal, new[] { P(1), P(3) }));

        Assert.Equal(2, shares.Count);
        Assert.Equal(45m, shares[1]);
        Assert.Equal(45m, shares[3]);
    }

    [Fact]
    public void Exact_UsesGivenAmounts()
    {
        var result = ExpenseSplitCalculator.Calculate(100m, SplitType.Exact, new[] { P(1, 70m), P(2, 30m) });

        Assert.Equal(70m, Shares(result)[1]);
        Assert.Equal(30m, result.Single(s => s.UserId == 2).Value);
    }

    [Fact]
    public void Exact_RejectsWhenSumDiffers()
    {
        var ex = Assert.Throws<SplitValidationException>(() =>
            ExpenseSplitCalculator.Calculate(100m, SplitType.Exact, new[] { P(1, 70m), P(2, 20m) }));

        Assert.Contains("eşit olmalı", ex.Message);
    }

    [Fact]
    public void Percentage_AllocatesByPercentAndKeepsTotal()
    {
        var shares = Shares(ExpenseSplitCalculator.Calculate(99.99m, SplitType.Percentage,
            new[] { P(1, 50m), P(2, 25m), P(3, 25m) }));

        // Kesin değerler 49.995 / 24.9975 / 24.9975 → artan 2 kuruş kalanı büyük olanlara (0.75 > 0.5)
        Assert.Equal(49.99m, shares[1]);
        Assert.Equal(25.00m, shares[2]);
        Assert.Equal(25.00m, shares[3]);
        Assert.Equal(99.99m, shares.Values.Sum());
    }

    [Fact]
    public void Percentage_RejectsWhenNotHundred()
    {
        Assert.Throws<SplitValidationException>(() =>
            ExpenseSplitCalculator.Calculate(100m, SplitType.Percentage, new[] { P(1, 60m), P(2, 30m) }));
    }

    [Fact]
    public void Shares_AllocatesByRatio()
    {
        var shares = Shares(ExpenseSplitCalculator.Calculate(120m, SplitType.Shares,
            new[] { P(1, 2m), P(2, 1m), P(3, 1m) }));

        Assert.Equal(60m, shares[1]);
        Assert.Equal(30m, shares[2]);
        Assert.Equal(30m, shares[3]);
    }

    [Fact]
    public void NonEqual_RequiresValueForEveryone()
    {
        Assert.Throws<SplitValidationException>(() =>
            ExpenseSplitCalculator.Calculate(100m, SplitType.Shares, new[] { P(1, 1m), P(2) }));
    }

    [Theory]
    [InlineData(0)]
    [InlineData(-5)]
    [InlineData(10.001)]
    public void RejectsInvalidAmount(decimal amount)
    {
        Assert.Throws<SplitValidationException>(() =>
            ExpenseSplitCalculator.Calculate(amount, SplitType.Equal, new[] { P(1) }));
    }

    [Fact]
    public void RejectsDuplicateParticipants()
    {
        Assert.Throws<SplitValidationException>(() =>
            ExpenseSplitCalculator.Calculate(10m, SplitType.Equal, new[] { P(1), P(1) }));
    }

    [Fact]
    public void RejectsNoParticipants()
    {
        Assert.Throws<SplitValidationException>(() =>
            ExpenseSplitCalculator.Calculate(10m, SplitType.Equal, Array.Empty<SplitParticipant>()));
    }
}
