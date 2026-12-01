using System.Text.Json.Serialization;

namespace Split.Models;

public enum SplitType
{
    Equal,       // katılımcılar arasında eşit
    Exact,       // her kişiye tutar olarak
    Percentage,  // her kişiye yüzde olarak
    Shares       // pay oranına göre (ör. 2:1:1)
}

public class Expense
{
    public int Id { get; set; }

    public decimal Amount { get; set; }

    public string Category { get; set; } = string.Empty;

    public string? Description { get; set; }

    public DateTime Date { get; set; } = DateTime.UtcNow;

    public SplitType SplitType { get; set; } = SplitType.Equal;

    // Harcamayı ödeyen
    public int PaidByUserId { get; set; }

    [JsonIgnore]
    public User? PaidBy { get; set; }

    // Harcamayı sisteme giren (eski kayıtlarda boş olabilir)
    public int? CreatedByUserId { get; set; }

    [JsonIgnore]
    public User? CreatedBy { get; set; }

    public int GroupId { get; set; }

    [JsonIgnore]
    public Group? Group { get; set; }

    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public DateTime? UpdatedAt { get; set; }

    public ICollection<ExpenseShare> Shares { get; set; } = new List<ExpenseShare>();
}
