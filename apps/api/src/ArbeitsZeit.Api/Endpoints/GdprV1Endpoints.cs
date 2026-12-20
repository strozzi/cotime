using System.Text;
using ArbeitsZeit.Application.Abstractions;
using ArbeitsZeit.Application.Auth;
using ArbeitsZeit.Infrastructure.Persistence;
using ArbeitsZeit.Infrastructure.Persistence.Entities;
using Microsoft.EntityFrameworkCore;

namespace ArbeitsZeit.Api.Endpoints;

public sealed record GdprEraseRequest(string Reason);

public static class GdprV1Endpoints
{
    public static RouteGroupBuilder MapGdprV1Endpoints(this RouteGroupBuilder v1)
    {
        // GET /api/v1/gdpr/avv — Art. 28 DSGVO AVV & TOMs PDF download
        v1.MapGet("/gdpr/avv", async (
            ArbeitsZeitDbContext db,
            ITenantContext tenant,
            CancellationToken ct) =>
        {
            var practice = await db.Practices.AsNoTracking().FirstOrDefaultAsync(ct);
            if (practice is null)
                return Results.NotFound();

            var nowUtc = DateTimeOffset.UtcNow;
            db.GdprRequests.Add(new GdprRequest
            {
                Id = Guid.NewGuid(),
                PracticeId = tenant.PracticeId!.Value,
                RequestedById = tenant.ActorEmployeeId,
                RequestType = "avv_download",
                Status = "completed",
                Reason = "Art. 28 DSGVO AVV & TOMs Download",
                RequestedAtUtc = nowUtc,
                CompletedAtUtc = nowUtc
            });
            await db.SaveChangesAsync(ct);

            var pdfBytes = BuildMinimalAvvPdf(practice.Name, practice.Id, practice.AvvVersion ?? "2026-v1", nowUtc);
            return Results.File(pdfBytes, "application/pdf", $"AVV_{practice.BundeslandCode}_{DateTime.UtcNow:yyyyMMdd}.pdf");
        })
        .RequireAuthorization(AuthorizationPolicies.PraxisleitungOnly)
        .WithName("DownloadAvvPdf")
        .WithTags("DSGVO");

        // POST /api/v1/gdpr/employees/{id}/export — Art. 15 Auskunftsrecht
        v1.MapPost("/gdpr/employees/{id:guid}/export", async (
            Guid id,
            ArbeitsZeitDbContext db,
            ITenantContext tenant,
            IAuditLogService audit,
            CancellationToken ct) =>
        {
            var employee = await db.Employees.AsNoTracking().FirstOrDefaultAsync(e => e.Id == id, ct);
            if (employee is null)
                return Results.NotFound();

            var shifts = await db.ShiftAssignments.AsNoTracking()
                .Where(s => s.EmployeeId == id)
                .OrderBy(s => s.ShiftDate)
                .Select(s => new { s.ShiftDate, s.StartUtc, s.EndUtc, s.PlannedBreakMins, s.Status })
                .ToListAsync(ct);

            var entitlements = await db.LeaveEntitlements.AsNoTracking()
                .Where(l => l.EmployeeId == id)
                .OrderBy(l => l.CalendarYear)
                .Select(l => new { l.CalendarYear, l.AnnualDays, l.CarryOverDays, l.CarryOverExpiresOn })
                .ToListAsync(ct);

            var leaveRequests = await db.LeaveRequests.AsNoTracking()
                .Where(l => l.EmployeeId == id)
                .OrderBy(l => l.StartDate)
                .Select(l => new { l.StartDate, l.EndDate, l.CalculatedWorkdays, l.Status, l.Label })
                .ToListAsync(ct);

            // Strictly dates & status ONLY — zero diagnoses ever
            var eauAbsences = await db.EauAbsences.AsNoTracking()
                .Where(e => e.EmployeeId == id)
                .OrderBy(e => e.StartDate)
                .Select(e => new { e.StartDate, e.EndDate, e.EauStatus, e.ManagerNotified })
                .ToListAsync(ct);

            var nowUtc = DateTimeOffset.UtcNow;
            db.GdprRequests.Add(new GdprRequest
            {
                Id = Guid.NewGuid(),
                PracticeId = tenant.PracticeId!.Value,
                TargetEmployeeId = id,
                RequestedById = tenant.ActorEmployeeId,
                RequestType = "art15_export",
                Status = "completed",
                Reason = "Art. 15 DSGVO Auskunftsexport",
                RequestedAtUtc = nowUtc,
                CompletedAtUtc = nowUtc
            });
            await db.SaveChangesAsync(ct);

            await audit.WriteAsync(new AuditLogWriteRequest(
                EntityType: "employee",
                EntityId: id,
                Action: "art15_export",
                Reason: "Art. 15 DSGVO Datenauskunft erstellt",
                After: new { exportedAtUtc = nowUtc, shiftCount = shifts.Count, leaveCount = leaveRequests.Count, eauCount = eauAbsences.Count },
                RequireReason: false
            ), ct);

            return Results.Ok(new
            {
                exportedAtUtc = nowUtc,
                practiceId = employee.PracticeId,
                profile = new
                {
                    employee.Id,
                    employee.FirstName,
                    employee.LastName,
                    employee.Email,
                    employee.Role,
                    employee.TeamTag,
                    employee.WeeklyTargetHours,
                    employee.WorkdaysPerWeek,
                    employee.EmploymentStartDate,
                    employee.EmploymentEndDate,
                    employee.IsActive
                },
                shiftAssignments = shifts,
                leaveEntitlements = entitlements,
                leaveRequests,
                eauAbsences
            });
        })
        .RequireAuthorization(AuthorizationPolicies.PraxisleitungOnly)
        .WithName("ExportEmployeeGdprData")
        .WithTags("DSGVO");

        // POST /api/v1/gdpr/employees/{id}/erase — Art. 17 Löschkonzept (Anonymization preserving immutable audit_logs)
        v1.MapPost("/gdpr/employees/{id:guid}/erase", async (
            Guid id,
            GdprEraseRequest req,
            ArbeitsZeitDbContext db,
            ITenantContext tenant,
            IAuditLogService audit,
            CancellationToken ct) =>
        {
            if (string.IsNullOrWhiteSpace(req.Reason))
                throw new AuditReasonRequiredException();

            var employee = await db.Employees.FirstOrDefaultAsync(e => e.Id == id, ct);
            if (employee is null)
                return Results.NotFound();

            var anonymizedToken = $"deleted-{id:N}";
            employee.FirstName = "Gelöscht";
            employee.LastName = "DSGVO Art. 17";
            employee.Email = $"{anonymizedToken}@anonymized.local";
            employee.ExternalAuthSub = null;
            employee.TeamTag = null;
            employee.IsActive = false;
            employee.EmploymentEndDate ??= DateOnly.FromDateTime(DateTime.UtcNow);
            employee.RetentionDeleteAfter = DateOnly.FromDateTime(DateTime.UtcNow);

            var nowUtc = DateTimeOffset.UtcNow;
            db.GdprRequests.Add(new GdprRequest
            {
                Id = Guid.NewGuid(),
                PracticeId = tenant.PracticeId!.Value,
                TargetEmployeeId = id,
                RequestedById = tenant.ActorEmployeeId,
                RequestType = "art17_erasure",
                Status = "completed",
                Reason = req.Reason.Trim(),
                RequestedAtUtc = nowUtc,
                CompletedAtUtc = nowUtc
            });

            await db.SaveChangesAsync(ct);

            await audit.WriteAsync(new AuditLogWriteRequest(
                EntityType: "employee",
                EntityId: id,
                Action: "art17_erasure",
                Reason: req.Reason,
                After: new { anonymized = true, completedAtUtc = nowUtc },
                RequireReason: true
            ), ct);

            return Results.Ok(new { employeeId = id, status = "anonymized", completedAtUtc = nowUtc });
        })
        .RequireAuthorization(AuthorizationPolicies.PraxisleitungOnly)
        .WithName("EraseEmployeeGdprData")
        .WithTags("DSGVO");

        // GET /api/v1/audit-logs — Immutable read-only audit trail
        v1.MapGet("/audit-logs", async (
            int? page,
            int? pageSize,
            string? entityType,
            ArbeitsZeitDbContext db,
            CancellationToken ct) =>
        {
            var p = Math.Max(1, page ?? 1);
            var size = Math.Clamp(pageSize ?? 50, 1, 200);

            var query = db.AuditLogs.AsNoTracking();
            if (!string.IsNullOrWhiteSpace(entityType))
                query = query.Where(a => a.EntityType == entityType.Trim());

            var total = await query.CountAsync(ct);
            var items = await query
                .OrderByDescending(a => a.OccurredAtUtc)
                .Skip((p - 1) * size)
                .Take(size)
                .Select(a => new
                {
                    a.Id,
                    a.OccurredAtUtc,
                    a.ActorEmployeeId,
                    a.ActorDisplayName,
                    a.EntityType,
                    a.EntityId,
                    a.Action,
                    a.Reason,
                    a.BeforeJson,
                    a.AfterJson
                })
                .ToListAsync(ct);

            return Results.Ok(new { page = p, pageSize = size, total, items });
        })
        .RequireAuthorization(AuthorizationPolicies.PraxisleitungOnly)
        .WithName("ListAuditLogs")
        .WithTags("Audit");

        return v1;
    }

    private static byte[] BuildMinimalAvvPdf(string practiceName, Guid practiceId, string version, DateTimeOffset generatedAt)
    {
        static string EscapePdf(string s) => s.Replace("\\", "\\\\").Replace("(", "\\(").Replace(")", "\\)");
        var text = $"ArbeitsZeit - AVV & TOMs (Art. 28 DSGVO) | Praxis: {EscapePdf(practiceName)} | Tenant: {practiceId} | Version: {EscapePdf(version)} | Export: {generatedAt:yyyy-MM-dd HH:mm} UTC";

        var content = $"BT /F1 11 Tf 40 750 Td ({text}) Tj ET";
        var sb = new StringBuilder();
        sb.AppendLine("%PDF-1.4");
        sb.AppendLine("1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj");
        sb.AppendLine("2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj");
        sb.AppendLine("3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >> endobj");
        sb.AppendLine($"4 0 obj << /Length {content.Length} >> stream\n{content}\nendstream endobj");
        sb.AppendLine("5 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj");
        sb.AppendLine("trailer << /Root 1 0 R >>");
        sb.AppendLine("%%EOF");
        return Encoding.ASCII.GetBytes(sb.ToString());
    }
}
