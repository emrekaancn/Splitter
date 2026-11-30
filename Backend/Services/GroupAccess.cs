using Microsoft.EntityFrameworkCore;
using Split.Data;

namespace Split.Services;

/// <summary>
/// Grup üyeliği ve yöneticilik kontrolleri. Yönetici = gruba en erken katılan üye.
/// </summary>
public static class GroupAccess
{
    public static bool IsGroupMember(this AppDbContext db, int groupId, int userId) =>
        db.GroupMembers.Any(gm => gm.GroupId == groupId && gm.UserId == userId);

    public static Task<bool> IsGroupMemberAsync(this AppDbContext db, int groupId, int userId) =>
        db.GroupMembers.AnyAsync(gm => gm.GroupId == groupId && gm.UserId == userId);

    public static int? GetGroupAdminUserId(this AppDbContext db, int groupId) =>
        db.GroupMembers
            .Where(gm => gm.GroupId == groupId)
            .OrderBy(gm => gm.JoinedAt)
            .ThenBy(gm => gm.UserId)
            .Select(gm => (int?)gm.UserId)
            .FirstOrDefault();

    public static bool IsGroupAdmin(this AppDbContext db, int groupId, int userId) =>
        db.GetGroupAdminUserId(groupId) == userId;
}
