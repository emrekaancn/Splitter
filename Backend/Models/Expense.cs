using System.ComponentModel.DataAnnotations;
using System.Text.Json.Serialization;

namespace Split.Models;

public class Expense
{
    public int Id { get; set; }

    [Required]
    public decimal Amount { get; set; }

    [Required]
    public string Category { get; set; } = string.Empty;

    public string? Description { get; set; }

    public DateTime Date { get; set; } = DateTime.UtcNow;

    // Hangi kullanıcı ödedi
    [Required]
    public int UserId { get; set; }

    [JsonIgnore]
    public User? User { get; set; }

    // Hangi gruba ait
    [Required]
    public int GroupId { get; set; }

    [JsonIgnore]
    public Group? Group { get; set; }

    [JsonIgnore]
    public ICollection<Payment>? Payments { get; set; } = new List<Payment>();
}
