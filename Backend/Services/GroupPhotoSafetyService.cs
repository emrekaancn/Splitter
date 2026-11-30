namespace Split.Services;

public class GroupPhotoSafetyService
{
    private const int MaxBytes = 2 * 1024 * 1024;
    private static readonly HashSet<string> AllowedMimeTypes = new(StringComparer.OrdinalIgnoreCase)
    {
        "image/jpeg",
        "image/png",
        "image/webp"
    };

    public GroupPhotoSafetyResult Validate(string? base64Image, string? mimeType)
    {
        if (string.IsNullOrWhiteSpace(base64Image))
            return GroupPhotoSafetyResult.Reject("Fotoğraf verisi bulunamadı");

        if (string.IsNullOrWhiteSpace(mimeType) || !AllowedMimeTypes.Contains(mimeType))
            return GroupPhotoSafetyResult.Reject("Yalnızca JPEG, PNG veya WebP fotoğraf yüklenebilir");

        var payload = StripDataUrlPrefix(base64Image);
        byte[] bytes;

        try
        {
            bytes = Convert.FromBase64String(payload);
        }
        catch
        {
            return GroupPhotoSafetyResult.Reject("Fotoğraf formatı okunamadı");
        }

        if (bytes.Length == 0)
            return GroupPhotoSafetyResult.Reject("Boş fotoğraf yüklenemez");

        if (bytes.Length > MaxBytes)
            return GroupPhotoSafetyResult.Reject("Fotoğraf en fazla 2 MB olabilir");

        if (!HasExpectedSignature(bytes, mimeType))
            return GroupPhotoSafetyResult.Reject("Fotoğraf dosyası türü doğrulanamadı");

        return GroupPhotoSafetyResult.Approve(bytes);
    }

    private static string StripDataUrlPrefix(string value)
    {
        var commaIndex = value.IndexOf(',');
        return value.StartsWith("data:", StringComparison.OrdinalIgnoreCase) && commaIndex >= 0
            ? value[(commaIndex + 1)..]
            : value;
    }

    private static bool HasExpectedSignature(byte[] bytes, string mimeType)
    {
        if (mimeType.Equals("image/jpeg", StringComparison.OrdinalIgnoreCase))
            return bytes.Length > 3 && bytes[0] == 0xFF && bytes[1] == 0xD8 && bytes[2] == 0xFF;

        if (mimeType.Equals("image/png", StringComparison.OrdinalIgnoreCase))
            return bytes.Length > 8 &&
                   bytes[0] == 0x89 &&
                   bytes[1] == 0x50 &&
                   bytes[2] == 0x4E &&
                   bytes[3] == 0x47;

        if (mimeType.Equals("image/webp", StringComparison.OrdinalIgnoreCase))
            return bytes.Length > 12 &&
                   bytes[0] == 0x52 &&
                   bytes[1] == 0x49 &&
                   bytes[2] == 0x46 &&
                   bytes[3] == 0x46 &&
                   bytes[8] == 0x57 &&
                   bytes[9] == 0x45 &&
                   bytes[10] == 0x42 &&
                   bytes[11] == 0x50;

        return false;
    }
}

public record GroupPhotoSafetyResult(bool IsApproved, byte[]? Bytes, string? Reason)
{
    public static GroupPhotoSafetyResult Approve(byte[] bytes) => new(true, bytes, null);
    public static GroupPhotoSafetyResult Reject(string reason) => new(false, null, reason);
}
