using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Split.Data;
using Split.Models;
using Split.Security;

namespace Split.Controllers;

[Route("api/friends")]
public class FriendController : ApiControllerBase
{
    private readonly AppDbContext _context;

    public FriendController(AppDbContext context)
    {
        _context = context;
    }

    // GET api/friends/search?query=...
    // Kullanıcı adı / ad içinde arar; e-posta yalnızca birebir eşleşmede bulunur ve yanıtta döndürülmez.
    [HttpGet("search")]
    public async Task<IActionResult> SearchUsers([FromQuery] string query)
    {
        if (string.IsNullOrWhiteSpace(query) || query.Trim().Length < 2)
            return BadRequestMessage("Arama sorgusu en az 2 karakter olmalıdır");

        var currentUserId = CurrentUserId;
        var searchQuery = query.Trim();
        var emailQuery = EmailNormalizer.Normalize(searchQuery);

        var users = (await _context.Users
                .Where(u => u.Id != currentUserId)
                .Select(u => new { id = u.Id, username = u.Username, name = u.Name, avatarKey = u.AvatarKey, email = u.Email })
                .ToListAsync())
            .Where(u =>
                ContainsExactCharacters(u.username, searchQuery) ||
                ContainsExactCharacters(u.name, searchQuery) ||
                string.Equals(u.email, emailQuery, StringComparison.OrdinalIgnoreCase))
            .OrderBy(u => string.Equals(u.username, searchQuery, StringComparison.Ordinal) ? 0 : 1)
            .ThenBy(u => u.username)
            .Take(20)
            .ToList();

        var targetIds = users.Select(u => u.id).ToList();
        var friendships = await _context.Friendships
            .Where(f =>
                targetIds.Contains(f.RequesterId) && f.AddresseeId == currentUserId ||
                f.RequesterId == currentUserId && targetIds.Contains(f.AddresseeId))
            .ToListAsync();

        var result = users.Select(u =>
        {
            var friendship = friendships.FirstOrDefault(f =>
                (f.RequesterId == currentUserId && f.AddresseeId == u.id) ||
                (f.RequesterId == u.id && f.AddresseeId == currentUserId));

            return new
            {
                u.id,
                u.username,
                u.name,
                u.avatarKey,
                isFriend = friendship?.Status == FriendshipStatus.Accepted,
                requestSent = friendship?.Status == FriendshipStatus.Pending &&
                              friendship.RequesterId == currentUserId,
                requestReceived = friendship?.Status == FriendshipStatus.Pending &&
                                  friendship.AddresseeId == currentUserId
            };
        });

        return Ok(result);
    }

    // POST api/friends/request — isteği gönderen token'daki kullanıcıdır.
    [HttpPost("request")]
    public async Task<IActionResult> SendFriendRequest([FromBody] SendFriendRequestDto dto)
    {
        var requesterId = CurrentUserId;

        if (requesterId == dto.AddresseeId)
            return BadRequestMessage("Kendinize arkadaşlık isteği gönderemezsiniz");

        var addresseeExists = await _context.Users.AnyAsync(u => u.Id == dto.AddresseeId);
        if (!addresseeExists)
            return NotFoundMessage("Kullanıcı bulunamadı");

        var existingFriendship = await _context.Friendships
            .FirstOrDefaultAsync(f =>
                (f.RequesterId == requesterId && f.AddresseeId == dto.AddresseeId) ||
                (f.RequesterId == dto.AddresseeId && f.AddresseeId == requesterId));

        if (existingFriendship != null)
        {
            switch (existingFriendship.Status)
            {
                case FriendshipStatus.Accepted:
                    return BadRequestMessage("Zaten arkadaşsınız");
                case FriendshipStatus.Pending:
                    return BadRequestMessage("Zaten bekleyen bir arkadaşlık isteği var");
                case FriendshipStatus.Blocked:
                    return BadRequestMessage("Bu kullanıcıya istek gönderilemiyor");
                default:
                    // Reddedilmiş istek: yeni gönderen olarak yeniden aç.
                    existingFriendship.RequesterId = requesterId;
                    existingFriendship.AddresseeId = dto.AddresseeId;
                    existingFriendship.Status = FriendshipStatus.Pending;
                    existingFriendship.CreatedAt = DateTime.UtcNow;
                    existingFriendship.AcceptedAt = null;
                    await _context.SaveChangesAsync();
                    return Ok(new { message = "Arkadaşlık isteği gönderildi", friendshipId = existingFriendship.Id });
            }
        }

        var friendship = new Friendship
        {
            RequesterId = requesterId,
            AddresseeId = dto.AddresseeId,
            Status = FriendshipStatus.Pending,
            CreatedAt = DateTime.UtcNow
        };

        _context.Friendships.Add(friendship);
        await _context.SaveChangesAsync();

        return Ok(new { message = "Arkadaşlık isteği gönderildi", friendshipId = friendship.Id });
    }

