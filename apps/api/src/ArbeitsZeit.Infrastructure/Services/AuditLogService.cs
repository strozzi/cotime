using ArbeitsZeit.Application.Abstractions;
using ArbeitsZeit.Infrastructure.Persistence;
using ArbeitsZeit.Infrastructure.Persistence.Entities;

namespace ArbeitsZeit.Infrastructure.Services;

public sealed class AuditLogService(
    ArbeitsZeitDbContext dbContext,
    ITenantContext tenantContext) : IAuditLogService
{
    public async Task<Guid> WriteAsync(AuditLogWriteRequest request, CancellationToken cancellationToken = default)
    {
        if (request.RequireReason && string.IsNullOrWhiteSpace(request.Reason))
        {
            throw new AuditReasonRequiredException();
        }

        if (tenantContext.PracticeId is null || tenantContext.PracticeId == Guid.Empty)
        {
            throw new InvalidOperationException("Cannot write audit_logs entry without an active tenant PracticeId.");
        }

        var entry = new AuditLog
        {
            Id = Guid.NewGuid(),
            PracticeId = tenantContext.PracticeId.Value,
            ActorEmployeeId = tenantContext.ActorEmployeeId,
            ActorDisplayName = string.IsNullOrWhiteSpace(tenantContext.ActorDisplayName)
                ? "System"
                : tenantContext.ActorDisplayName.Trim(),
            EntityType = request.EntityType.Trim(),
            EntityId = request.EntityId,
            Action = request.Action.Trim(),
            Reason = string.IsNullOrWhiteSpace(request.Reason) ? null : request.Reason.Trim(),
            BeforeJson = AuditJson.SerializeOrNull(request.Before),
            AfterJson = AuditJson.SerializeOrEmptyObject(request.After)
        };

        dbContext.AuditLogs.Add(entry);
        await dbContext.SaveChangesAsync(cancellationToken);
        return entry.Id;
    }
}
