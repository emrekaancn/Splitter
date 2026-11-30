namespace Split.Security;

/// <summary>
/// Şifre kuralı. Frontend'deki src/utils/validation.js ile aynı tutulmalı.
/// </summary>
public static class PasswordPolicy
{
    public const int MinLength = 8;

    /// <returns>Kural ihlal edildiyse Türkçe hata mesajı, aksi halde null.</returns>
    public static string? Validate(string? password)
    {
        if (string.IsNullOrWhiteSpace(password))
            return "Şifre gerekli";

        if (password.Length < MinLength)
            return $"Şifre en az {MinLength} karakter olmalı";

        if (!password.Any(char.IsUpper))
            return "Şifre en az bir büyük harf içermeli";

        if (!password.Any(char.IsDigit))
            return "Şifre en az bir rakam içermeli";

        return null;
    }
}

public static class EmailNormalizer
{
    public static string Normalize(string? email) => (email ?? string.Empty).Trim().ToLowerInvariant();

    public static bool IsValid(string email)
    {
        var at = email.IndexOf('@');
        return at > 0 && at == email.LastIndexOf('@') && email.IndexOf('.', at) > at + 1 && !email.EndsWith('.');
    }
}
