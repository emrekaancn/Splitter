using Split.Services;

namespace Split.Tests;

public class MoneyTests
{
    [Theory]
    [InlineData(1.005, 1.01)]
    [InlineData(1.004, 1.00)]
    [InlineData(-1.005, -1.01)]
    [InlineData(2.5, 2.50)]
    public void Round_UsesTwoDecimalsAwayFromZero(decimal input, decimal expected)
    {
        Assert.Equal(expected, Money.Round(input));
    }

    [Fact]
    public void Allocate_EqualWeights_SumsToTotalAndGivesExtraCentsToFirst()
    {
        var result = Money.Allocate(100m, new[] { 1m, 1m, 1m });

        Assert.Equal(new[] { 33.34m, 33.33m, 33.33m }, result);
        Assert.Equal(100m, result.Sum());
    }

    [Fact]
    public void Allocate_ByWeights_UsesLargestRemainder()
    {
        // 10 → 2:1 = 6.666.. / 3.333..; artan 1 kuruş kalanı büyük olana (0.67 > 0.33)
        var result = Money.Allocate(10m, new[] { 2m, 1m });

        Assert.Equal(new[] { 6.67m, 3.33m }, result);
    }

    [Fact]
    public void Allocate_ZeroWeightGetsNothing()
    {
        var result = Money.Allocate(0.05m, new[] { 1m, 0m, 1m });

        Assert.Equal(0m, result[1]);
        Assert.Equal(0.05m, result.Sum());
    }

    [Fact]
    public void Allocate_RejectsAllZeroWeights()
    {
        Assert.Throws<ArgumentException>(() => Money.Allocate(10m, new[] { 0m, 0m }));
    }

    [Theory]
    [InlineData(0.01)]
    [InlineData(1)]
    [InlineData(99.99)]
    [InlineData(1234567.89)]
    public void Allocate_NeverLosesOrCreatesCents(decimal total)
    {
        var weights = new[] { 1m, 2m, 3m, 7m, 0.5m };
        Assert.Equal(total, Money.Allocate(total, weights).Sum());
    }
}
