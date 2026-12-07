using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Split.Data;
using Split.Models;
using Split.Security;
using Split.Services;

namespace Split.Controllers;

[Route("api/[controller]")]
public class AuthController : ApiControllerBase
{
    private static readonly HashSet<string> AllowedAvatarKeys = new(StringComparer.Ordinal)
    {
        "smiley-mint", "wink-coral", "headphones-blue", "coffee-amber",
        "rocket-violet", "flower-pink", "game-lime", "planet-cyan",
        "ghost-lilac", "mountain-sky", "palette-orange", "lightning-yellow"
    };

    private readonly AppDbContext _context;
    private readonly TokenService _tokenService;

    public AuthController(AppDbContext context, TokenService tokenService)
    {
        _context = context;
        _tokenService = tokenService;
    }

    // POST api/auth/register
    [AllowAnonymous]
    [HttpPost("register")]
    public IActionResult Register([FromBody] RegisterRequest request)
    {
        var name = request.Name?.Trim() ?? string.Empty;
        var username = request.Username?.Trim() ?? string.Empty;
        var email = EmailNormalizer.Normalize(request.Email);

        if (string.IsNullOrWhiteSpace(name) || string.IsNullOrWhiteSpace(username) || string.IsNullOrWhiteSpace(email))
            return BadRequestMessage("Ad, kullanıcı adı ve e-posta zorunlu");

        if (username.Length < 3)
            return BadRequestMessage("Kullanıcı adı en az 3 karakter olmalı");

        if (!EmailNormalizer.IsValid(email))
            return BadRequestMessage("Geçerli bir e-posta adresi girin");

        var passwordError = PasswordPolicy.Validate(request.Password);
        if (passwordError != null)
            return BadRequestMessage(passwordError);

        if (_context.Users.Any(u => u.Email.ToLower() == email))
            return BadRequestMessage("Bu e-posta zaten kayıtlı");

        var lowerUsername = username.ToLower();
        if (_context.Users.Any(u => u.Username.ToLower() == lowerUsername))
            return BadRequestMessage("Bu kullanıcı adı zaten kayıtlı");

        var user = new User
        {
            Name = name,
            Username = username,
            Email = email,
            PasswordHash = BCrypt.Net.BCrypt.HashPassword(request.Password)
        };

        _context.Users.Add(user);
        _context.SaveChanges();

        return Ok(new { token = _tokenService.CreateToken(user), user = UserResponse(user) });
    }

    // POST api/auth/login
    [AllowAnonymous]
    [HttpPost("login")]
    public IActionResult Login([FromBody] LoginRequest request)
    {
        var email = EmailNormalizer.Normalize(request.Email);
        if (string.IsNullOrEmpty(email) || string.IsNullOrEmpty(request.Password))
            return BadRequestMessage("E-posta ve şifre gerekli");

        // Eski kayıtlar büyük harfli e-postayla saklanmış olabilir; karşılaştırma harf duyarsız.
        var user = _context.Users.FirstOrDefault(u => u.Email.ToLower() == email);
        if (user == null || !BCrypt.Net.BCrypt.Verify(request.Password, user.PasswordHash))
            return Unauthorized(new { message = "E-posta veya şifre hatalı" });

        return Ok(new { token = _tokenService.CreateToken(user), user = UserResponse(user) });
    }

    // GET api/auth/me
    [HttpGet("me")]
    public IActionResult Me()
    {
        var user = _context.Users.FirstOrDefault(u => u.Id == CurrentUserId);
        if (user == null)
            return Unauthorized(new { message = "Oturum geçersiz" });

        return Ok(new { user = UserResponse(user) });
    }

