using System.Security.Claims;
using ArbeitsZeit.Application.Abstractions;

namespace ArbeitsZeit.Api.Auth;

/// <summary>
/// Extracts verified tenant, actor, and role claims from the authenticated Keycloak JWT.
/// Never reads tenant identifiers from untrusted headers or query parameters.
/// </summary>
public sealed class HttpContextTenantContext(IHttpContextAccessor httpContextAccessor) : ITenantContext
{
    private ClaimsPrincipal? User => httpContextAccessor.HttpContext?.User;

    public bool IsAuthenticated => User?.Identity?.IsAuthenticated == true;

    public Guid? PracticeId
    {
        get
        {
            var raw = User?.FindFirstValue("practice_id");
            return Guid.TryParse(raw, out var id) && id != Guid.Empty ? id : null;
        }
    }

    public Guid? ActorEmployeeId
    {
        get
        {
            var raw = User?.FindFirstValue("employee_id");
            return Guid.TryParse(raw, out var id) && id != Guid.Empty ? id : null;
        }
    }

    public string? Subject => User?.FindFirstValue(ClaimTypes.NameIdentifier) ?? User?.FindFirstValue("sub");

    public string ActorDisplayName =>
        User?.FindFirstValue("name")
        ?? User?.FindFirstValue("preferred_username")
        ?? User?.FindFirstValue(ClaimTypes.Email)
        ?? "System";

    public string? Role => User?.FindFirstValue("role") ?? User?.FindFirstValue(ClaimTypes.Role);
}
