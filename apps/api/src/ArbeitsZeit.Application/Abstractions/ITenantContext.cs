namespace ArbeitsZeit.Application.Abstractions;

/// <summary>
/// Request-scoped verified tenant and actor context extracted from the authenticated Keycloak JWT.
/// </summary>
public interface ITenantContext
{
    Guid? PracticeId { get; }
    Guid? ActorEmployeeId { get; }
    string? Subject { get; }
    string ActorDisplayName { get; }
    string? Role { get; }
    bool IsAuthenticated { get; }
}