    // POST api/auth/change-password
    [HttpPost("change-password")]
    public IActionResult ChangePassword([FromBody] ChangePasswordRequest request)
    {
        if (string.IsNullOrWhiteSpace(request.CurrentPassword) || string.IsNullOrWhiteSpace(request.NewPassword))
            return BadRequestMessage("Mevcut şifre ve yeni şifre gerekli");

        var passwordError = PasswordPolicy.Validate(request.NewPassword);
        if (passwordError != null)
            return BadRequestMessage(passwordError);

        var user = _context.Users.FirstOrDefault(u => u.Id == CurrentUserId);
        if (user == null)
            return NotFoundMessage("Kullanıcı bulunamadı");

        if (!BCrypt.Net.BCrypt.Verify(request.CurrentPassword, user.PasswordHash))
            return BadRequestMessage("Mevcut şifre hatalı");

        user.PasswordHash = BCrypt.Net.BCrypt.HashPassword(request.NewPassword);
        _context.SaveChanges();

        return Ok(new { message = "Şifre güncellendi" });
    }

    // PUT api/auth/user/{userId}/profile
    [HttpPut("user/{userId}/profile")]
    public IActionResult UpdateProfile(int userId, [FromBody] UpdateProfileRequest request)
    {
        if (!IsCurrentUser(userId)) return NotYourAccount();

        var user = _context.Users.FirstOrDefault(u => u.Id == userId);
        if (user == null)
            return NotFoundMessage("Kullanıcı bulunamadı");

        var nextUsername = request.Username?.Trim() ?? string.Empty;
        var nextName = request.Name?.Trim() ?? string.Empty;

        if (string.IsNullOrWhiteSpace(nextUsername) || string.IsNullOrWhiteSpace(nextName))
            return BadRequestMessage("Ad ve kullanıcı adı zorunlu");

        if (nextUsername.Length < 3)
            return BadRequestMessage("Kullanıcı adı en az 3 karakter olmalı");

        var lowerUsername = nextUsername.ToLower();
        var usernameTaken = _context.Users.Any(u => u.Id != userId && u.Username.ToLower() == lowerUsername);
        if (usernameTaken)
            return BadRequestMessage("Bu kullanıcı adı zaten kullanılıyor");

        user.Name = nextName;
        user.Username = nextUsername;
        _context.SaveChanges();

        return Ok(new { user = UserResponse(user) });
    }

    // PUT api/auth/user/{userId}/avatar
    [HttpPut("user/{userId}/avatar")]
    public IActionResult UpdateAvatar(int userId, [FromBody] UpdateAvatarRequest request)
    {
        if (!IsCurrentUser(userId)) return NotYourAccount();

        if (string.IsNullOrWhiteSpace(request.AvatarKey) || !AllowedAvatarKeys.Contains(request.AvatarKey))
            return BadRequestMessage("Geçersiz avatar seçimi");

        var user = _context.Users.FirstOrDefault(u => u.Id == userId);
        if (user == null)
            return NotFoundMessage("Kullanıcı bulunamadı");

        user.AvatarKey = request.AvatarKey;
        _context.SaveChanges();

        return Ok(new { user = UserResponse(user) });
    }

    // PUT api/auth/me/iban — boş değer IBAN'ı kaldırır.
    // IBAN yalnızca, sana borcu olan grup arkadaşlarına ödeme ekranında gösterilir.
    [HttpPut("me/iban")]
    public IActionResult UpdateIban([FromBody] UpdateIbanRequest request)
    {
        var user = _context.Users.FirstOrDefault(u => u.Id == CurrentUserId);
        if (user == null)
            return NotFoundMessage("Kullanıcı bulunamadı");

        var normalized = Iban.Normalize(request.Iban);
        if (normalized.Length == 0)
        {
            user.IBAN = null;
        }
        else
        {
            var error = Iban.Validate(normalized);
            if (error != null) return BadRequestMessage(error);
            user.IBAN = normalized;
        }

        _context.SaveChanges();
        return Ok(new { user = UserResponse(user) });
    }

    private static object UserResponse(User user) => new
    {
        user.Id,
        user.Username,
        user.Name,
        user.Email,
        user.AvatarKey,
        iban = user.IBAN == null ? null : Iban.Format(user.IBAN)
    };
}

public record RegisterRequest(string Username, string Password, string Email, string Name);
public record LoginRequest(string Email, string Password);
public record ChangePasswordRequest(string CurrentPassword, string NewPassword);
public record UpdateProfileRequest(string Username, string Name);
public record UpdateAvatarRequest(string AvatarKey);
public record UpdateIbanRequest(string? Iban);
