namespace Split.Security;

public class JwtOptions
{
    public const string SectionName = "Jwt";
    public const int MinimumKeyBytes = 32;

    public string Key { get; set; } = string.Empty;
    public string Issuer { get; set; } = string.Empty;
    public string Audience { get; set; } = string.Empty;
    public int ExpiresDays { get; set; } = 30;

    public static JwtOptions FromConfiguration(IConfiguration configuration)
    {
        var options = configuration.GetSection(SectionName).Get<JwtOptions>() ?? new JwtOptions();

        if (string.IsNullOrWhiteSpace(options.Key))
            throw new InvalidOperationException(
                "Jwt:Key ayarlanmamış. Geliştirmede 'dotnet user-secrets set Jwt:Key <anahtar>', " +
                "canlıda 'Jwt__Key' ortam değişkenini kullanın.");

        if (System.Text.Encoding.UTF8.GetByteCount(options.Key) < MinimumKeyBytes)
            throw new InvalidOperationException($"Jwt:Key en az {MinimumKeyBytes} bayt olmalı.");

        if (string.IsNullOrWhiteSpace(options.Issuer) || string.IsNullOrWhiteSpace(options.Audience))
            throw new InvalidOperationException("Jwt:Issuer ve Jwt:Audience ayarlanmalı.");

        if (options.ExpiresDays <= 0)
            options.ExpiresDays = 30;

        return options;
    }
}
