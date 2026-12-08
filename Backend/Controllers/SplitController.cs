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
    private readonly GroupLedgerService    _ledgerService;
    private readonly GroupPhotoSafetyService _groupPhotoSafetyService;
    private readonly IWebHostEnvironment _environment;

    public SplitController(
        AppDbContext context,
        GroupLedgerService ledgerService,
        GroupPhotoSafetyService groupPhotoSafetyService,
        IWebHostEnvironment environment)
    {
        _context           = context;
        _ledgerService     = ledgerService;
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

        var currency = Currencies.Normalize(request.Currency);
        if (currency == null)
            return BadRequestMessage("Desteklenmeyen para birimi");

        var group = new Group
        {
            Name = name,
            Currency = currency,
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

    // GET api/split/groups/{groupId}
    [HttpGet("groups/{groupId}")]
    public IActionResult GetGroup(int groupId)
    {
        if (!_context.IsGroupMember(groupId, CurrentUserId))
            return GroupNotFound();

        var group = _context.Groups
            .Include(g => g.Members).ThenInclude(m => m.User)
            .FirstOrDefault(g => g.Id == groupId);
        if (group == null) return GroupNotFound();

        var dto = ToGroupDto(group);
        return Ok(new
        {
            dto.id, dto.name, dto.description, dto.createdAt, dto.deadlineAt, dto.photoUrl,
            dto.currency, dto.isExpired, dto.memberCount, dto.members,
            isAdmin = _context.IsGroupAdmin(groupId, CurrentUserId)
        });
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

        var previousPhotoUrl = group.PhotoUrl;
        group.PhotoUrl = $"/uploads/groups/{fileName}";
        await _context.SaveChangesAsync();

        // Eski fotoğraf dosyasını temizle (yalnızca kendi upload klasörümüzdeyse).
        if (previousPhotoUrl?.StartsWith("/uploads/groups/", StringComparison.Ordinal) == true)
        {
            var previousPath = Path.Combine(uploadDir, Path.GetFileName(previousPhotoUrl));
            if (System.IO.File.Exists(previousPath)) System.IO.File.Delete(previousPath);
        }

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
            .ToList()
            .Select(ToGroupDto)
            // Süresi dolan gruplar listeden kaybolmaz; aktifler önce gelir.
            .OrderBy(g => g.isExpired)
            .ThenByDescending(g => g.createdAt)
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

        // Yalnızca yöneticinin kabul edilmiş arkadaşları eklenebilir.
        var adminId = CurrentUserId;
        var isFriend = _context.Friendships.Any(f =>
            f.Status == FriendshipStatus.Accepted &&
            ((f.RequesterId == adminId && f.AddresseeId == request.UserId) ||
             (f.RequesterId == request.UserId && f.AddresseeId == adminId)));
        if (!isFriend) return BadRequestMessage("Gruba yalnızca arkadaşlarını ekleyebilirsin");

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
                    Currency = badge.Currency,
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
    // Ödeyen varsayılan olarak token'daki kullanıcı; katılımcı verilmezse tüm üyeler arasında eşit bölünür.
    [HttpPost("groups/{groupId}/expenses")]
    public async Task<IActionResult> AddExpense(int groupId, [FromBody] SaveExpenseRequest request)
    {
        if (!await _context.IsGroupMemberAsync(groupId, CurrentUserId))
            return GroupNotFound();

        var expense = new Expense
        {
            GroupId = groupId,
            CreatedByUserId = CurrentUserId,
            CreatedAt = DateTime.UtcNow
        };

        var error = await ApplyExpenseRequestAsync(expense, request, isNew: true);
        if (error != null) return BadRequestMessage(error);

        _context.Expenses.Add(expense);
        await _context.SaveChangesAsync();

        var created = await LoadExpenseDtoAsync(expense.Id);
        return Created($"/api/split/groups/{groupId}/expenses/{expense.Id}", created);
    }

    // PUT api/split/groups/{groupId}/expenses/{expenseId} — harcamayı giren, ödeyen veya grup yöneticisi
    [HttpPut("groups/{groupId}/expenses/{expenseId}")]
    public async Task<IActionResult> UpdateExpense(int groupId, int expenseId, [FromBody] SaveExpenseRequest request)
    {
        if (!await _context.IsGroupMemberAsync(groupId, CurrentUserId))
            return GroupNotFound();

        var expense = await _context.Expenses
            .Include(e => e.Shares)
            .FirstOrDefaultAsync(e => e.Id == expenseId && e.GroupId == groupId);
        if (expense == null) return NotFoundMessage("Harcama bulunamadı");

        if (!CanModifyExpense(expense))
            return Forbidden("Bu harcamayı yalnızca giren kişi, ödeyen kişi veya grup yöneticisi değiştirebilir");

        var error = await ApplyExpenseRequestAsync(expense, request, isNew: false);
        if (error != null) return BadRequestMessage(error);

        expense.UpdatedAt = DateTime.UtcNow;
        await _context.SaveChangesAsync();

        return Ok(await LoadExpenseDtoAsync(expense.Id));
    }

    // GET api/split/groups/{groupId}/expenses
    [HttpGet("groups/{groupId}/expenses")]
    public async Task<IActionResult> GetExpenses(int groupId)
    {
        if (!await _context.IsGroupMemberAsync(groupId, CurrentUserId))
            return GroupNotFound();

        var expenses = await ExpenseQuery()
            .Where(e => e.GroupId == groupId)
            .OrderByDescending(e => e.Date)
            .ThenByDescending(e => e.Id)
            .ToListAsync();

        return Ok(expenses.Select(ToExpenseDto).ToList());
    }

    // GET api/split/groups/{groupId}/expenses/{expenseId}
    [HttpGet("groups/{groupId}/expenses/{expenseId}")]
    public async Task<IActionResult> GetExpense(int groupId, int expenseId)
    {
        if (!await _context.IsGroupMemberAsync(groupId, CurrentUserId))
            return GroupNotFound();

        var expense = await ExpenseQuery().FirstOrDefaultAsync(e => e.Id == expenseId && e.GroupId == groupId);
        if (expense == null) return NotFoundMessage("Harcama bulunamadı");

        return Ok(ToExpenseDto(expense));
    }

    // DELETE api/split/groups/{groupId}/expenses/{expenseId} — harcamayı giren, ödeyen veya grup yöneticisi
    [HttpDelete("groups/{groupId}/expenses/{expenseId}")]
    public async Task<IActionResult> DeleteExpense(int groupId, int expenseId)
    {
        if (!await _context.IsGroupMemberAsync(groupId, CurrentUserId))
            return GroupNotFound();

        var expense = await _context.Expenses
            .FirstOrDefaultAsync(e => e.Id == expenseId && e.GroupId == groupId);
        if (expense == null) return NotFoundMessage("Harcama bulunamadı");

        if (!CanModifyExpense(expense))
            return Forbidden("Bu harcamayı yalnızca giren kişi, ödeyen kişi veya grup yöneticisi silebilir");

        // Paylar cascade ile silinir; ödemeler (settlement) harcamaya bağlı olmadığı için etkilenmez.
        _context.Expenses.Remove(expense);
        await _context.SaveChangesAsync();

        return NoContent();
    }

    // ─── BALANCES ─────────────────────────────────────────────

    // GET api/split/groups/{groupId}/balances — üyelerin bakiyeleri ve borçları kapatan transfer önerileri
    [HttpGet("groups/{groupId}/balances")]
    public async Task<IActionResult> GetBalances(int groupId)
    {
        if (!await _context.IsGroupMemberAsync(groupId, CurrentUserId))
            return GroupNotFound();

        var ledger = await _ledgerService.BuildAsync(groupId, CurrentUserId);
        if (ledger == null) return GroupNotFound();

        return Ok(ledger);
    }

    // GET api/split/groups/{groupId}/balance/{userId}
    [HttpGet("groups/{groupId}/balance/{userId}")]
    public async Task<IActionResult> GetUserGroupBalance(int groupId, int userId)
    {
        if (!await _context.IsGroupMemberAsync(groupId, CurrentUserId))
            return GroupNotFound();

        var ledger = await _ledgerService.BuildAsync(groupId, CurrentUserId);
        if (ledger == null) return GroupNotFound();

        var member = ledger.Members.FirstOrDefault(m => m.UserId == userId);
        if (member == null) return BadRequestMessage("Kullanıcı bu grubun üyesi değil");

        return Ok(new
        {
            groupId,
            userId,
            currency = ledger.Currency,
            paid = member.Paid,
            owed = member.Owed,
            sent = member.Sent,
            received = member.Received,
            balance = member.Balance
        });
    }

    // GET api/split/groups/{groupId}/transfers — yalnızca transfer önerileri
    [HttpGet("groups/{groupId}/transfers")]
    public async Task<IActionResult> GetTransfers(int groupId)
    {
        if (!await _context.IsGroupMemberAsync(groupId, CurrentUserId))
            return GroupNotFound();

        var ledger = await _ledgerService.BuildAsync(groupId, CurrentUserId);
        if (ledger == null) return GroupNotFound();

        return Ok(ledger.Transfers);
    }

    // DELETE api/split/groups/{groupId} — yalnızca grup yöneticisi
    [HttpDelete("groups/{groupId}")]
    public async Task<IActionResult> DeleteGroup(int groupId)
    {
        var group = await _context.Groups.FirstOrDefaultAsync(g => g.Id == groupId);
        if (group == null || !await _context.IsGroupMemberAsync(groupId, CurrentUserId))
            return GroupNotFound();

        if (!_context.IsGroupAdmin(groupId, CurrentUserId))
            return Forbidden("Grubu yalnızca grup yöneticisi silebilir");

        // Üyelikler, harcamalar (ve payları) ile ödemeler veritabanında cascade ile silinir.
        _context.Groups.Remove(group);
        await _context.SaveChangesAsync();

        return NoContent();
    }

    // ─── HELPER ───────────────────────────────────────────────

    private bool CanModifyExpense(Expense expense) =>
        expense.CreatedByUserId == CurrentUserId ||
        expense.PaidByUserId == CurrentUserId ||
        _context.IsGroupAdmin(expense.GroupId, CurrentUserId);

    /// <summary>İsteği doğrular ve harcamaya uygular. Hata varsa Türkçe mesaj döner.</summary>
    private async Task<string?> ApplyExpenseRequestAsync(Expense expense, SaveExpenseRequest request, bool isNew)
    {
        var category = request.Category?.Trim() ?? string.Empty;
        if (string.IsNullOrEmpty(category)) return "Kategori zorunlu";
        if (category.Length > 100) return "Kategori en fazla 100 karakter olabilir";

        var description = string.IsNullOrWhiteSpace(request.Description) ? null : request.Description.Trim();
        if (description is { Length: > 500 }) return "Açıklama en fazla 500 karakter olabilir";

        var deadlineAt = await _context.Groups
            .Where(g => g.Id == expense.GroupId)
            .Select(g => g.DeadlineAt)
            .FirstOrDefaultAsync();
        if (IsExpired(deadlineAt))
            return "Bu grubun süresi doldu; harcama eklenemez veya değiştirilemez. Ödemeler kaydedilmeye devam edebilir.";

        var memberIds = await _context.GroupMembers
            .Where(gm => gm.GroupId == expense.GroupId)
            .Select(gm => gm.UserId)
            .ToListAsync();

        var paidByUserId = request.PaidByUserId ?? (isNew ? CurrentUserId : expense.PaidByUserId);
        if (!memberIds.Contains(paidByUserId)) return "Ödeyen kişi bu grubun üyesi değil";

        var participants = request.Participants is { Count: > 0 }
            ? request.Participants.Select(p => new SplitParticipant(p.UserId, p.Value)).ToList()
            : memberIds.OrderBy(id => id).Select(id => new SplitParticipant(id)).ToList();

        if (participants.Any(p => !memberIds.Contains(p.UserId)))
            return "Katılımcılar bu grubun üyesi olmalı";

        IReadOnlyList<CalculatedShare> shares;
        try
        {
            shares = ExpenseSplitCalculator.Calculate(request.Amount, request.SplitType ?? SplitType.Equal, participants);
        }
        catch (SplitValidationException ex)
        {
            return ex.Message;
        }

        DateTime date;
        if (request.Date is DateTime requestedDate)
        {
            date = requestedDate.Kind == DateTimeKind.Unspecified
                ? DateTime.SpecifyKind(requestedDate, DateTimeKind.Utc)
                : requestedDate.ToUniversalTime();
            if (date > DateTime.UtcNow.AddDays(1)) return "Harcama tarihi gelecekte olamaz";
        }
        else
        {
            date = isNew ? DateTime.UtcNow : expense.Date;
        }

        expense.Amount = request.Amount;
        expense.Category = category;
        expense.Description = description;
        expense.Date = date;
        expense.PaidByUserId = paidByUserId;
        expense.SplitType = request.SplitType ?? SplitType.Equal;

        SyncShares(expense, shares);

        return null;
    }

    /// <summary>
    /// Payları yeni hesaplamaya eşitler: var olan payı günceller, yeni katılımcıyı ekler,
    /// listeden çıkanı siler (silme, zorunlu ilişki olduğu için EF tarafından DELETE'e çevrilir).
    /// </summary>
    private static void SyncShares(Expense expense, IReadOnlyList<CalculatedShare> shares)
    {
        var incoming = shares.ToDictionary(s => s.UserId);

        foreach (var existing in expense.Shares.ToList())
        {
            if (incoming.Remove(existing.UserId, out var updated))
            {
                existing.ShareAmount = updated.ShareAmount;
                existing.Value = updated.Value;
            }
            else
            {
                expense.Shares.Remove(existing);
            }
        }

        foreach (var added in incoming.Values)
        {
            expense.Shares.Add(new ExpenseShare
            {
                UserId = added.UserId,
                ShareAmount = added.ShareAmount,
                Value = added.Value
            });
        }
    }

    private IQueryable<Expense> ExpenseQuery() => _context.Expenses
        .AsNoTracking()
        .Include(e => e.PaidBy)
        .Include(e => e.Group)
        .Include(e => e.Shares).ThenInclude(s => s.User);

    private async Task<object?> LoadExpenseDtoAsync(int expenseId)
    {
        var expense = await ExpenseQuery().FirstOrDefaultAsync(e => e.Id == expenseId);
        return expense == null ? null : ToExpenseDto(expense);
    }

    private object ToExpenseDto(Expense expense) => new
    {
        id = expense.Id,
        groupId = expense.GroupId,
        amount = expense.Amount,
        currency = expense.Group?.Currency ?? Currencies.Default,
        category = expense.Category,
        description = expense.Description,
        date = expense.Date,
        splitType = expense.SplitType,
        paidByUserId = expense.PaidByUserId,
        paidByName = expense.PaidBy?.Name ?? "",
        createdByUserId = expense.CreatedByUserId,
        createdAt = expense.CreatedAt,
        updatedAt = expense.UpdatedAt,
        myShare = expense.Shares.FirstOrDefault(s => s.UserId == CurrentUserId)?.ShareAmount ?? 0m,
        shares = expense.Shares
            .OrderBy(s => s.User?.Name)
            .Select(s => new
            {
                userId = s.UserId,
                name = s.User?.Name ?? "",
                amount = s.ShareAmount,
                value = s.Value
            })
            .ToList()
    };

    private static bool IsExpired(DateTime? deadlineAt) => deadlineAt.HasValue && deadlineAt.Value <= DateTime.UtcNow;

    private static GroupDto ToGroupDto(Group group) => new()
    {
        id = group.Id,
        name = group.Name,
        description = group.Description,
        createdAt = group.CreatedAt,
        deadlineAt = group.DeadlineAt,
        photoUrl = group.PhotoUrl,
        currency = group.Currency,
        isExpired = IsExpired(group.DeadlineAt),
        memberCount = group.Members.Count,
        members = group.Members
            .OrderBy(m => m.JoinedAt)
            .Select(m => new GroupMemberDto
            {
                userId = m.UserId,
                name = m.User?.Name ?? "",
                username = m.User?.Username ?? "",
                avatarKey = m.User?.AvatarKey,
                joinedAt = m.JoinedAt
            })
            .ToList()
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
            if (totals.ContainsKey(expense.PaidByUserId))
            {
                totals[expense.PaidByUserId] += expense.Amount;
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
                Currency = group.Currency,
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
                Currency = group.Currency,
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
                Currency = group.Currency,
                Amount = Math.Round(maxSingleExpense, 2),
                Recipients = members
                    .Where(member => expenses.Any(expense => expense.PaidByUserId == member.UserId && expense.Amount == maxSingleExpense))
                    .ToList()
            }
        };
    }
}

// Request DTO'ları
public record AddMemberRequest(int UserId);
public record CreateGroupRequest(string Name, string? Description, DateTime? DeadlineAt, string? Currency);
public class GroupMemberDto
{
    public int userId { get; init; }
    public string name { get; init; } = "";
    public string username { get; init; } = "";
    public string? avatarKey { get; init; }
    public DateTime joinedAt { get; init; }
}

public class GroupDto
{
    public int id { get; init; }
    public string name { get; init; } = "";
    public string? description { get; init; }
    public DateTime createdAt { get; init; }
    public DateTime? deadlineAt { get; init; }
    public string? photoUrl { get; init; }
    public string currency { get; init; } = Currencies.Default;
    public bool isExpired { get; init; }
    public int memberCount { get; init; }
    public List<GroupMemberDto> members { get; init; } = new();
}

public record ExpenseParticipantRequest(int UserId, decimal? Value);
public record SaveExpenseRequest(
    decimal Amount,
    string Category,
    string? Description,
    DateTime? Date,
    int? PaidByUserId,
    SplitType? SplitType,
    List<ExpenseParticipantRequest>? Participants);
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
    public string Currency { get; set; } = Currencies.Default;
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
    public string Currency { get; set; } = Currencies.Default;
    public int GroupId { get; set; }
    public string GroupName { get; set; } = string.Empty;
    public DateTime WeekStart { get; set; }
    public DateTime WeekEnd { get; set; }
}
