using System.Text.RegularExpressions;

namespace Split.Services;

/// <summary>
/// IBAN normalizasyonu ve doğrulaması (ISO 13616: biçim + mod-97 kontrol basamağı).
/// </summary>
public static partial class Iban
{
    [GeneratedRegex("^[A-Z]{2}[0-9]{2}[A-Z0-9]{11,30}$")]
    private static partial Regex FormatRegex();

    /// <summary>Boşlukları atar, büyük harfe çevirir.</summary>
    public static string Normalize(string? value) =>
        new string((value ?? string.Empty).Where(c => !char.IsWhiteSpace(c)).ToArray()).ToUpperInvariant();

    /// <returns>Geçersizse Türkçe hata mesajı, geçerliyse null.</returns>
    public static string? Validate(string normalized)
    {
        if (!FormatRegex().IsMatch(normalized))
            return "IBAN biçimi geçersiz. Ör. TR12 0006 1005 1978 6457 8413 26";

        if (normalized.StartsWith("TR", StringComparison.Ordinal) && normalized.Length != 26)
            return "Türkiye IBAN'ı 26 karakter olmalı";

        if (!HasValidChecksum(normalized))
            return "IBAN kontrol basamağı tutmuyor, lütfen kontrol et";

        return null;
    }

    /// <summary>"TR120006..." → "TR12 0006 ..." (4'lü gruplar).</summary>
    public static string Format(string normalized) =>
        string.Join(' ', Enumerable.Range(0, (normalized.Length + 3) / 4)
            .Select(i => normalized.Substring(i * 4, Math.Min(4, normalized.Length - i * 4))));

    private static bool HasValidChecksum(string iban)
    {
        // İlk 4 karakter sona taşınır, harfler sayıya çevrilir (A=10 … Z=35), mod 97 == 1 olmalı.
        var rearranged = iban[4..] + iban[..4];
        var remainder = 0;
        foreach (var ch in rearranged)
        {
            var value = char.IsDigit(ch) ? ch - '0' : ch - 'A' + 10;
            remainder = value < 10
                ? (remainder * 10 + value) % 97
                : (remainder * 100 + value) % 97;
        }
        return remainder == 1;
    }
}
