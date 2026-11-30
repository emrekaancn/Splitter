using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Split.Data;
using Split.Models;
using Split.Services;

namespace Split.Controllers;

[ApiController]
[Route("api/[controller]")]
public class SplitController : ControllerBase
{
    private readonly AppDbContext          _context;
    private readonly SplitSettlementService _settlementService;
    private readonly GroupPhotoSafetyService _groupPhotoSafetyService;
    private readonly IWebHostEnvironment _environment;

    public SplitController(
        AppDbContext context,
        SplitSettlementService settlementService,
        GroupPhotoSafetyService groupPhotoSafetyService,
        IWebHostEnvironment environment)
    {
        _context           = context;
        _settlementService = settlementService;
        _groupPhotoSafetyService = groupPhotoSafetyService;
        _environment = environment;
    }

    // ─── USERS ────────────────────────────────────────────────

    // POST api/split/users
    [HttpPost("users")]
    public IActionResult AddUser([FromBody] User user)
    {
        _context.Users.Add(user);
        _context.SaveChanges();
        return CreatedAtAction(nameof(AddUser), new { id = user.Id }, user);
    }

    // GET api/split/users
    [HttpGet("users")]
    public IActionResult GetUsers()
    {
        var users = _context.Users.ToList();
        return Ok(users);
    }

    // ─── GROUPS ───────────────────────────────────────────────

    // POST api/split/groups
    [HttpPost("groups")]
    public IActionResult CreateGroup([FromBody] CreateGroupRequest request)
    {
        try
        {
            if (string.IsNullOrWhiteSpace(request.Name))
                return BadRequest("Grup adı zorunludur");

            var group = new Group
            {
                Name = request.Name.Trim(),
                Description = request.Description,
                CreatedAt = DateTime.UtcNow,
                DeadlineAt = request.DeadlineAt
            };

            _context.Groups.Add(group);

            if (request.CreatedById is int createdById)
            {
                var creatorExists = _context.Users.Any(u => u.Id == createdById);
                if (!creatorExists)
                    return BadRequest("Grubu oluşturan kullanıcı bulunamadı");

                _context.GroupMembers.Add(new GroupMember
                {
                    Group = group,
                    UserId = createdById
                });
            }

            _context.SaveChanges();
            var createdGroup = new
            {
                id = group.Id,
                name = group.Name,
                description = group.Description,
                createdAt = group.CreatedAt,
                deadlineAt = group.DeadlineAt,
                photoUrl = group.PhotoUrl,
                members = request.CreatedById is int creatorIdForResponse
                    ? new object[] { new { userId = creatorIdForResponse } }
                    : Array.Empty<object>()
            };

            return Created($"/api/split/groups/{group.Id}", createdGroup);
        }
        catch (Exception ex)
        {
            return StatusCode(500, new
            {
                error = "Grup oluşturulurken hata oluştu",
                details = ex.InnerException?.Message ?? ex.Message
            });
        }
    }

    // GET api/split/groups
    [HttpGet("groups")]
    public IActionResult GetGroups()
    {
        var groups = _context.Groups
            .Include(g => g.Members)
                .ThenInclude(m => m.User)
            .Where(g => g.DeadlineAt == null || g.DeadlineAt > DateTime.UtcNow)
            .ToList();
        return Ok(groups);
    }