    [HttpGet("requests/{userId}")]
    public async Task<IActionResult> GetFriendRequests(int userId)
    {
        if (!IsCurrentUser(userId)) return NotYourAccount();

        var requests = await _context.Friendships
            .Where(f => f.AddresseeId == userId && f.Status == FriendshipStatus.Pending)
            .Select(f => new
            {
                id = f.Id,
                requesterId = f.RequesterId,
                requesterName = f.Requester != null ? f.Requester.Name : "",
                requesterUsername = f.Requester != null ? f.Requester.Username : "",
                requesterAvatarKey = f.Requester != null ? f.Requester.AvatarKey : null,
                createdAt = f.CreatedAt
            })
            .ToListAsync();

        return Ok(requests);
    }

    // Yalnızca isteği alan kişi kabul/ret edebilir.
    [HttpPost("accept/{friendshipId}")]
    public Task<IActionResult> AcceptFriendRequest(int friendshipId) =>
        RespondToRequest(friendshipId, accept: true);

    [HttpPost("reject/{friendshipId}")]
    public Task<IActionResult> RejectFriendRequest(int friendshipId) =>
        RespondToRequest(friendshipId, accept: false);

    private async Task<IActionResult> RespondToRequest(int friendshipId, bool accept)
    {
        var friendship = await _context.Friendships.FindAsync(friendshipId);

        if (friendship == null || friendship.AddresseeId != CurrentUserId)
            return NotFoundMessage("Arkadaşlık isteği bulunamadı");

        if (friendship.Status != FriendshipStatus.Pending)
            return BadRequestMessage("Bu arkadaşlık isteği zaten işlenmiş");

        if (accept)
        {
            friendship.Status = FriendshipStatus.Accepted;
            friendship.AcceptedAt = DateTime.UtcNow;
        }
        else
        {
            friendship.Status = FriendshipStatus.Rejected;
        }

        await _context.SaveChangesAsync();

        return Ok(new { message = accept ? "Arkadaşlık isteği kabul edildi" : "Arkadaşlık isteği reddedildi" });
    }

    [HttpGet("list/{userId}")]
    public async Task<IActionResult> GetFriendsList(int userId)
    {
        if (!IsCurrentUser(userId)) return NotYourAccount();

        var friendships = await _context.Friendships
            .Where(f => f.Status == FriendshipStatus.Accepted &&
                       (f.RequesterId == userId || f.AddresseeId == userId))
            .Include(f => f.Requester)
            .Include(f => f.Addressee)
            .AsNoTracking()
            .ToListAsync();

        var friends = friendships
            .Select(f => new { Friend = f.RequesterId == userId ? f.Addressee : f.Requester, f.AcceptedAt })
            .Where(x => x.Friend != null)
            .Select(x => new
            {
                id = x.Friend!.Id,
                name = x.Friend.Name,
                username = x.Friend.Username,
                avatarKey = x.Friend.AvatarKey,
                friendshipDate = x.AcceptedAt
            })
            .ToList();

        return Ok(friends);
    }

    [HttpGet("status/{userId}/{targetUserId}")]
    public async Task<IActionResult> GetFriendshipStatus(int userId, int targetUserId)
    {
        if (!IsCurrentUser(userId)) return NotYourAccount();

        var friendship = await _context.Friendships
            .FirstOrDefaultAsync(f =>
                (f.RequesterId == userId && f.AddresseeId == targetUserId) ||
                (f.RequesterId == targetUserId && f.AddresseeId == userId));

        if (friendship == null)
            return Ok(new { status = "none", isFriend = false, requestSent = false, requestReceived = false });

        var isRequester = friendship.RequesterId == userId;

        return Ok(new
        {
            status = friendship.Status.ToString().ToLower(),
            isFriend = friendship.Status == FriendshipStatus.Accepted,
            requestSent = isRequester && friendship.Status == FriendshipStatus.Pending,
            requestReceived = !isRequester && friendship.Status == FriendshipStatus.Pending
        });
    }

    private static bool ContainsExactCharacters(string? value, string query)
    {
        if (string.IsNullOrEmpty(value)) return false;

        return value.Contains(query, StringComparison.Ordinal);
    }
}

public class SendFriendRequestDto
{
    public int AddresseeId { get; set; }
}
