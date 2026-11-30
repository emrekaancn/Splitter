using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Authorization;
using Microsoft.EntityFrameworkCore;
using Microsoft.IdentityModel.Tokens;
using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using System.Text;
using Split.Data;
using Split.Models;

namespace Split.Controllers;

[ApiController]
[Route("api/[controller]")]
public class AuthController : ControllerBase
{
    private static readonly HashSet<string> AllowedAvatarKeys = new(StringComparer.Ordinal)
    {
        "smiley-mint", "wink-coral", "headphones-blue", "coffee-amber",
        "rocket-violet", "flower-pink", "game-lime", "planet-cyan",
        "ghost-lilac", "mountain-sky", "palette-orange", "lightning-yellow"
    };

    private readonly AppDbContext _context;
    private readonly IConfiguration _config;

    public AuthController(AppDbContext context, IConfiguration config)
    {
        _context = context;
        _config = config;
    }

    // POST api/auth/register
    [HttpPost("register")]
    public IActionResult Register([FromBody] RegisterRequest request)
    {
        if (_context.Users.Any(u => u.Email == request.Email))
            return BadRequest(new { message = "Bu email zaten kayıtlı" });

        if (_context.Users.Any(u => u.Username == request.Username))
            return BadRequest(new { message = "Bu kullanıcı adı zaten kayıtlı" });

        var user = new User
        {
            Name = request.Name,
            Username = request.Username,
            Email = request.Email,
            PasswordHash = BCrypt.Net.BCrypt.HashPassword(request.Password)
        };

        _context.Users.Add(user);
        _context.SaveChanges();

        return Ok(new { token = GenerateToken(user), user = UserResponse(user) });
    }

    // POST api/auth/login
    [HttpPost("login")]
    public IActionResult Login([FromBody] LoginRequest request)
    {
        var user = _context.Users.FirstOrDefault(u => u.Email == request.Email);
        if (user == null || !BCrypt.Net.BCrypt.Verify(request.Password, user.PasswordHash))
            return Unauthorized("Email veya şifre hatalı");

        return Ok(new { token = GenerateToken(user), user = UserResponse(user) });
    }

    // POST api/auth/change-password
    [Authorize]
    [HttpPost("change-password")]
    public IActionResult ChangePassword([FromBody] ChangePasswordRequest request)
    {
        var userIdClaim = User.FindFirstValue(ClaimTypes.NameIdentifier);
        if (!int.TryParse(userIdClaim, out var userId))
            return Unauthorized(new { message = "Oturum geçersiz" });

        if (string.IsNullOrWhiteSpace(request.CurrentPassword) || string.IsNullOrWhiteSpace(request.NewPassword))
            return BadRequest(new { message = "Mevcut şifre ve yeni şifre gerekli" });

        if (request.NewPassword.Trim().Length < 6)
            return BadRequest(new { message = "Yeni şifre en az 6 karakter olmalı" });

        var user = _context.Users.FirstOrDefault(u => u.Id == userId);
        if (user == null)
            return NotFound(new { message = "Kullanıcı bulunamadı" });

        if (!BCrypt.Net.BCrypt.Verify(request.CurrentPassword, user.PasswordHash))
            return BadRequest(new { message = "Mevcut şifre hatalı" });

        user.PasswordHash = BCrypt.Net.BCrypt.HashPassword(request.NewPassword.Trim());
        _context.SaveChanges();

        return Ok(new { message = "Şifre güncellendi" });
    }

    // PUT api/auth/user/{userId}/profile
    [HttpPut("user/{userId}/profile")]
    public IActionResult UpdateProfile(int userId, [FromBody] UpdateProfileRequest request)
    {
        var user = _context.Users.FirstOrDefault(u => u.Id == userId);
        if (user == null)
            return NotFound(new { message = "Kullanıcı bulunamadı" });

        var nextUsername = request.Username.Trim();
        var nextName = request.Name.Trim();

        if (string.IsNullOrWhiteSpace(nextUsername) || string.IsNullOrWhiteSpace(nextName))
            return BadRequest(new { message = "Ad ve kullanıcı adı zorunlu" });

        if (nextUsername.Length < 3)
            return BadRequest(new { message = "Kullanıcı adı en az 3 karakter olmalı" });

        var usernameTaken = _context.Users.Any(u => u.Id != userId && u.Username == nextUsername);
        if (usernameTaken)
            return BadRequest(new { message = "Bu kullanıcı adı zaten kullanılıyor" });

        user.Name = nextName;
        user.Username = nextUsername;
        _context.SaveChanges();

        return Ok(new { user = UserResponse(user) });
    }

    // PUT api/auth/user/{userId}/avatar
    [Authorize]
    [HttpPut("user/{userId}/avatar")]
    public IActionResult UpdateAvatar(int userId, [FromBody] UpdateAvatarRequest request)
    {
        var userIdClaim = User.FindFirstValue(ClaimTypes.NameIdentifier);
        if (!int.TryParse(userIdClaim, out var authenticatedUserId) || authenticatedUserId != userId)
            return Forbid();

        if (string.IsNullOrWhiteSpace(request.AvatarKey) || !AllowedAvatarKeys.Contains(request.AvatarKey))
            return BadRequest(new { message = "Geçersiz avatar seçimi" });

        var user = _context.Users.FirstOrDefault(u => u.Id == userId);
        if (user == null)
            return NotFound(new { message = "Kullanıcı bulunamadı" });

        user.AvatarKey = request.AvatarKey;
        _context.SaveChanges();

        return Ok(new { user = UserResponse(user) });
    }

    private static object UserResponse(User user) => new
    {
        user.Id,
        user.Username,
        user.Name,
        user.Email,
        user.AvatarKey
    };

    private string GenerateToken(User user)
    {
        var key = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(
            _config["Jwt:Key"] ?? "supersecretkey12345supersecretkey12345"));
        var creds = new SigningCredentials(key, SecurityAlgorithms.HmacSha256);

        var claims = new[]
        {
            new Claim(ClaimTypes.NameIdentifier, user.Id.ToString()),
            new Claim(ClaimTypes.Name, user.Name),
            new Claim(ClaimTypes.Email, user.Email)
        };

        var token = new JwtSecurityToken(
            claims: claims,
            expires: DateTime.UtcNow.AddDays(30),
            signingCredentials: creds
        );

        return new JwtSecurityTokenHandler().WriteToken(token);
    }
}

public record RegisterRequest(string Username, string Password, string Email, string Name);
public record LoginRequest(string Email, string Password);  
public record ChangePasswordRequest(string CurrentPassword, string NewPassword);
public record UpdateProfileRequest(string Username, string Name);
public record UpdateAvatarRequest(string AvatarKey);