    // POST api/split/groups/{groupId}/photo
    [HttpPost("groups/{groupId}/photo")]
    public async Task<IActionResult> UploadGroupPhoto(int groupId, [FromBody] GroupPhotoUploadRequest request)
    {
        var group = await _context.Groups.FindAsync(groupId);
        if (group == null) return NotFound("Grup bulunamadı");

        var safetyResult = _groupPhotoSafetyService.Validate(request.Base64Image, request.MimeType);
        if (!safetyResult.IsApproved || safetyResult.Bytes == null)
            return BadRequest(new { error = safetyResult.Reason ?? "Fotoğraf güvenlik filtresinden geçemedi" });

        var extension = request.MimeType.ToLowerInvariant() switch
        {
            "image/jpeg" => ".jpg",
            "image/png" => ".png",
            "image/webp" => ".webp",
            _ => ".img"
        };

        var webRoot = _environment.WebRootPath ?? Path.Combine(_environment.ContentRootPath, "wwwroot");
        var uploadDir = Path.Combine(webRoot, "uploads", "groups");
        Directory.CreateDirectory(uploadDir);

        var fileName = $"{groupId}-{Guid.NewGuid():N}{extension}";
        var filePath = Path.Combine(uploadDir, fileName);
        await System.IO.File.WriteAllBytesAsync(filePath, safetyResult.Bytes);

        group.PhotoUrl = $"/uploads/groups/{fileName}";
        await _context.SaveChangesAsync();

        return Ok(new { photoUrl = group.PhotoUrl });
    }

    // GET api/split/users/{userId}/groups
    [HttpGet("users/{userId}/groups")]
    public IActionResult GetUserGroups(int userId)
    {
        var userExists = _context.Users.Any(u => u.Id == userId);
        if (!userExists) return NotFound("Kullanıcı bulunamadı");

        var groups = _context.Groups
            .Include(g => g.Members)
                .ThenInclude(m => m.User)
            .Where(g => g.Members.Any(m => m.UserId == userId))
            .Where(g => g.DeadlineAt == null || g.DeadlineAt > DateTime.UtcNow)
            .ToList();

        return Ok(groups);
    }

    // POST api/split/groups/{groupId}/members
    [HttpPost("groups/{groupId}/members")]
    public IActionResult AddMember(int groupId, [FromBody] AddMemberRequest request)
    {
        var group = _context.Groups.Find(groupId);
        if (group == null) return NotFound("Grup bulunamadı");

        if (request.AddedById is not int addedById)
            return BadRequest("Üye eklemek için yönetici bilgisi gerekli");

        if (!IsGroupAdmin(groupId, addedById))
            return BadRequest("Bu gruba yalnızca grup yöneticisi üye ekleyebilir");

        var user = _context.Users.Find(request.UserId);
        if (user == null) return NotFound("Kullanıcı bulunamadı");

        // Zaten üye mi?
        var exists = _context.GroupMembers
            .Any(gm => gm.GroupId == groupId && gm.UserId == request.UserId);
        if (exists) return BadRequest("Kullanıcı zaten bu grubun üyesi");

        _context.GroupMembers.Add(new GroupMember
        {
            GroupId = groupId,
            UserId  = request.UserId
        });

        _context.SaveChanges();
        return Ok(new { message = $"{user.Name} gruba eklendi" });
    }

    // GET api/split/groups/{groupId}/members
    [HttpGet("groups/{groupId}/members")]
    public IActionResult GetGroupMembers(int groupId)
    {
        var group = _context.Groups.Find(groupId);
        if (group == null) return NotFound("Grup bulunamadı");

        var adminUserId = GetGroupAdminUserId(groupId);
        var members = _context.GroupMembers
            .Where(gm => gm.GroupId == groupId)
            .Include(gm => gm.User)
            .OrderBy(gm => gm.JoinedAt)
            .Select(gm => new
            {
                id = gm.UserId,
                name = gm.User != null ? gm.User.Name : "",
                username = gm.User != null ? gm.User.Username : "",
                email = gm.User != null ? gm.User.Email : "",
                joinedAt = gm.JoinedAt,
                isAdmin = adminUserId.HasValue && gm.UserId == adminUserId.Value
            })
            .ToList();

        return Ok(members);
    }

    // GET api/split/groups/{groupId}/weekly-badges
    [HttpGet("groups/{groupId}/weekly-badges")]
    public IActionResult GetGroupWeeklyBadges(int groupId)
    {
        var group = _context.Groups
            .Include(g => g.Members)
                .ThenInclude(gm => gm.User)
            .FirstOrDefault(g => g.Id == groupId);

        if (group == null) return NotFound("Grup bulunamadı");

        var weekStart = GetCurrentWeekStart();
        var weekEnd = weekStart.AddDays(7);
        var badges = CalculateWeeklyBadgesForGroup(group, weekStart, weekEnd);

        return Ok(new
        {
            groupId = group.Id,
            groupName = group.Name,
            weekStart,
            weekEnd,
            badges
        });
    }

