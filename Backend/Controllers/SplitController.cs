using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Split.Data;
using Split.Models;
using Split.Services;

namespace Split.Controllers;

[Route("api/[controller]")]
public class SplitController : ApiControllerBase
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

    // ─── GROUPS ───────────────────────────────────────────────

    // POST api/split/groups — oluşturan kişi token'daki kullanıcıdır ve ilk üye (yönetici) olur.
    [HttpPost("groups")]
    public IActionResult CreateGroup([FromBody] CreateGroupRequest request)
    {
        if (string.IsNullOrWhiteSpace(request.Name))
            return BadRequestMessage("Grup adı zorunludur");

        var name = request.Name.Trim();
        if (name.Length > 100)
            return BadRequestMessage("Grup adı en fazla 100 karakter olabilir");

        var group = new Group
        {
            Name = name,
            Description = request.Description,
            CreatedAt = DateTime.UtcNow,
            DeadlineAt = request.DeadlineAt
        };

        _context.Groups.Add(group);
        _context.GroupMembers.Add(new GroupMember
        {
            Group = group,
            UserId = CurrentUserId
        });
        _context.SaveChanges();

        var created = _context.Groups
            .Include(g => g.Members).ThenInclude(m => m.User)
            .First(g => g.Id == group.Id);

        return Created($"/api/split/groups/{group.Id}", ToGroupDto(created));
    }

    // POST api/split/groups/{groupId}/photo
    [HttpPost("groups/{groupId}/photo")]
    public async Task<IActionResult> UploadGroupPhoto(int groupId, [FromBody] GroupPhotoUploadRequest request)
    {
        var group = await _context.Groups.FindAsync(groupId);
        if (group == null || !await _context.IsGroupMemberAsync(groupId, CurrentUserId))
            return GroupNotFound();

        var safetyResult = _groupPhotoSafetyService.Validate(request.Base64Image, request.MimeType);
        if (!safetyResult.IsApproved || safetyResult.Bytes == null)
            return BadRequestMessage(safetyResult.Reason ?? "Fotoğraf güvenlik filtresinden geçemedi");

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
        if (!IsCurrentUser(userId)) return NotYourAccount();

        var groups = _context.Groups
            .Include(g => g.Members)
                .ThenInclude(m => m.User)
            .Where(g => g.Members.Any(m => m.UserId == userId))
            .Where(g => g.DeadlineAt == null || g.DeadlineAt > DateTime.UtcNow)
            .ToList()
            .Select(ToGroupDto)
            .ToList();

        return Ok(groups);
    }

    // POST api/split/groups/{groupId}/members — yalnızca grup yöneticisi
    [HttpPost("groups/{groupId}/members")]
    public IActionResult AddMember(int groupId, [FromBody] AddMemberRequest request)
    {
        var group = _context.Groups.Find(groupId);
        if (group == null || !_context.IsGroupMember(groupId, CurrentUserId))
            return GroupNotFound();

        if (!_context.IsGroupAdmin(groupId, CurrentUserId))
            return Forbidden("Bu gruba yalnızca grup yöneticisi üye ekleyebilir");

        var user = _context.Users.Find(request.UserId);
        if (user == null) return NotFoundMessage("Kullanıcı bulunamadı");

        var exists = _context.IsGroupMember(groupId, request.UserId);
        if (exists) return BadRequestMessage("Kullanıcı zaten bu grubun üyesi");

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
        if (!_context.IsGroupMember(groupId, CurrentUserId))
            return GroupNotFound();

        var adminUserId = _context.GetGroupAdminUserId(groupId);
        var members = _context.GroupMembers
            .Where(gm => gm.GroupId == groupId)
            .Include(gm => gm.User)
            .OrderBy(gm => gm.JoinedAt)
            .Select(gm => new
            {
                id = gm.UserId,
                name = gm.User != null ? gm.User.Name : "",
                username = gm.User != null ? gm.User.Username : "",
                avatarKey = gm.User != null ? gm.User.AvatarKey : null,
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
        if (!_context.IsGroupMember(groupId, CurrentUserId))
            return GroupNotFound();

        var group = _context.Groups
            .Include(g => g.Members)
                .ThenInclude(gm => gm.User)
            .FirstOrDefault(g => g.Id == groupId);

        if (group == null) return GroupNotFound();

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
        if (!IsCurrentUser(userId)) return NotYourAccount();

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

    // POST api/split/groups/{groupId}/expenses — ödeyen token'daki kullanıcıdır.
    [HttpPost("groups/{groupId}/expenses")]
    public IActionResult AddExpense(int groupId, [FromBody] AddExpenseRequest request)
    {
        if (!_context.IsGroupMember(groupId, CurrentUserId))
            return GroupNotFound();

        if (request.Amount <= 0)
            return BadRequestMessage("Tutar sıfırdan büyük olmalı");

        if (string.IsNullOrWhiteSpace(request.Category))
            return BadRequestMessage("Kategori zorunlu");

        var expense = new Expense
        {
            Amount = request.Amount,
            Category = request.Category.Trim(),
            Description = string.IsNullOrWhiteSpace(request.Description) ? null : request.Description.Trim(),
            Date = DateTime.UtcNow,
            UserId = CurrentUserId,
            GroupId = groupId
        };

        _context.Expenses.Add(expense);
        _context.SaveChanges();

        expense.User = _context.Users.Find(CurrentUserId);
        return Created($"/api/split/groups/{groupId}/expenses/{expense.Id}", ToExpenseDto(expense));
    }

    // GET api/split/groups/{groupId}/expenses
    [HttpGet("groups/{groupId}/expenses")]
    public IActionResult GetExpenses(int groupId)
    {
        if (!_context.IsGroupMember(groupId, CurrentUserId))
            return GroupNotFound();

        var expenses = _context.Expenses
            .Include(e => e.User)
            .Where(e => e.GroupId == groupId)
            .ToList()
            .Select(ToExpenseDto)
            .ToList();

        return Ok(expenses);
    }

    // DELETE api/split/groups/{groupId}/expenses/{expenseId} — harcamayı ödeyen veya grup yöneticisi
    [HttpDelete("groups/{groupId}/expenses/{expenseId}")]
    public IActionResult DeleteExpense(int groupId, int expenseId)
    {
        if (!_context.IsGroupMember(groupId, CurrentUserId))
            return GroupNotFound();

        var expense = _context.Expenses
            .FirstOrDefault(e => e.Id == expenseId && e.GroupId == groupId);

        if (expense == null) return NotFoundMessage("Harcama bulunamadı");

        if (expense.UserId != CurrentUserId && !_context.IsGroupAdmin(groupId, CurrentUserId))
            return Forbidden("Bu harcamayı yalnızca ödeyen kişi veya grup yöneticisi silebilir");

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

        if (group == null || !group.Members.Any(gm => gm.UserId == CurrentUserId))
            return GroupNotFound();

        var memberCount = group.Members.Count;

        var isMember = group.Members.Any(gm => gm.UserId == userId);
        if (!isMember) return BadRequestMessage("Kullanıcı bu grubun üyesi değil");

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

    // POST api/split/groups/{groupId}/transfers/mark-paid — yalnızca transferin tarafları
    [HttpPost("groups/{groupId}/transfers/mark-paid")]
    public IActionResult MarkTransferPaid(int groupId, [FromBody] MarkTransferPaidRequest request)
    {
        if (request.Amount <= 0) return BadRequestMessage("Ödeme tutarı geçersiz");

        var (users, expenses, error) = GetGroupData(groupId);
        if (error != null) return error;
        var groupUsers = users!;
        var groupExpenses = expenses!;

        if (!IsCurrentUser(request.FromUserId) && !IsCurrentUser(request.ToUserId))
            return Forbidden("Yalnızca ödemenin tarafları bu ödemeyi kapatabilir");

        var fromIsMember = groupUsers.Any(u => u.Id == request.FromUserId);
        var toIsMember = groupUsers.Any(u => u.Id == request.ToUserId);
        if (!fromIsMember || !toIsMember) return BadRequestMessage("Ödeme tarafları bu grubun üyesi değil");

        var expenseIds = groupExpenses.Select(e => e.Id).ToList();
        var paidPayments = _context.Payments
            .Where(p => p.IsPaid && p.ExpenseId.HasValue && expenseIds.Contains(p.ExpenseId.Value))
            .ToList();

        var currentTransfers = _settlementService.CalculateTransfers(groupUsers, groupExpenses, paidPayments);
        var currentTransfer = currentTransfers.FirstOrDefault(t =>
            t.FromUserId == request.FromUserId &&
            t.ToUserId == request.ToUserId &&
            Math.Abs(t.Amount - request.Amount) < 0.01m);

        if (currentTransfer == null) return BadRequestMessage("Bu ödeme için açık borç bulunamadı");

        var anchorExpense = groupExpenses.OrderBy(e => e.Id).FirstOrDefault();
        if (anchorExpense == null) return BadRequestMessage("Ödeme kaydı için harcama bulunamadı");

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

    // DELETE api/split/groups/{groupId} — yalnızca grup yöneticisi
    [HttpDelete("groups/{groupId}")]
    public IActionResult DeleteGroup(int groupId)
    {
        var group = _context.Groups
            .Include(g => g.Members)
            .Include(g => g.Expenses)
            .FirstOrDefault(g => g.Id == groupId);

        if (group == null || !group.Members.Any(m => m.UserId == CurrentUserId))
            return GroupNotFound();

        if (!_context.IsGroupAdmin(groupId, CurrentUserId))
            return Forbidden("Grubu yalnızca grup yöneticisi silebilir");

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

    // ─── HELPER ───────────────────────────────────────────────

    private (List<User>? users, List<Expense>? expenses, IActionResult? error)
        GetGroupData(int groupId)
    {
        if (!_context.IsGroupMember(groupId, CurrentUserId))
            return (null, null, GroupNotFound());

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

    private static object ToGroupDto(Group group) => new
    {
        id = group.Id,
        name = group.Name,
        description = group.Description,
        createdAt = group.CreatedAt,
        deadlineAt = group.DeadlineAt,
        photoUrl = group.PhotoUrl,
        memberCount = group.Members.Count,
        members = group.Members
            .OrderBy(m => m.JoinedAt)
            .Select(m => new
            {
                userId = m.UserId,
                name = m.User?.Name ?? "",
                username = m.User?.Username ?? "",
                avatarKey = m.User?.AvatarKey,
                joinedAt = m.JoinedAt
            })
            .ToList()
    };

    private static object ToExpenseDto(Expense expense) => new
    {
        id = expense.Id,
        amount = expense.Amount,
        category = expense.Category,
        description = expense.Description,
        date = expense.Date,
        userId = expense.UserId,
        groupId = expense.GroupId,
        userName = expense.User?.Name ?? ""
    };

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
}

// Request DTO'ları
public record AddMemberRequest(int UserId);
public record CreateGroupRequest(string Name, string? Description, DateTime? DeadlineAt);
public record AddExpenseRequest(decimal Amount, string Category, string? Description);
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
