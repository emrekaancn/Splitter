using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Split.Data;
using Split.Models;
using Split.Services;

namespace Split.Controllers;

/// <summary>
/// Grup içi geri ödemeler. Akış: borçlu "ödedim" der (Pending) → alacaklı onaylar (Confirmed) veya reddeder (Rejected).
/// Alacaklı ödemeyi kendisi kaydederse doğrudan onaylı olur. Kısmi ödeme serbesttir.
/// </summary>
[Route("api/Split/groups/{groupId}/settlements")]
public class SettlementsController : ApiControllerBase
{
    private readonly AppDbContext _context;

    public SettlementsController(AppDbContext context)
    {
        _context = context;
    }

    // GET api/Split/groups/{groupId}/settlements?status=pending
    [HttpGet]
    public async Task<IActionResult> List(int groupId, [FromQuery] SettlementStatus? status)
    {
        if (!await _context.IsGroupMemberAsync(groupId, CurrentUserId))
            return GroupNotFound();

        var query = SettlementQuery().Where(s => s.GroupId == groupId);
        if (status.HasValue) query = query.Where(s => s.Status == status.Value);

        var settlements = await query
            .OrderByDescending(s => s.CreatedAt)
            .ToListAsync();

        return Ok(settlements.Select(ToDto).ToList());
    }

    // POST api/Split/groups/{groupId}/settlements
    [HttpPost]
    public async Task<IActionResult> Create(int groupId, [FromBody] CreateSettlementRequest request)
    {
        if (!await _context.IsGroupMemberAsync(groupId, CurrentUserId))
            return GroupNotFound();

        var currentUserId = CurrentUserId;
        if (request.FromUserId != currentUserId && request.ToUserId != currentUserId)
            return Forbidden("Yalnızca ödemenin tarafları ödeme kaydedebilir");

        if (request.FromUserId == request.ToUserId)
            return BadRequestMessage("Kendine ödeme kaydedemezsin");

        var otherUserId = request.FromUserId == currentUserId ? request.ToUserId : request.FromUserId;
        if (!await _context.IsGroupMemberAsync(groupId, otherUserId))
            return BadRequestMessage("Ödemenin diğer tarafı bu grubun üyesi değil");

        if (request.Amount <= 0)
            return BadRequestMessage("Ödeme tutarı sıfırdan büyük olmalı");
        if (request.Amount > Money.MaxAmount)
            return BadRequestMessage("Ödeme tutarı çok büyük");
        if (!Money.HasAtMostTwoDecimals(request.Amount))
            return BadRequestMessage("Ödeme tutarı en fazla 2 ondalık basamak içerebilir");

        var note = string.IsNullOrWhiteSpace(request.Note) ? null : request.Note.Trim();
        if (note is { Length: > 200 })
            return BadRequestMessage("Not en fazla 200 karakter olabilir");

        // Alacaklı kaydediyorsa parayı aldığını zaten beyan ediyor → doğrudan onaylı.
        var recordedByCreditor = request.ToUserId == currentUserId;
        var now = DateTime.UtcNow;

        var settlement = new Settlement
        {
            GroupId = groupId,
            FromUserId = request.FromUserId,
            ToUserId = request.ToUserId,
            Amount = request.Amount,
            Note = note,
            CreatedByUserId = currentUserId,
            CreatedAt = now,
            Status = recordedByCreditor ? SettlementStatus.Confirmed : SettlementStatus.Pending,
            ConfirmedAt = recordedByCreditor ? now : null
        };

        _context.Settlements.Add(settlement);
        await _context.SaveChangesAsync();

        var created = await SettlementQuery().FirstAsync(s => s.Id == settlement.Id);
        return Created($"/api/Split/groups/{groupId}/settlements/{settlement.Id}", ToDto(created));
    }

    // POST api/Split/groups/{groupId}/settlements/{id}/confirm — yalnızca alacaklı
    [HttpPost("{id}/confirm")]
    public Task<IActionResult> Confirm(int groupId, int id) =>
        Respond(groupId, id, SettlementStatus.Confirmed);

    // POST api/Split/groups/{groupId}/settlements/{id}/reject — yalnızca alacaklı
    [HttpPost("{id}/reject")]
    public Task<IActionResult> Reject(int groupId, int id) =>
        Respond(groupId, id, SettlementStatus.Rejected);

    // DELETE api/Split/groups/{groupId}/settlements/{id} — bekleyen kaydı yalnızca borçlu iptal edebilir
    [HttpDelete("{id}")]
    public async Task<IActionResult> Cancel(int groupId, int id)
    {
        if (!await _context.IsGroupMemberAsync(groupId, CurrentUserId))
            return GroupNotFound();

        var settlement = await _context.Settlements.FirstOrDefaultAsync(s => s.Id == id && s.GroupId == groupId);
        if (settlement == null) return NotFoundMessage("Ödeme kaydı bulunamadı");

        if (settlement.FromUserId != CurrentUserId)
            return Forbidden("Bu ödeme kaydını yalnızca ödeyen kişi iptal edebilir");

        if (settlement.Status != SettlementStatus.Pending)
            return BadRequestMessage("Yalnızca onay bekleyen ödemeler iptal edilebilir");

        _context.Settlements.Remove(settlement);
        await _context.SaveChangesAsync();

        return NoContent();
    }

    private async Task<IActionResult> Respond(int groupId, int id, SettlementStatus nextStatus)
    {
        if (!await _context.IsGroupMemberAsync(groupId, CurrentUserId))
            return GroupNotFound();

        var settlement = await _context.Settlements.FirstOrDefaultAsync(s => s.Id == id && s.GroupId == groupId);
        if (settlement == null) return NotFoundMessage("Ödeme kaydı bulunamadı");

        if (settlement.ToUserId != CurrentUserId)
            return Forbidden("Bu ödemeyi yalnızca alacaklı onaylayabilir veya reddedebilir");

        if (settlement.Status != SettlementStatus.Pending)
            return BadRequestMessage("Bu ödeme zaten yanıtlanmış");

        settlement.Status = nextStatus;
        if (nextStatus == SettlementStatus.Confirmed) settlement.ConfirmedAt = DateTime.UtcNow;
        else settlement.RejectedAt = DateTime.UtcNow;

        await _context.SaveChangesAsync();

        var updated = await SettlementQuery().FirstAsync(s => s.Id == id);
        return Ok(ToDto(updated));
    }

    private IQueryable<Settlement> SettlementQuery() => _context.Settlements
        .AsNoTracking()
        .Include(s => s.FromUser)
        .Include(s => s.ToUser)
        .Include(s => s.Group);

    private object ToDto(Settlement s)
    {
        var isPending = s.Status == SettlementStatus.Pending;
        return new
        {
            id = s.Id,
            groupId = s.GroupId,
            fromUserId = s.FromUserId,
            fromName = s.FromUser?.Name ?? "",
            toUserId = s.ToUserId,
            toName = s.ToUser?.Name ?? "",
            amount = s.Amount,
            currency = s.Group?.Currency ?? Currencies.Default,
            status = s.Status,
            note = s.Note,
            createdByUserId = s.CreatedByUserId,
            createdAt = s.CreatedAt,
            confirmedAt = s.ConfirmedAt,
            rejectedAt = s.RejectedAt,
            canRespond = isPending && s.ToUserId == CurrentUserId,
            canCancel = isPending && s.FromUserId == CurrentUserId
        };
    }
}

public record CreateSettlementRequest(int FromUserId, int ToUserId, decimal Amount, string? Note);
