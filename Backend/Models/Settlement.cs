using System.Text.Json.Serialization;

namespace Split.Models;

public enum SettlementStatus
{
    Pending,    // borçlu "ödedim" dedi, alacaklının onayı bekleniyor
    Confirmed,  // alacaklı onayladı (veya ödemeyi kendisi kaydetti)
    Rejected    // alacaklı reddetti
}

/// <summary>
/// Grup içinde iki kişi arasındaki geri ödeme. Harcamalardan bağımsızdır; kısmi ödeme serbesttir.
/// Bakiyeye yalnızca onaylanmış (Confirmed) kayıtlar etki eder.
/// </summary>
public class Settlement
{
    public int Id { get; set; }

    public int GroupId { get; set; }

    [JsonIgnore]
    public Group? Group { get; set; }

    public int FromUserId { get; set; }

    [JsonIgnore]
    public User? FromUser { get; set; }

    public int ToUserId { get; set; }

    [JsonIgnore]
    public User? ToUser { get; set; }

    public decimal Amount { get; set; }

    public SettlementStatus Status { get; set; } = SettlementStatus.Pending;

    public string? Note { get; set; }

    public int CreatedByUserId { get; set; }

    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public DateTime? ConfirmedAt { get; set; }
    public DateTime? RejectedAt { get; set; }
}
