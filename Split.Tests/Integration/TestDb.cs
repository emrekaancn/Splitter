using System.Security.Claims;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Data.Sqlite;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.FileProviders;
using Split.Controllers;
using Split.Data;
using Split.Models;
using Split.Services;

namespace Split.Tests.Integration;

/// <summary>
/// SQLite in-memory veritabanı: bağlantı açık kaldığı sürece yaşar; her test kendi örneğini kullanır.
/// Şema EnsureCreated ile modelden kurulur (PostgreSQL migration'ları kullanılmaz).
/// </summary>
public sealed class TestDb : IDisposable
{
    private readonly SqliteConnection _connection;

    public TestDb()
    {
        _connection = new SqliteConnection("DataSource=:memory:");
        _connection.Open();
        using var context = NewContext();
        context.Database.EnsureCreated();
    }

    public AppDbContext NewContext() =>
        new(new DbContextOptionsBuilder<AppDbContext>().UseSqlite(_connection).Options);

    /// <summary>Kullanıcılar 1..count, isimleri "Kullanıcı N".</summary>
    public void SeedUsers(int count)
    {
        using var context = NewContext();
        for (var i = 1; i <= count; i++)
        {
            context.Users.Add(new User
            {
                Id = i,
                Name = $"Kullanıcı {i}",
                Username = $"kullanici{i}",
                Email = $"k{i}@test.com",
                PasswordHash = "x"
            });
        }
        context.SaveChanges();
    }

    /// <summary>Grubu oluşturur; ilk üye en erken katılan = yönetici.</summary>
    public int SeedGroup(params int[] memberIds)
    {
        using var context = NewContext();
        var group = new Group { Name = "Test grubu", Currency = "TRY" };
        context.Groups.Add(group);
        context.SaveChanges();

        var joinedAt = new DateTime(2026, 1, 1, 0, 0, 0, DateTimeKind.Utc);
        foreach (var (userId, index) in memberIds.Select((id, i) => (id, i)))
        {
            context.GroupMembers.Add(new GroupMember
            {
                GroupId = group.Id,
                UserId = userId,
                JoinedAt = joinedAt.AddMinutes(index)
            });
        }
        context.SaveChanges();
        return group.Id;
    }

    public void SeedFriendship(int requesterId, int addresseeId, FriendshipStatus status)
    {
        using var context = NewContext();
        context.Friendships.Add(new Friendship { RequesterId = requesterId, AddresseeId = addresseeId, Status = status });
        context.SaveChanges();
    }

    public static SplitController SplitControllerFor(AppDbContext context, int userId)
    {
        var controller = new SplitController(context, new GroupLedgerService(context), new GroupPhotoSafetyService(), new FakeEnvironment());
        controller.ControllerContext = new ControllerContext
        {
            HttpContext = new DefaultHttpContext
            {
                User = new ClaimsPrincipal(new ClaimsIdentity(
                    new[] { new Claim(ClaimTypes.NameIdentifier, userId.ToString()) }, "test"))
            }
        };
        return controller;
    }

    /// <summary>Anonim { message = ... } yanıtından mesajı okur.</summary>
    public static string? MessageOf(IActionResult result) =>
        (result as ObjectResult)?.Value?.GetType().GetProperty("message")?.GetValue(((ObjectResult)result).Value) as string;

    public void Dispose() => _connection.Dispose();

    private sealed class FakeEnvironment : IWebHostEnvironment
    {
        public string WebRootPath { get; set; } = Path.GetTempPath();
        public IFileProvider WebRootFileProvider { get; set; } = new NullFileProvider();
        public string ApplicationName { get; set; } = "Split.Tests";
        public IFileProvider ContentRootFileProvider { get; set; } = new NullFileProvider();
        public string ContentRootPath { get; set; } = Path.GetTempPath();
        public string EnvironmentName { get; set; } = "Test";
    }
}
