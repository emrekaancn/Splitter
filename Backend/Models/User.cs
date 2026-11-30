using System.Text.Json.Serialization;

namespace Split.Models;

public class User
{
    public int Id { get; set; }
    public string Name { get; set; } = string.Empty;
    public string Username { get; set; } = string.Empty;
    public string Email { get; set; } = string.Empty;
    public string AvatarKey { get; set; } = "smiley-mint";

    [JsonIgnore]
    public string PasswordHash { get; set; } = string.Empty;
    public string? IBAN { get; set; }

    public ICollection<GroupMember> GroupMemberships { get; set; } = new List<GroupMember>();
    public ICollection<Expense> Expenses { get; set; } = new List<Expense>();
    public ICollection<Payment> SentPayments { get; set; } = new List<Payment>();
    public ICollection<Payment> ReceivedPayments { get; set; } = new List<Payment>();
    public ICollection<Friendship> SentFriendRequests { get; set; } = new List<Friendship>();
    public ICollection<Friendship> ReceivedFriendRequests { get; set; } = new List<Friendship>();
}
