using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Split.Data;
using Split.Models;

namespace Split.Controllers;

[ApiController]
[Route("api/friends")]
public class FriendController : ControllerBase
{
    private readonly AppDbContext _context;

    public FriendController(AppDbContext context)
    {
        _context = context;
    }

    [HttpGet("search")]
    public async Task<IActionResult> SearchUsers([FromQuery] string query, [FromQuery] int? currentUserId)
    {
        try
        {
            if (string.IsNullOrWhiteSpace(query) || query.Length < 2)
            {
                return BadRequest(new { error = "Arama sorgusu en az 2 karakter olmalıdır" });
            }

            var searchQuery = query.Trim();
            var users = (await _context.Users
                .Where(u => !currentUserId.HasValue || u.Id != currentUserId.Value)
                .Select(u => new
                {
                    id = u.Id,
                    username = u.Username,
                    name = u.Name,
                    email = u.Email
                })
                .ToListAsync())
                .Where(u =>
                    ContainsExactCharacters(u.username, searchQuery) ||
                    ContainsExactCharacters(u.name, searchQuery) ||
                    ContainsExactCharacters(u.email, searchQuery))
                .OrderBy(u => string.Equals(u.username, searchQuery, StringComparison.Ordinal) ? 0 : 1)
                .ThenBy(u => u.username)
                .Take(20)
                .ToList();

            if (!currentUserId.HasValue)
                return Ok(users);

            var targetIds = users.Select(u => u.id).ToList();
            var friendships = await _context.Friendships
                .Where(f =>
                    targetIds.Contains(f.RequesterId) && f.AddresseeId == currentUserId.Value ||
                    f.RequesterId == currentUserId.Value && targetIds.Contains(f.AddresseeId))
                .ToListAsync();

            var result = users.Select(u =>
            {
                var friendship = friendships.FirstOrDefault(f =>
                    (f.RequesterId == currentUserId.Value && f.AddresseeId == u.id) ||
                    (f.RequesterId == u.id && f.AddresseeId == currentUserId.Value));

                return new
                {
                    u.id,
                    u.username,
                    u.name,
                    u.email,
                    isFriend = friendship?.Status == FriendshipStatus.Accepted,
                    requestSent = friendship?.Status == FriendshipStatus.Pending &&
                                  friendship.RequesterId == currentUserId.Value,
                    requestReceived = friendship?.Status == FriendshipStatus.Pending &&
                                      friendship.AddresseeId == currentUserId.Value
                };
            });

            return Ok(result);
        }
        catch (Exception ex)
        {
            return StatusCode(500, new { error = "Kullanıcı aranırken hata oluştu", details = ex.Message });
        }
    }

    [HttpPost("request")]
    public async Task<IActionResult> SendFriendRequest([FromBody] SendFriendRequestDto dto)
    {
        try
        {
            var requester = await _context.Users.FindAsync(dto.RequesterId);
            var addressee = await _context.Users.FindAsync(dto.AddresseeId);

            if (requester == null || addressee == null)
            {
                return BadRequest(new { error = "Geçersiz kullanıcı ID'leri" });
            }

            if (dto.RequesterId == dto.AddresseeId)
            {
                return BadRequest(new { error = "Kendinize arkadaşlık isteği gönderemezsiniz" });
            }

            var existingFriendship = await _context.Friendships
                .FirstOrDefaultAsync(f =>
                    (f.RequesterId == dto.RequesterId && f.AddresseeId == dto.AddresseeId) ||
                    (f.RequesterId == dto.AddresseeId && f.AddresseeId == dto.RequesterId));

            if (existingFriendship != null)
            {
                if (existingFriendship.Status == FriendshipStatus.Accepted)
                {
                    return BadRequest(new { error = "Zaten arkadaşsınız" });
                }
                else if (existingFriendship.Status == FriendshipStatus.Pending)
                {
                    return BadRequest(new { error = "Zaten bekleyen bir arkadaşlık isteği var" });
                }
                else
                {
                    existingFriendship.Status = FriendshipStatus.Pending;
                    existingFriendship.CreatedAt = DateTime.UtcNow;
                    existingFriendship.AcceptedAt = null;
                    await _context.SaveChangesAsync();
                    return Ok(new { message = "Arkadaşlık isteği güncellendi", friendshipId = existingFriendship.Id });
                }
            }

            var friendship = new Friendship
            {
                RequesterId = dto.RequesterId,
                AddresseeId = dto.AddresseeId,
                Status = FriendshipStatus.Pending,
                CreatedAt = DateTime.UtcNow
            };

            _context.Friendships.Add(friendship);
            await _context.SaveChangesAsync();

            return Ok(new { message = "Arkadaşlık isteği gönderildi", friendshipId = friendship.Id });
        }
        catch (Exception ex)
        {
            return StatusCode(500, new { error = "Arkadaşlık isteği gönderilirken hata oluştu", details = ex.Message });
        }
    }

