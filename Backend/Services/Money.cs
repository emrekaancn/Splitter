namespace Split.Services;

/// <summary>
/// Para hesaplarının tek yuvarlama noktası. Tüm tutarlar 2 haneye, MidpointRounding.AwayFromZero ile yuvarlanır.
/// </summary>
public static class Money
{
    public const decimal MaxAmount = 10_000_000m;

    public static decimal Round(decimal value) => Math.Round(value, 2, MidpointRounding.AwayFromZero);

    public static bool HasAtMostTwoDecimals(decimal value) => decimal.Round(value, 2) == value;

    public static long ToCents(decimal value) => (long)(Round(value) * 100m);

    public static decimal FromCents(long cents) => cents / 100m;

    /// <summary>
    /// Toplamı ağırlıklara göre kuruş hassasiyetinde böler (en büyük kalan yöntemi).
    /// Sonuçların toplamı her zaman yuvarlanmış toplama eşittir. Eşitlikte önce gelen kişi fazla kuruşu alır.
    /// </summary>
    public static decimal[] Allocate(decimal total, IReadOnlyList<decimal> weights)
    {
        if (weights.Count == 0)
            throw new ArgumentException("En az bir ağırlık gerekli", nameof(weights));
        if (weights.Any(w => w < 0))
            throw new ArgumentException("Ağırlıklar negatif olamaz", nameof(weights));

        var weightSum = weights.Sum();
        if (weightSum <= 0)
            throw new ArgumentException("Ağırlıkların toplamı sıfırdan büyük olmalı", nameof(weights));

        var totalCents = ToCents(total);
        var cents = new long[weights.Count];
        var remainders = new decimal[weights.Count];
        long allocated = 0;

        for (var i = 0; i < weights.Count; i++)
        {
            var exact = totalCents * weights[i] / weightSum;
            cents[i] = (long)decimal.Floor(exact);
            remainders[i] = exact - cents[i];
            allocated += cents[i];
        }

        var leftover = totalCents - allocated;
        foreach (var index in Enumerable.Range(0, weights.Count)
                     .Where(i => weights[i] > 0)
                     .OrderByDescending(i => remainders[i])
                     .ThenBy(i => i)
                     .Take((int)leftover))
        {
            cents[index]++;
        }

        return cents.Select(FromCents).ToArray();
    }
}