    // GET api/split/users/{userId}/badges
    [HttpGet("users/{userId}/badges")]
    public IActionResult GetUserBadges(int userId)
    {
        var userExists = _context.Users.Any(u => u.Id == userId);
        if (!userExists) return NotFound("Kullanıcı bulunamadı");

        var weekStart = GetCurrentWeekStart();
        var weekEnd = weekStart.AddDays(7);
        var groups = _context.Groups
            .Include(g => g.Members)
                .ThenInclude(gm => gm.User)
            .Where(g => g.Members.Any(gm => gm.UserId == userId))
            .ToList();

        var badges = groups
            .SelectMany(group => CalculateWeeklyBadgesForGroup(group, weekStart, weekEnd)
                .Where(badge => badge.Recipients.Any(recipient => recipient.UserId == userId))
                .Select(badge => new UserWeeklyBadge
                {
                    Key = badge.Key,
                    Title = badge.Title,
                    Description = badge.Description,
                    Icon = badge.Icon,
                    IconSet = badge.IconSet,
                    Color = badge.Color,
                    Amount = badge.Amount,
                    GroupId = group.Id,
                    GroupName = group.Name,
                    WeekStart = weekStart,
                    WeekEnd = weekEnd
                }))
            .ToList();

        return Ok(new
        {
            userId,
            weekStart,
            weekEnd,
            badges
        });
    }

    // ─── EXPENSES ─────────────────────────────────────────────

    // POST api/split/groups/{groupId}/expenses
    [HttpPost("groups/{groupId}/expenses")]
    public IActionResult AddExpense(int groupId, [FromBody] Expense expense)
    {
        var group = _context.Groups.Find(groupId);
        if (group == null) return NotFound("Grup bulunamadı");

        var user = _context.Users.Find(expense.UserId);
        if (user == null) return BadRequest("Kullanıcı bulunamadı");

        // Kullanıcı bu grubun üyesi mi?
        var isMember = _context.GroupMembers
            .Any(gm => gm.GroupId == groupId && gm.UserId == expense.UserId);
        if (!isMember) return BadRequest("Kullanıcı bu grubun üyesi değil");

        expense.GroupId = groupId;
        expense.User    = user;

        _context.Expenses.Add(expense);
        _context.SaveChanges();

        return CreatedAtAction(nameof(AddExpense), new { id = expense.Id }, expense);
    }

    // GET api/split/groups/{groupId}/expenses
    [HttpGet("groups/{groupId}/expenses")]
    public IActionResult GetExpenses(int groupId)
    {
        var group = _context.Groups.Find(groupId);
        if (group == null) return NotFound("Grup bulunamadı");

        var expenses = _context.Expenses
            .Include(e => e.User)
            .Where(e => e.GroupId == groupId)
            .ToList();

        return Ok(expenses);
    }

    // ─── SETTLEMENT ───────────────────────────────────────────

    // GET api/split/groups/{groupId}/calculate
    [HttpGet("groups/{groupId}/calculate")]
    public IActionResult Calculate(int groupId)
    {
        var (users, expenses, error) = GetGroupData(groupId);
        if (error != null) return error;

        var result = _settlementService.Calculate(users!, expenses!);
        return Ok(result);
    }

