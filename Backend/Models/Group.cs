using System.ComponentModel.DataAnnotations;
using Split.Services;

namespace Split.Models;

public class Group
{
    public int Id { get; set; }

    [Required]
    [MaxLength(100)]
    public string Name { get; set; } = string.Empty;

    public string? Description { get; set; }

    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

    public DateTime? DeadlineAt { get; set; }

    public string? PhotoUrl { get; set; }

    /// <summary>Grubun tek para birimi (ISO 4217). Gruptaki tüm tutarlar bu birimdedir.</summary>
    [MaxLength(3)]
    public string Currency { get; set; } = Currencies.Default;

    // Navigation properties
    public ICollection<GroupMember> Members { get; set; } = new List<GroupMember>();
    public ICollection<Expense> Expenses { get; set; } = new List<Expense>();
    public ICollection<Settlement> Settlements { get; set; } = new List<Settlement>();
}
