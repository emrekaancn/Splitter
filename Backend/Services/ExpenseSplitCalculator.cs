using Split.Models;

namespace Split.Services;

public record SplitParticipant(int UserId, decimal? Value = null);

public record CalculatedShare(int UserId, decimal ShareAmount, decimal? Value);

/// <summary>Bölüşüm girdisi geçersiz olduğunda fırlatılır; mesaj kullanıcıya gösterilebilir (Türkçe).</summary>
public class SplitValidationException : Exception
{
    public SplitValidationException(string message) : base(message) { }
}

/// <summary>
/// Bir harcamanın katılımcılara nasıl bölüneceğini hesaplar. Payların toplamı her zaman tutara eşittir.
/// </summary>
public static class ExpenseSplitCalculator
{
    public static IReadOnlyList<CalculatedShare> Calculate(decimal amount, SplitType splitType, IReadOnlyList<SplitParticipant> participants)
    {
        ValidateAmount(amount);

        if (participants.Count == 0)
            throw new SplitValidationException("En az bir katılımcı seçmelisin");

        if (participants.Select(p => p.UserId).Distinct().Count() != participants.Count)
            throw new SplitValidationException("Bir kişi birden fazla kez seçilemez");

        return splitType switch
        {
            SplitType.Equal => SplitEqual(amount, participants),
            SplitType.Exact => SplitExact(amount, participants),
            SplitType.Percentage => SplitPercentage(amount, participants),
            SplitType.Shares => SplitShares(amount, participants),
            _ => throw new SplitValidationException("Geçersiz bölüşüm türü")
        };
    }

    public static void ValidateAmount(decimal amount)
    {
        if (amount <= 0)
            throw new SplitValidationException("Tutar sıfırdan büyük olmalı");
        if (amount > Money.MaxAmount)
            throw new SplitValidationException("Tutar çok büyük");
        if (!Money.HasAtMostTwoDecimals(amount))
            throw new SplitValidationException("Tutar en fazla 2 ondalık basamak içerebilir");
    }

    private static IReadOnlyList<CalculatedShare> SplitEqual(decimal amount, IReadOnlyList<SplitParticipant> participants)
    {
        var amounts = Money.Allocate(amount, participants.Select(_ => 1m).ToList());
        return participants.Select((p, i) => new CalculatedShare(p.UserId, amounts[i], null)).ToList();
    }

    private static IReadOnlyList<CalculatedShare> SplitExact(decimal amount, IReadOnlyList<SplitParticipant> participants)
    {
        var values = RequireValues(participants, "tutar");
        if (values.Any(v => !Money.HasAtMostTwoDecimals(v)))
            throw new SplitValidationException("Kişi tutarları en fazla 2 ondalık basamak içerebilir");

        var sum = values.Sum();
        if (sum != amount)
            throw new SplitValidationException(
                $"Kişi tutarlarının toplamı ({sum:0.00}) harcama tutarına ({amount:0.00}) eşit olmalı");

        return participants.Select((p, i) => new CalculatedShare(p.UserId, values[i], values[i])).ToList();
    }

    private static IReadOnlyList<CalculatedShare> SplitPercentage(decimal amount, IReadOnlyList<SplitParticipant> participants)
    {
        var values = RequireValues(participants, "yüzde");
        if (values.Any(v => v > 100))
            throw new SplitValidationException("Bir kişinin yüzdesi 100'ü geçemez");

        var sum = values.Sum();
        if (Math.Abs(sum - 100m) > 0.01m)
            throw new SplitValidationException($"Yüzdelerin toplamı 100 olmalı (şu an {sum:0.##})");

        var amounts = Money.Allocate(amount, values);
        return participants.Select((p, i) => new CalculatedShare(p.UserId, amounts[i], values[i])).ToList();
    }

    private static IReadOnlyList<CalculatedShare> SplitShares(decimal amount, IReadOnlyList<SplitParticipant> participants)
    {
        var values = RequireValues(participants, "pay");
        if (values.Any(v => v > 1000))
            throw new SplitValidationException("Pay değeri en fazla 1000 olabilir");

        var amounts = Money.Allocate(amount, values);
        return participants.Select((p, i) => new CalculatedShare(p.UserId, amounts[i], values[i])).ToList();
    }

    private static List<decimal> RequireValues(IReadOnlyList<SplitParticipant> participants, string label)
    {
        if (participants.Any(p => p.Value is null))
            throw new SplitValidationException($"Her katılımcı için {label} girilmeli");

        var values = participants.Select(p => p.Value!.Value).ToList();
        if (values.Any(v => v < 0))
            throw new SplitValidationException($"{char.ToUpper(label[0], new System.Globalization.CultureInfo("tr-TR"))}{label[1..]} negatif olamaz");
        if (values.All(v => v == 0))
            throw new SplitValidationException($"En az bir kişinin {label} değeri sıfırdan büyük olmalı");

        return values;
    }
}