    [HttpGet("requests/{userId}")]
    public async Task<IActionResult> GetFriendRequests(int userId)
    {
        try
        {
            var requests = await _context.Friendships
                .Where(f => f.AddresseeId == userId && f.Status == FriendshipStatus.Pending)
                .Include(f => f.Requester)
                .Select(f => new
                {
                    id = f.Id,
                    requesterId = f.RequesterId,
                    requesterName = f.Requester != null ? f.Requester.Name : "",
                    requesterUsername = f.Requester != null ? f.Requester.Username : "",
                    requesterEmail = f.Requester != null ? f.Requester.Email : "",
                    createdAt = f.CreatedAt
                })
                .ToListAsync();

            return Ok(requests);
        }
        catch (Exception ex)
        {
            return StatusCode(500, new { error = "Arkadaşlık istekleri alınırken hata oluştu", details = ex.Message });
        }
    }

    [HttpPost("accept/{friendshipId}")]
    public async Task<IActionResult> AcceptFriendRequest(int friendshipId)
    {
        try
        {
            var friendship = await _context.Friendships.FindAsync(friendshipId);

            if (friendship == null)
            {
                return NotFound(new { error = "Arkadaşlık isteği bulunamadı" });
            }

            if (friendship.Status != FriendshipStatus.Pending)
            {
                return BadRequest(new { error = "Bu arkadaşlık isteği zaten işlenmiş" });
            }

            friendship.Status = FriendshipStatus.Accepted;
            friendship.AcceptedAt = DateTime.UtcNow;

            await _context.SaveChangesAsync();

            return Ok(new { message = "Arkadaşlık isteği kabul edildi" });
        }
        catch (Exception ex)
        {
            return StatusCode(500, new { error = "Arkadaşlık isteği kabul edilirken hata oluştu", details = ex.Message });
        }
    }

    [HttpPost("reject/{friendshipId}")]
    public async Task<IActionResult> RejectFriendRequest(int friendshipId)
    {
        try
        {
            var friendship = await _context.Friendships.FindAsync(friendshipId);

            if (friendship == null)
            {
                return NotFound(new { error = "Arkadaşlık isteği bulunamadı" });
            }

            if (friendship.Status != FriendshipStatus.Pending)
            {
                return BadRequest(new { error = "Bu arkadaşlık isteği zaten işlenmiş" });
            }

            friendship.Status = FriendshipStatus.Rejected;

            await _context.SaveChangesAsync();

            return Ok(new { message = "Arkadaşlık isteği reddedildi" });
        }
        catch (Exception ex)
        {
            return StatusCode(500, new { error = "Arkadaşlık isteği reddedilirken hata oluştu", details = ex.Message });
        }
    }

    [HttpGet("list/{userId}")]
    public async Task<IActionResult> GetFriendsList(int userId)
    {
        try
        {
            var friends = await _context.Friendships
                .Where(f => f.Status == FriendshipStatus.Accepted &&
                           (f.RequesterId == userId || f.AddresseeId == userId))
                .Include(f => f.Requester)
                .Include(f => f.Addressee)
                .Select(f => new
                {
                    id = f.RequesterId == userId
                        ? (f.Addressee != null ? f.Addressee.Id : 0)
                        : (f.Requester != null ? f.Requester.Id : 0),
                    name = f.RequesterId == userId
                        ? (f.Addressee != null ? f.Addressee.Name : "")
                        : (f.Requester != null ? f.Requester.Name : ""),
                    username = f.RequesterId == userId
                        ? (f.Addressee != null ? f.Addressee.Username : "")
                        : (f.Requester != null ? f.Requester.Username : ""),
                    email = f.RequesterId == userId
                        ? (f.Addressee != null ? f.Addressee.Email : "")
                        : (f.Requester != null ? f.Requester.Email : ""),
                    friendshipDate = f.AcceptedAt
                })
                .ToListAsync();

            return Ok(friends);
        }
        catch (Exception ex)
        {
            return StatusCode(500, new { error = "Arkadaş listesi alınırken hata oluştu", details = ex.Message });
        }
    }

    [HttpGet("status/{userId}/{targetUserId}")]
    public async Task<IActionResult> GetFriendshipStatus(int userId, int targetUserId)
    {
        try
        {
            var friendship = await _context.Friendships
                .FirstOrDefaultAsync(f =>
                    (f.RequesterId == userId && f.AddresseeId == targetUserId) ||
                    (f.RequesterId == targetUserId && f.AddresseeId == userId));

            if (friendship == null)
            {
                return Ok(new { status = "none", isFriend = false, requestSent = false, requestReceived = false });
            }

            var isRequester = friendship.RequesterId == userId;
            var isFriend = friendship.Status == FriendshipStatus.Accepted;
            var requestSent = isRequester && friendship.Status == FriendshipStatus.Pending;
            var requestReceived = !isRequester && friendship.Status == FriendshipStatus.Pending;

            return Ok(new
            {
                status = friendship.Status.ToString().ToLower(),
                isFriend,
                requestSent,
                requestReceived
            });
        }
        catch (Exception ex)
        {
            return StatusCode(500, new { error = "Arkadaşlık durumu alınırken hata oluştu", details = ex.Message });
        }
    }

    private static bool ContainsExactCharacters(string? value, string query)
    {
        if (string.IsNullOrEmpty(value)) return false;

        return value.Contains(query, StringComparison.Ordinal);
    }
}

public class SendFriendRequestDto
{
    public int RequesterId { get; set; }
    public int AddresseeId { get; set; }
}
