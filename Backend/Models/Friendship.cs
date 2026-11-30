using System.ComponentModel.DataAnnotations;

namespace Split.Models
{
    public class Friendship
    {
        public int Id { get; set; }
        
        [Required]
        public int RequesterId { get; set; }
        
        [Required]
        public int AddresseeId { get; set; }
        
        [Required]
        public FriendshipStatus Status { get; set; } = FriendshipStatus.Pending;
        
        public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
        public DateTime? AcceptedAt { get; set; }
        
        // Navigation properties
        public User? Requester { get; set; }
        public User? Addressee { get; set; }
    }

    public enum FriendshipStatus
    {
        Pending = 0,
        Accepted = 1,
        Rejected = 2,
        Blocked = 3
    }
}
