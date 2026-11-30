namespace Split.Models;

public class GroupMember
{
    // Composite PK: GroupId + UserId
    public int GroupId { get; set; }
    public int UserId  { get; set; }

    public DateTime JoinedAt { get; set; } = DateTime.UtcNow;

    // Navigation properties
    public Group Group { get; set; } = null!;
    public User  User  { get; set; } = null!;
}