    // GET api/split/groups/{groupId}/balance/{userId}
    [HttpGet("groups/{groupId}/balance/{userId}")]
    public IActionResult GetUserGroupBalance(int groupId, int userId)
    {
        var group = _context.Groups
            .Include(g => g.Members)
            .FirstOrDefault(g => g.Id == groupId);

        if (group == null) return NotFound("Grup bulunamadı");

        var memberCount = group.Members.Count;
        if (memberCount == 0) return Ok(new { balance = 0m });

        var isMember = group.Members.Any(gm => gm.UserId == userId);
        if (!isMember) return BadRequest("Kullanıcı bu grubun üyesi değil");

        var expenses = _context.Expenses
            .Where(e => e.GroupId == groupId)
            .ToList();

        if (expenses.Count == 0) return Ok(new { balance = 0m });

        var total = expenses.Sum(e => e.Amount);
        var paidByUser = expenses
            .Where(e => e.UserId == userId)
            .Sum(e => e.Amount);
        var perPerson = total / memberCount;
        var expenseIds = expenses.Select(e => e.Id).ToList();
        var paidSettlements = _context.Payments
            .Where(p => p.IsPaid && p.ExpenseId.HasValue && expenseIds.Contains(p.ExpenseId.Value))
            .ToList();

        var paidByUserToSettleDebt = paidSettlements
            .Where(p => p.FromUserId == userId)
            .Sum(p => p.Amount);
        var receivedByUserToSettleDebt = paidSettlements
            .Where(p => p.ToUserId == userId)
            .Sum(p => p.Amount);

        var balance = Math.Round(
            paidByUser - perPerson + paidByUserToSettleDebt - receivedByUserToSettleDebt,
            2
        );

        return Ok(new
        {
            groupId,
            userId,
            paidByUser,
            perPerson,
            paidByUserToSettleDebt,
            receivedByUserToSettleDebt,
            balance
        });
    }

    // GET api/split/groups/{groupId}/transfers
    [HttpGet("groups/{groupId}/transfers")]
    public IActionResult GetTransfers(int groupId)
    {
        var (users, expenses, error) = GetGroupData(groupId);
        if (error != null) return error;

        var expenseIds = expenses!.Select(e => e.Id).ToList();
        var paidPayments = _context.Payments
            .Where(p => p.IsPaid && p.ExpenseId.HasValue && expenseIds.Contains(p.ExpenseId.Value))
            .ToList();

        var transfers = _settlementService.CalculateTransfers(users!, expenses!, paidPayments);
        return Ok(transfers);
    }

    // POST api/split/groups/{groupId}/transfers/mark-paid
    [HttpPost("groups/{groupId}/transfers/mark-paid")]
    public IActionResult MarkTransferPaid(int groupId, [FromBody] MarkTransferPaidRequest request)
    {
        if (request.Amount <= 0) return BadRequest("Ödeme tutarı geçersiz");

        var (users, expenses, error) = GetGroupData(groupId);
        if (error != null) return error;
        var groupUsers = users!;
        var groupExpenses = expenses!;

        var fromIsMember = groupUsers.Any(u => u.Id == request.FromUserId);
        var toIsMember = groupUsers.Any(u => u.Id == request.ToUserId);
        if (!fromIsMember || !toIsMember) return BadRequest("Ödeme tarafları bu grubun üyesi değil");

        var expenseIds = groupExpenses.Select(e => e.Id).ToList();
        var paidPayments = _context.Payments
            .Where(p => p.IsPaid && p.ExpenseId.HasValue && expenseIds.Contains(p.ExpenseId.Value))
            .ToList();

        var currentTransfers = _settlementService.CalculateTransfers(groupUsers, groupExpenses, paidPayments);
        var currentTransfer = currentTransfers.FirstOrDefault(t =>
            t.FromUserId == request.FromUserId &&
            t.ToUserId == request.ToUserId &&
            Math.Abs(t.Amount - request.Amount) < 0.01m);

        if (currentTransfer == null) return BadRequest("Bu ödeme için açık borç bulunamadı");

        var anchorExpense = groupExpenses.OrderBy(e => e.Id).FirstOrDefault();
        if (anchorExpense == null) return BadRequest("Ödeme kaydı için harcama bulunamadı");

        var payment = new Payment
        {
            FromUserId = request.FromUserId,
            ToUserId = request.ToUserId,
            Amount = request.Amount,
            Date = DateTime.UtcNow,
            IsPaid = true,
            PaidAt = DateTime.UtcNow,
            ExpenseId = anchorExpense.Id
        };

        _context.Payments.Add(payment);
        _context.SaveChanges();

        return Ok(new
        {
            payment.Id,
            payment.FromUserId,
            payment.ToUserId,
            payment.Amount,
            payment.PaidAt
        });
    }

