namespace Split.Services;

/// <summary>
/// Desteklenen para birimleri. Frontend'deki src/constants/currencies.js ile aynı tutulmalı.
/// </summary>
public static class Currencies
{
    public const string Default = "TRY";

    public static readonly IReadOnlySet<string> Supported = new HashSet<string>(StringComparer.Ordinal)
    {
        "AUD", "BRL", "CAD", "CHF", "CNY", "EUR", "GBP", "HKD", "INR", "JPY",
        "KRW", "MXN", "NOK", "NZD", "PLN", "SAR", "SEK", "SGD", "TRY", "USD"
    };

    /// <summary>Geçerliyse büyük harfli kodu, değilse null döner. Boş değer varsayılan birimdir.</summary>
    public static string? Normalize(string? code)
    {
        if (string.IsNullOrWhiteSpace(code)) return Default;
        var upper = code.Trim().ToUpperInvariant();
        return Supported.Contains(upper) ? upper : null;
    }
}
