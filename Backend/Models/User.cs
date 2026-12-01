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

    [JsonIgnore]
    public ICollection<GroupMember> GroupMemberships { get; set; } = new List<GroupMember>();
    [JsonIgnore]
    public ICollection<Expense> PaidExpenses { get; set; } = new List<Expense>();
    [JsonIgnore]
    public ICollection<Friendship> SentFriendRequests { get; set; } = new List<Friendship>();
    [JsonIgnore]
    public ICollection<Friendship> ReceivedFriendRequests { get; set; } = new List<Friendship>();
}