    // ─── HELPER ───────────────────────────────────────────────

    private (List<User>? users, List<Expense>? expenses, IActionResult? error)
        GetGroupData(int groupId)
    {
        var group = _context.Groups.Find(groupId);
        if (group == null)
            return (null, null, NotFound("Grup bulunamadı"));

        var users = _context.GroupMembers
            .Where(gm => gm.GroupId == groupId)
            .Select(gm => gm.User)
            .ToList();

        var expenses = _context.Expenses
            .Include(e => e.User)
            .Where(e => e.GroupId == groupId)
            .ToList();

        if (users.Count == 0 || expenses.Count == 0)
            return (null, null, Ok(new { message = "Hesaplama için yeterli veri yok" }));

        return (users!, expenses, null);
    }

    private int? GetGroupAdminUserId(int groupId)
    {
        return _context.GroupMembers
            .Where(gm => gm.GroupId == groupId)
            .OrderBy(gm => gm.JoinedAt)
            .ThenBy(gm => gm.UserId)
            .Select(gm => (int?)gm.UserId)
            .FirstOrDefault();
    }

    private bool IsGroupAdmin(int groupId, int userId)
    {
        return GetGroupAdminUserId(groupId) == userId;
    }

    private static DateTime GetCurrentWeekStart()
    {
        var today = DateTime.UtcNow.Date;
        var dayOffset = ((int)today.DayOfWeek + 6) % 7;
        return today.AddDays(-dayOffset);
    }

