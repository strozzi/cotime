using System.Text.Json;

namespace ArbeitsZeit.Application.Abstractions;

public sealed record AuditLogWriteRequest(
    string EntityType,
    Guid EntityId,
    string Action,
    string? Reason,
    object? Before = null,
    object? After = null,
    bool RequireReason = true
);

public interface IAuditLogService
{
    Task<Guid> WriteAsync(AuditLogWriteRequest request, CancellationToken cancellationToken = default);
}

public sealed class AuditReasonRequiredException : ArgumentException
{
    public AuditReasonRequiredException(string message = "Eine Begründung ist für diese manuelle Änderung oder Freigabe erforderlich.")
        : base(message)
    {
    }
}

public static class AuditJson
{
    private static readonly JsonSerializerOptions Options = new(JsonSerializerDefaults.Web);

    public static string SerializeOrEmptyObject(object? value) =>
        value is null ? "{}" : JsonSerializer.Serialize(value, Options);

    public static string? SerializeOrNull(object? value) =>
        value is null ? null : JsonSerializer.Serialize(value, Options);
}
