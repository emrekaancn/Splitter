using System.Text.Json.Serialization;

namespace Split.Models;

/// <summary>
/// Bir harcamada bir kişinin payına düşen tutar. Bir harcamanın payları toplamı her zaman tutarına eşittir.
/// </summary>
public class ExpenseShare
{
    public int ExpenseId { get; set; }

    [JsonIgnore]
    public Expense? Expense { get; set; }

    public int UserId { get; set; }

    [JsonIgnore]
    public User? User { get; set; }

    /// <summary>Kişinin payına düşen tutar (2 hane).</summary>
    public decimal ShareAmount { get; set; }

    /// <summary>Kullanıcının girdiği değer: Exact → tutar, Percentage → yüzde, Shares → pay; Equal → null.</summary>
    public decimal? Value { get; set; }
}
