using Microsoft.AspNetCore.Mvc;
using Split.Controllers;
using Split.Models;

namespace Split.Tests.Integration;

public class AddMemberTests : IDisposable
{
    private const int Admin = 1;
    private const int Member = 2;
    private readonly TestDb _db = new();
    private readonly int _groupId;

    public AddMemberTests()
    {
        _db.SeedUsers(6);
        _groupId = _db.SeedGroup(Admin, Member);
    }

    private IActionResult Add(int actingUserId, int userIdToAdd)
    {
        using var context = _db.NewContext();
        return TestDb.SplitControllerFor(context, actingUserId).AddMember(_groupId, new AddMemberRequest(userIdToAdd));
    }

    private bool IsMember(int userId)
    {
        using var context = _db.NewContext();
        return context.GroupMembers.Any(gm => gm.GroupId == _groupId && gm.UserId == userId);
    }

    [Fact]
    public void AdminCanAddAcceptedFriend()
    {
        _db.SeedFriendship(Admin, 3, FriendshipStatus.Accepted);

        var result = Add(Admin, 3);

        Assert.IsType<OkObjectResult>(result);
        Assert.True(IsMember(3));
    }

    [Fact]
    public void FriendshipDirectionDoesNotMatter()
    {
        // İsteği arkadaş göndermiş, yönetici kabul etmiş.
        _db.SeedFriendship(4, Admin, FriendshipStatus.Accepted);

        Assert.IsType<OkObjectResult>(Add(Admin, 4));
        Assert.True(IsMember(4));
    }

    [Theory]
    [InlineData(null)]                         // hiç ilişki yok
    [InlineData(FriendshipStatus.Pending)]
    [InlineData(FriendshipStatus.Rejected)]
    [InlineData(FriendshipStatus.Blocked)]
    public void NonFriendIsRejected(FriendshipStatus? status)
    {
        if (status.HasValue) _db.SeedFriendship(Admin, 5, status.Value);

        var result = Add(Admin, 5);

        Assert.IsType<BadRequestObjectResult>(result);
        Assert.Equal("Gruba yalnızca arkadaşlarını ekleyebilirsin", TestDb.MessageOf(result));
        Assert.False(IsMember(5));
    }

    [Fact]
    public void FriendOfAnotherMemberIsNotEnough()
    {
        // 6 yalnızca sıradan üyenin arkadaşı; yöneticinin değil.
        _db.SeedFriendship(Member, 6, FriendshipStatus.Accepted);

        var result = Add(Admin, 6);

        Assert.Equal("Gruba yalnızca arkadaşlarını ekleyebilirsin", TestDb.MessageOf(result));
        Assert.False(IsMember(6));
    }

    [Fact]
    public void NonAdminCannotAddEvenFriends()
    {
        _db.SeedFriendship(Member, 3, FriendshipStatus.Accepted);

        var result = Add(Member, 3);

        Assert.Equal(403, (result as ObjectResult)?.StatusCode);
        Assert.False(IsMember(3));
    }

    public void Dispose() => _db.Dispose();
}