    private List<GroupWeeklyBadge> CalculateWeeklyBadgesForGroup(Group group, DateTime weekStart, DateTime weekEnd)
    {
        var members = group.Members
            .Where(member => member.User != null)
            .Select(member => new BadgeRecipient
            {
                UserId = member.UserId,
                Name = member.User!.Name,
                Username = member.User.Username
            })
            .OrderBy(member => member.Name)
            .ToList();

        if (members.Count == 0) return new List<GroupWeeklyBadge>();

        var expenses = _context.Expenses
            .Where(expense => expense.GroupId == group.Id && expense.Date >= weekStart && expense.Date < weekEnd)
            .ToList();

        if (expenses.Count == 0) return new List<GroupWeeklyBadge>();

        var totals = members.ToDictionary(member => member.UserId, _ => 0m);
        foreach (var expense in expenses)
        {
            if (totals.ContainsKey(expense.UserId))
            {
                totals[expense.UserId] += expense.Amount;
            }
        }

        var maxPaid = totals.Values.Max();
        var minPaid = totals.Values.Min();
        var maxSingleExpense = expenses.Max(expense => expense.Amount);

        return new List<GroupWeeklyBadge>
        {
            new()
            {
                Key = "group-wallet",
                Title = "Cüzdan",
                Description = "Bu hafta grup adına en çok hesabı ödedi.",
                Icon = "wallet",
                IconSet = "MaterialCommunityIcons",
                Color = "#00c17c",
                Amount = Math.Round(maxPaid, 2),
                Recipients = members.Where(member => totals[member.UserId] == maxPaid).ToList()
            },
            new()
            {
                Key = "group-fox",
                Title = "Tilki",
                Description = "Bu hafta grup adına en az hesabı ödedi.",
                Icon = "fox",
                IconSet = "MaterialCommunityIcons",
                Color = "#f59e0b",
                Amount = Math.Round(minPaid, 2),
                Recipients = members.Where(member => totals[member.UserId] == minPaid).ToList()
            },
            new()
            {
                Key = "group-locomotive",
                Title = "Lokomotif",
                Description = "Bu hafta grubun en büyük tek hesabını üstlendi.",
                Icon = "train",
                IconSet = "MaterialCommunityIcons",
                Color = "#5cc8ff",
                Amount = Math.Round(maxSingleExpense, 2),
                Recipients = members
                    .Where(member => expenses.Any(expense => expense.UserId == member.UserId && expense.Amount == maxSingleExpense))
                    .ToList()
            }
        };
    }
    // DELETE api/split/groups/{groupId}/expenses/{expenseId}
    [HttpDelete("groups/{groupId}/expenses/{expenseId}")]
    public IActionResult DeleteExpense(int groupId, int expenseId)
    {
        try
        {
            var expense = _context.Expenses
                .FirstOrDefault(e => e.Id == expenseId && e.GroupId == groupId);

            if (expense == null) return NotFound("Harcama bulunamadı");

            var payments = _context.Payments
                .Where(p => p.ExpenseId == expenseId)
                .ToList();

            if (payments.Count > 0)
            {
                _context.Payments.RemoveRange(payments);
            }

            _context.Expenses.Remove(expense);
            _context.SaveChanges();

            return NoContent();
        }
        catch (Exception ex)
        {
            return StatusCode(500, new
            {
                error = "Harcama silinirken hata oluştu",
                details = ex.Message
            });
        }
    }
    // DELETE api/split/groups/{groupId}
    [HttpDelete("groups/{groupId}")]
    public IActionResult DeleteGroup(int groupId)
    {
        try
        {
            var group = _context.Groups
                .Include(g => g.Members)
                .Include(g => g.Expenses)
                .FirstOrDefault(g => g.Id == groupId);

            if (group == null) return NotFound("Grup bulunamadı");

            var expenseIds = group.Expenses.Select(e => e.Id).ToList();
            if (expenseIds.Count > 0)
            {
                var payments = _context.Payments
                    .Where(p => p.ExpenseId.HasValue && expenseIds.Contains(p.ExpenseId.Value))
                    .ToList();
                _context.Payments.RemoveRange(payments);
            }

            _context.Expenses.RemoveRange(group.Expenses);
            _context.GroupMembers.RemoveRange(group.Members);
            _context.Groups.Remove(group);
            _context.SaveChanges();

            return NoContent();
        }
        catch (Exception ex)
        {
            return StatusCode(500, new
            {
                error = "Grup silinirken hata oluştu",
                details = ex.Message
            });
        }
    }
}

// Request DTO'ları
public record AddMemberRequest(int UserId, int? AddedById);
public record CreateGroupRequest(string Name, string? Description, int? CreatedById, DateTime? DeadlineAt);
public record MarkTransferPaidRequest(int FromUserId, int ToUserId, decimal Amount);
public record GroupPhotoUploadRequest(string Base64Image, string MimeType);

public class BadgeRecipient
{
    public int UserId { get; set; }
    public string Name { get; set; } = string.Empty;
    public string Username { get; set; } = string.Empty;
}

public class GroupWeeklyBadge
{
    public string Key { get; set; } = string.Empty;
    public string Title { get; set; } = string.Empty;
    public string Description { get; set; } = string.Empty;
    public string Icon { get; set; } = string.Empty;
    public string IconSet { get; set; } = string.Empty;
    public string Color { get; set; } = string.Empty;
    public decimal Amount { get; set; }
    public List<BadgeRecipient> Recipients { get; set; } = new();
}

public class UserWeeklyBadge
{
    public string Key { get; set; } = string.Empty;
    public string Title { get; set; } = string.Empty;
    public string Description { get; set; } = string.Empty;
    public string Icon { get; set; } = string.Empty;
    public string IconSet { get; set; } = string.Empty;
    public string Color { get; set; } = string.Empty;
    public decimal Amount { get; set; }
    public int GroupId { get; set; }
    public string GroupName { get; set; } = string.Empty;
    public DateTime WeekStart { get; set; }
    public DateTime WeekEnd { get; set; }
}
