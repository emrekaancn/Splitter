using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace Split.Controllers;

/// <summary>
/// Kimliği doğrulanmış uç noktalar için taban sınıf. Kullanıcı kimliği her zaman token'dan okunur.
/// </summary>
[ApiController]
[Authorize]
public abstract class ApiControllerBase : ControllerBase
{
    protected int CurrentUserId =>
        int.TryParse(User.FindFirstValue(ClaimTypes.NameIdentifier), out var id)
            ? id
            : throw new UnauthorizedAccessException();

    protected bool IsCurrentUser(int userId) => userId == CurrentUserId;

    protected ObjectResult Forbidden(string message = "Bu işlem için yetkiniz yok") =>
        StatusCode(StatusCodes.Status403Forbidden, new { message });

    protected ObjectResult NotYourAccount() => Forbidden("Başka bir kullanıcı adına işlem yapamazsınız");

    protected NotFoundObjectResult NotFoundMessage(string message) => NotFound(new { message });

    protected BadRequestObjectResult BadRequestMessage(string message) => BadRequest(new { message });

    protected NotFoundObjectResult GroupNotFound() => NotFoundMessage("Grup bulunamadı");
}
