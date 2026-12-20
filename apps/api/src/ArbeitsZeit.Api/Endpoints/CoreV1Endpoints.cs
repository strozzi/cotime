using System.Globalization;
using ArbeitsZeit.Api.Contracts;
using ArbeitsZeit.Application.Abstractions;
using ArbeitsZeit.Application.Auth;
using ArbeitsZeit.Compliance;
using ArbeitsZeit.Infrastructure.Persistence;
using ArbeitsZeit.Infrastructure.Persistence.Entities;
using Microsoft.EntityFrameworkCore;

namespace ArbeitsZeit.Api.Endpoints;

public static class CoreV1Endpoints
{
    public static RouteGroupBuilder MapCoreV1Endpoints(this RouteGroupBuilder v1)
    {
        // ---- Session & Dashboard ----
        v1.MapGet("/me", (ITenantContext tenant) => Results.Ok(new SessionResponse(
            tenant.Subject,
            tenant.PracticeId,
            tenant.ActorEmployeeId,
            tenant.ActorDisplayName,
            tenant.Role
        )))
        .RequireAuthorization(AuthorizationPolicies.PracticeMember)
        .WithName("GetCurrentSession")
        .WithTags("Session");

        v1.MapGet("/dashboard/today", async (
            ArbeitsZeitDbContext db,
            ITenantContext tenant,
            CancellationToken ct) =>
        {
            var practice = await db.Practices.AsNoTracking().FirstOrDefaultAsync(ct);
            if (practice is null)
                return Results.NotFound(new { detail = "Praxis nicht gefunden." });

            var todayBerlin = DateOnly.FromDateTime(ArbZgRuleEngine.ToBerlinLocal(DateTimeOffset.UtcNow).DateTime);
            var employees = await db.Employees.AsNoTracking().Where(e => e.IsActive).ToListAsync(ct);
            var shiftsToday = await db.ShiftAssignments.AsNoTracking()
                .Where(s => s.ShiftDate == todayBerlin)
                .ToListAsync(ct);
            var approvedLeavesToday = await db.LeaveRequests.AsNoTracking()
                .Where(l => l.Status == "approved" && l.StartDate <= todayBerlin && l.EndDate >= todayBerlin)
                .ToListAsync(ct);
            var eauToday = await db.EauAbsences.AsNoTracking()
                .Where(e => e.StartDate <= todayBerlin && e.EndDate >= todayBerlin)
                .ToListAsync(ct);
            var pendingLeaveCount = await db.LeaveRequests.AsNoTracking()
                .CountAsync(l => l.Status == "pending", ct);

            var shiftMap = shiftsToday.ToDictionary(s => s.EmployeeId);
            var leaveSet = approvedLeavesToday.Select(l => l.EmployeeId).ToHashSet();
            var eauSet = eauToday.Select(e => e.EmployeeId).ToHashSet();

            var staffItems = employees.Select(emp =>
            {
                var status = eauSet.Contains(emp.Id) ? "eau"
                    : leaveSet.Contains(emp.Id) ? "vacation"
                    : shiftMap.ContainsKey(emp.Id) ? "scheduled"
                    : "off";
                return new TodayStaffItem(emp.Id, $"{emp.FirstName} {emp.LastName}", emp.TeamTag, status, null);
            }).ToList();

            var scheduledCount = staffItems.Count(s => s.Status == "scheduled");
            return Results.Ok(new TodayDashboardResponse(
                Date: todayBerlin,
                PracticeName: practice.Name,
                BundeslandCode: practice.BundeslandCode,
                ScheduledTodayCount: scheduledCount,
                PendingLeaveRequestsCount: pendingLeaveCount,
                EauCountToday: eauToday.Count,
                MinDailyStaffing: practice.MinDailyStaffing,
                IsUnderstaffed: scheduledCount < practice.MinDailyStaffing,
                Staff: staffItems
            ));
        })
        .RequireAuthorization(AuthorizationPolicies.PracticeMember)
        .WithName("GetTodayDashboard")
        .WithTags("Dashboard");

        // ---- Employees (A1) ----
        v1.MapGet("/employees", async (ArbeitsZeitDbContext db, CancellationToken ct) =>
        {
            var list = await db.Employees.AsNoTracking()
                .OrderBy(e => e.LastName).ThenBy(e => e.FirstName)
                .Select(e => ToDto(e))
                .ToListAsync(ct);
            return Results.Ok(list);
        })
        .RequireAuthorization(AuthorizationPolicies.ManagerOrAbove)
        .WithName("ListEmployees")
        .WithTags("Employees");

        v1.MapPost("/employees", async (
            CreateEmployeeRequest req,
            ArbeitsZeitDbContext db,
            ITenantContext tenant,
            IAuditLogService audit,
            CancellationToken ct) =>
        {
            if (!PracticeRoles.All.Contains(req.Role))
                return Results.Problem($"Ungültige Rolle '{req.Role}'.", statusCode: StatusCodes.Status400BadRequest);

            if (tenant.PracticeId is null)
                return Results.Unauthorized();

            var emp = new Employee
            {
                Id = Guid.NewGuid(),
                PracticeId = tenant.PracticeId.Value,
                EmployeeTypeId = req.EmployeeTypeId,
                Role = req.Role,
                FirstName = req.FirstName.Trim(),
                LastName = req.LastName.Trim(),
                Email = req.Email.Trim().ToLowerInvariant(),
                TeamTag = string.IsNullOrWhiteSpace(req.TeamTag) ? null : req.TeamTag.Trim(),
                WeeklyTargetHours = req.WeeklyTargetHours,
                WorkdaysPerWeek = req.WorkdaysPerWeek,
                IsUnder18 = req.IsUnder18,
                EmploymentStartDate = req.EmploymentStartDate,
                IsActive = true
            };

            db.Employees.Add(emp);
            await db.SaveChangesAsync(ct);

            if (req.InitialAnnualVacationDays.HasValue)
            {
                var year = req.EmploymentStartDate.Year;
                db.LeaveEntitlements.Add(new LeaveEntitlement
                {
                    Id = Guid.NewGuid(),
                    PracticeId = tenant.PracticeId.Value,
                    EmployeeId = emp.Id,
                    CalendarYear = year,
                    AnnualDays = req.InitialAnnualVacationDays.Value,
                    CarryOverDays = 0m,
                    CarryOverExpiresOn = new DateOnly(year, 3, 31),
                    ProratePartTime = true
                });
                await db.SaveChangesAsync(ct);
            }

            await audit.WriteAsync(new AuditLogWriteRequest(
                EntityType: "employee",
                EntityId: emp.Id,
                Action: "created",
                Reason: req.Reason ?? "Mitarbeitende neu angelegt",
                After: ToDto(emp),
                RequireReason: false
            ), ct);

            return Results.Created($"/api/v1/employees/{emp.Id}", ToDto(emp));
        })
        .RequireAuthorization(AuthorizationPolicies.PraxisleitungOnly)
        .WithName("CreateEmployee")
        .WithTags("Employees");

        v1.MapPatch("/employees/{id:guid}", async (
            Guid id,
            UpdateEmployeeRequest req,
            ArbeitsZeitDbContext db,
            IAuditLogService audit,
            CancellationToken ct) =>
        {
            if (string.IsNullOrWhiteSpace(req.Reason))
                throw new AuditReasonRequiredException();

            var emp = await db.Employees.FirstOrDefaultAsync(e => e.Id == id, ct);
            if (emp is null)
                return Results.NotFound();

            var before = ToDto(emp);

            if (req.EmployeeTypeId.HasValue) emp.EmployeeTypeId = req.EmployeeTypeId.Value;
            if (!string.IsNullOrWhiteSpace(req.Role))
            {
                if (!PracticeRoles.All.Contains(req.Role))
                    return Results.Problem($"Ungültige Rolle '{req.Role}'.", statusCode: StatusCodes.Status400BadRequest);
                emp.Role = req.Role;
            }
            if (req.TeamTag is not null) emp.TeamTag = string.IsNullOrWhiteSpace(req.TeamTag) ? null : req.TeamTag.Trim();
            if (req.WeeklyTargetHours.HasValue) emp.WeeklyTargetHours = req.WeeklyTargetHours.Value;
            if (req.WorkdaysPerWeek.HasValue) emp.WorkdaysPerWeek = req.WorkdaysPerWeek.Value;
            if (req.IsUnder18.HasValue) emp.IsUnder18 = req.IsUnder18.Value;
            if (req.EmploymentEndDate.HasValue) emp.EmploymentEndDate = req.EmploymentEndDate.Value;
            if (req.IsActive.HasValue) emp.IsActive = req.IsActive.Value;

            await db.SaveChangesAsync(ct);

            await audit.WriteAsync(new AuditLogWriteRequest(
                EntityType: "employee",
                EntityId: emp.Id,
                Action: "updated",
                Reason: req.Reason,
                Before: before,
                After: ToDto(emp),
                RequireReason: true
            ), ct);

            return Results.Ok(ToDto(emp));
        })
        .RequireAuthorization(AuthorizationPolicies.PraxisleitungOnly)
        .WithName("UpdateEmployee")
        .WithTags("Employees");

        // ---- Schedules (A2) ----
        v1.MapGet("/schedules/week", async (
            string isoWeek,
            ArbeitsZeitDbContext db,
            CancellationToken ct) =>
        {
            if (!TryParseIsoWeek(isoWeek, out var startDate, out var endDate))
                return Results.Problem("Ungültiges ISO-Wochenformat (erwartet z. B. '2026-W23').", statusCode: StatusCodes.Status400BadRequest);

            var practice = await db.Practices.AsNoTracking().FirstOrDefaultAsync(ct);
            var assignments = await db.ShiftAssignments.AsNoTracking()
                .Where(s => s.ShiftDate >= startDate && s.ShiftDate <= endDate)
                .OrderBy(s => s.ShiftDate).ThenBy(s => s.EmployeeId)
                .ToListAsync(ct);

            var holidays = await db.PublicHolidays.AsNoTracking()
                .Where(h => h.HolidayDate >= startDate && h.HolidayDate <= endDate)
                .OrderBy(h => h.HolidayDate)
                .ToListAsync(ct);

            var employees = await db.Employees.AsNoTracking().ToDictionaryAsync(e => e.Id, ct);
            var alerts = EvaluateWeekAlerts(assignments, employees, practice?.MinDailyStaffing ?? 2, startDate, endDate);

            return Results.Ok(new WeekScheduleResponse(
                IsoWeek: isoWeek,
                StartDate: startDate,
                EndDate: endDate,
                Assignments: assignments.Select(ToDto).ToList(),
                Holidays: holidays.Select(h => new PublicHolidayDto(h.HolidayDate, h.Name, h.DayWeight, h.IsStatutory)).ToList(),
                Alerts: alerts
            ));
        })
        .RequireAuthorization(AuthorizationPolicies.PracticeMember)
        .WithName("GetWeekSchedule")
        .WithTags("Schedules");

        v1.MapPut("/schedules/assignments", async (
            UpsertShiftAssignmentRequest req,
            ArbeitsZeitDbContext db,
            ITenantContext tenant,
            IAuditLogService audit,
            CancellationToken ct) =>
        {
            if (tenant.PracticeId is null)
                return Results.Unauthorized();

            if (req.EndUtc <= req.StartUtc)
                return Results.Problem("EndUtc muss nach StartUtc liegen.", statusCode: StatusCodes.Status400BadRequest);

            var employee = await db.Employees.AsNoTracking().FirstOrDefaultAsync(e => e.Id == req.EmployeeId, ct);
            if (employee is null)
                return Results.NotFound(new { detail = "Mitarbeitende nicht gefunden." });

            var existing = await db.ShiftAssignments.FirstOrDefaultAsync(
                s => s.EmployeeId == req.EmployeeId && s.ShiftDate == req.ShiftDate, ct);

            var before = existing is null ? null : ToDto(existing);
            if (existing is null)
            {
                existing = new ShiftAssignment
                {
                    Id = Guid.NewGuid(),
                    PracticeId = tenant.PracticeId.Value,
                    EmployeeId = req.EmployeeId,
                    ShiftDate = req.ShiftDate,
                    Status = "draft"
                };
                db.ShiftAssignments.Add(existing);
            }

            existing.ShiftTemplateId = req.ShiftTemplateId;
            existing.StartUtc = req.StartUtc.ToUniversalTime();
            existing.EndUtc = req.EndUtc.ToUniversalTime();
            existing.PlannedBreakMins = req.PlannedBreakMins;

            await db.SaveChangesAsync(ct);

            await audit.WriteAsync(new AuditLogWriteRequest(
                EntityType: "shift_assignment",
                EntityId: existing.Id,
                Action: before is null ? "created" : "updated",
                Reason: req.Reason ?? "Schichtzuweisung aktualisiert",
                Before: before,
                After: ToDto(existing),
                RequireReason: false
            ), ct);

            var dayAlerts = ArbZgRuleEngine.EvaluateDailyShift(new ShiftWindow(
                existing.ShiftDate, existing.StartUtc, existing.EndUtc, existing.PlannedBreakMins, employee.IsUnder18))
                .Select(ToDto).ToList();

            return Results.Ok(new { assignment = ToDto(existing), alerts = dayAlerts });
        })
        .RequireAuthorization(AuthorizationPolicies.ManagerOrAbove)
        .WithName("UpsertShiftAssignment")
        .WithTags("Schedules");

        v1.MapPost("/schedules/week/{isoWeek}/publish", async (
            string isoWeek,
            PublishWeekRequest? req,
            ArbeitsZeitDbContext db,
            ITenantContext tenant,
            IAuditLogService audit,
            CancellationToken ct) =>
        {
            if (!TryParseIsoWeek(isoWeek, out var startDate, out var endDate))
                return Results.Problem("Ungültiges ISO-Wochenformat.", statusCode: StatusCodes.Status400BadRequest);

            var practice = await db.Practices.AsNoTracking().FirstOrDefaultAsync(ct);
            var assignments = await db.ShiftAssignments
                .Where(s => s.ShiftDate >= startDate && s.ShiftDate <= endDate)
                .ToListAsync(ct);

            var employees = await db.Employees.AsNoTracking().ToDictionaryAsync(e => e.Id, ct);
            var alerts = EvaluateWeekAlerts(assignments, employees, practice?.MinDailyStaffing ?? 2, startDate, endDate);

            var nowUtc = DateTimeOffset.UtcNow;
            foreach (var a in assignments)
            {
                a.Status = "published";
                a.PublishedAtUtc = nowUtc;
                a.PublishedById = tenant.ActorEmployeeId;
            }
            await db.SaveChangesAsync(ct);

            await audit.WriteAsync(new AuditLogWriteRequest(
                EntityType: "schedule_week",
                EntityId: practice?.Id ?? tenant.PracticeId!.Value,
                Action: "published",
                Reason: req?.Reason ?? $"Wochenplan {isoWeek} veröffentlicht",
                After: new { isoWeek, publishedCount = assignments.Count, alertCount = alerts.Count },
                RequireReason: false
            ), ct);

            return Results.Ok(new PublishWeekResponse(isoWeek, assignments.Count, alerts));
        })
        .RequireAuthorization(AuthorizationPolicies.ManagerOrAbove)
        .WithName("PublishWeekSchedule")
        .WithTags("Schedules");

        // ---- Vacation (A3) ----
        v1.MapGet("/employees/{id:guid}/leave-balance", async (
            Guid id,
            int year,
            ArbeitsZeitDbContext db,
            CancellationToken ct) =>
        {
            var row = await db.EmployeeLeaveBalances.AsNoTracking()
                .FirstOrDefaultAsync(v => v.EmployeeId == id && v.CalendarYear == year, ct);
            if (row is null)
                return Results.NotFound();

            var todayBerlin = DateOnly.FromDateTime(ArbZgRuleEngine.ToBerlinLocal(DateTimeOffset.UtcNow).DateTime);
            var ledger = VacationLedgerCalculator.CalculateLedger(
                row.AnnualDays, row.CarryOverDays, row.CarryOverExpiresOn, row.TakenDays, row.PlannedDays, todayBerlin);

            return Results.Ok(new LeaveBalanceResponse(
                id, year, ledger.AnnualDays, row.CarryOverDays, row.CarryOverExpiresOn,
                ledger.TakenDays, ledger.PlannedDays, ledger.RemainingDays, ledger.CarryOverExpired));
        })
        .RequireAuthorization(AuthorizationPolicies.PracticeMember)
        .WithName("GetEmployeeLeaveBalance")
        .WithTags("Vacation");

        v1.MapPatch("/employees/{id:guid}/leave-entitlement", async (
            Guid id,
            UpdateLeaveEntitlementRequest req,
            ArbeitsZeitDbContext db,
            ITenantContext tenant,
            IAuditLogService audit,
            CancellationToken ct) =>
        {
            if (string.IsNullOrWhiteSpace(req.Reason))
                throw new AuditReasonRequiredException();

            if (tenant.PracticeId is null)
                return Results.Unauthorized();

            var ent = await db.LeaveEntitlements
                .FirstOrDefaultAsync(e => e.EmployeeId == id && e.CalendarYear == req.CalendarYear, ct);
            var before = ent is null ? null : new { ent.AnnualDays, ent.CarryOverDays, ent.CarryOverExpiresOn, ent.ProratePartTime };

            if (ent is null)
            {
                ent = new LeaveEntitlement
                {
                    Id = Guid.NewGuid(),
                    PracticeId = tenant.PracticeId.Value,
                    EmployeeId = id,
                    CalendarYear = req.CalendarYear
                };
                db.LeaveEntitlements.Add(ent);
            }

            ent.AnnualDays = req.AnnualDays;
            ent.CarryOverDays = req.CarryOverDays;
            ent.CarryOverExpiresOn = req.CarryOverExpiresOn ?? new DateOnly(req.CalendarYear, 3, 31);
            ent.ProratePartTime = req.ProratePartTime;
            await db.SaveChangesAsync(ct);

            await audit.WriteAsync(new AuditLogWriteRequest(
                EntityType: "leave_entitlement",
                EntityId: ent.Id,
                Action: before is null ? "created" : "updated",
                Reason: req.Reason,
                Before: before,
                After: new { ent.AnnualDays, ent.CarryOverDays, ent.CarryOverExpiresOn, ent.ProratePartTime },
                RequireReason: true
            ), ct);

            return Results.Ok(new { ent.Id, ent.EmployeeId, ent.CalendarYear, ent.AnnualDays, ent.CarryOverDays, ent.CarryOverExpiresOn, ent.ProratePartTime });
        })
        .RequireAuthorization(AuthorizationPolicies.PraxisleitungOnly)
        .WithName("UpdateLeaveEntitlement")
        .WithTags("Vacation");

        v1.MapPost("/leave-requests", async (
            CreateLeaveRequestBody req,
            ArbeitsZeitDbContext db,
            ITenantContext tenant,
            CancellationToken ct) =>
        {
            if (tenant.PracticeId is null)
                return Results.Unauthorized();

            if (req.EndDate < req.StartDate)
                return Results.Problem("Enddatum muss am oder nach dem Startdatum liegen.", statusCode: StatusCodes.Status400BadRequest);

            var targetEmployeeId = req.EmployeeId ?? tenant.ActorEmployeeId;
            if (targetEmployeeId is null)
                return Results.Problem("Mitarbeitenden-ID fehlt.", statusCode: StatusCodes.Status400BadRequest);

            var practice = await db.Practices.AsNoTracking().FirstOrDefaultAsync(ct);
            var overrides = await db.PublicHolidays.AsNoTracking()
                .Where(h => h.HolidayDate >= req.StartDate && h.HolidayDate <= req.EndDate)
                .Select(h => new HolidayOverride(h.HolidayDate, h.Name, h.DayWeight))
                .ToListAsync(ct);

            var workdays = VacationLedgerCalculator.CountVacationWorkdays(
                req.StartDate, req.EndDate, practice?.BundeslandCode ?? "NW", overrides);

            var entity = new LeaveRequest
            {
                Id = Guid.NewGuid(),
                PracticeId = tenant.PracticeId.Value,
                EmployeeId = targetEmployeeId.Value,
                StartDate = req.StartDate,
                EndDate = req.EndDate,
                CalculatedWorkdays = workdays,
                Label = string.IsNullOrWhiteSpace(req.Label) ? null : req.Label.Trim(),
                Status = "pending"
            };

            db.LeaveRequests.Add(entity);
            await db.SaveChangesAsync(ct);

            return Results.Created($"/api/v1/leave-requests/{entity.Id}", ToDto(entity));
        })
        .RequireAuthorization(AuthorizationPolicies.PracticeMember)
        .WithName("CreateLeaveRequest")
        .WithTags("Vacation");

        v1.MapPost("/leave-requests/{id:guid}/decision", async (
            Guid id,
            DecideLeaveRequestBody req,
            ArbeitsZeitDbContext db,
            ITenantContext tenant,
            IAuditLogService audit,
            CancellationToken ct) =>
        {
            if (string.IsNullOrWhiteSpace(req.Reason))
                throw new AuditReasonRequiredException();

            if (req.Decision is not ("approved" or "declined" or "cancelled"))
                return Results.Problem("Entscheidung muss 'approved', 'declined' oder 'cancelled' sein.", statusCode: StatusCodes.Status400BadRequest);

            var entity = await db.LeaveRequests.FirstOrDefaultAsync(l => l.Id == id, ct);
            if (entity is null)
                return Results.NotFound();

            var before = ToDto(entity);
            entity.Status = req.Decision;
            entity.DecidedById = tenant.ActorEmployeeId;
            entity.DecidedAtUtc = DateTimeOffset.UtcNow;
            entity.DecisionReason = req.Reason.Trim();

            await db.SaveChangesAsync(ct);

            await audit.WriteAsync(new AuditLogWriteRequest(
                EntityType: "leave_request",
                EntityId: entity.Id,
                Action: req.Decision,
                Reason: req.Reason,
                Before: before,
                After: ToDto(entity),
                RequireReason: true
            ), ct);

            return Results.Ok(ToDto(entity));
        })
        .RequireAuthorization(AuthorizationPolicies.ManagerOrAbove)
        .WithName("DecideLeaveRequest")
        .WithTags("Vacation");

        // ---- eAU (A4) — STRICTLY DSGVO-SAFE: dates & status ONLY ----
        v1.MapGet("/absences/eau", async (ArbeitsZeitDbContext db, CancellationToken ct) =>
        {
            var rows = await db.EauAbsences.AsNoTracking()
                .OrderByDescending(e => e.StartDate)
                .Select(e => ToDto(e))
                .ToListAsync(ct);
            return Results.Ok(rows);
        })
        .RequireAuthorization(AuthorizationPolicies.PracticeMember)
        .WithName("ListEauAbsences")
        .WithTags("eAU");

        v1.MapPost("/absences/eau", async (
            CreateEauAbsenceRequest req,
            ArbeitsZeitDbContext db,
            ITenantContext tenant,
            CancellationToken ct) =>
        {
            if (tenant.PracticeId is null)
                return Results.Unauthorized();

            if (req.EndDate < req.StartDate)
                return Results.Problem("Enddatum muss am oder nach dem Startdatum liegen.", statusCode: StatusCodes.Status400BadRequest);

            var status = req.EauStatus ?? "reported";
            if (status is not ("reported" or "eau_retrieved"))
                return Results.Problem("Status muss 'reported' oder 'eau_retrieved' sein.", statusCode: StatusCodes.Status400BadRequest);

            var employeeId = req.EmployeeId ?? tenant.ActorEmployeeId;
            if (employeeId is null)
                return Results.Problem("Mitarbeitenden-ID fehlt.", statusCode: StatusCodes.Status400BadRequest);

            var entity = new EauAbsence
            {
                Id = Guid.NewGuid(),
                PracticeId = tenant.PracticeId.Value,
                EmployeeId = employeeId.Value,
                StartDate = req.StartDate,
                EndDate = req.EndDate,
                EauStatus = status,
                ManagerNotified = req.ManagerNotified ?? true
            };

            db.EauAbsences.Add(entity);
            await db.SaveChangesAsync(ct);

            return Results.Created($"/api/v1/absences/eau/{entity.Id}", ToDto(entity));
        })
        .RequireAuthorization(AuthorizationPolicies.PracticeMember)
        .WithName("CreateEauAbsence")
        .WithTags("eAU");

        return v1;
    }

    private static EmployeeDto ToDto(Employee e) => new(
        e.Id, e.PracticeId, e.EmployeeTypeId, e.Role, e.FirstName, e.LastName, e.Email,
        e.TeamTag, e.WeeklyTargetHours, e.WorkdaysPerWeek, e.IsUnder18,
        e.EmploymentStartDate, e.EmploymentEndDate, e.IsActive);

    private static ShiftAssignmentDto ToDto(ShiftAssignment s) => new(
        s.Id, s.EmployeeId, s.ShiftDate, s.ShiftTemplateId, s.StartUtc, s.EndUtc, s.PlannedBreakMins, s.Status);

    private static LeaveRequestDto ToDto(LeaveRequest l) => new(
        l.Id, l.EmployeeId, l.StartDate, l.EndDate, l.CalculatedWorkdays, l.Label,
        l.Status, l.DecidedById, l.DecidedAtUtc, l.DecisionReason);

    private static EauAbsenceDto ToDto(EauAbsence e) => new(
        e.Id, e.EmployeeId, e.StartDate, e.EndDate, e.EauStatus, e.ManagerNotified, e.CreatedAtUtc);

    private static ComplianceAlertDto ToDto(ComplianceAlert a) => new(
        a.Code, a.Severity.ToString(), a.MessageDe, a.Date);

    private static IReadOnlyList<ComplianceAlertDto> EvaluateWeekAlerts(
        IReadOnlyList<ShiftAssignment> assignments,
        IReadOnlyDictionary<Guid, Employee> employees,
        int minDailyStaffing,
        DateOnly startDate,
        DateOnly endDate)
    {
        var alerts = new List<ComplianceAlertDto>();

        // Daily shift & rest checks per employee
        foreach (var group in assignments.GroupBy(a => a.EmployeeId))
        {
            var ordered = group.OrderBy(a => a.StartUtc).ToList();
            var isUnder18 = employees.TryGetValue(group.Key, out var emp) && emp.IsUnder18;

            for (var i = 0; i < ordered.Count; i++)
            {
                var current = ordered[i];
                alerts.AddRange(ArbZgRuleEngine.EvaluateDailyShift(new ShiftWindow(
                    current.ShiftDate, current.StartUtc, current.EndUtc, current.PlannedBreakMins, isUnder18)).Select(ToDto));

                if (i > 0)
                {
                    var restAlert = ArbZgRuleEngine.EvaluateRestBetweenShifts(ordered[i - 1].EndUtc, current.StartUtc, current.ShiftDate);
                    if (restAlert is not null)
                        alerts.Add(ToDto(restAlert));
                }
            }
        }

        // Daily coverage check (weekdays Mon–Fri)
        for (var d = startDate; d <= endDate; d = d.AddDays(1))
        {
            if (d.DayOfWeek is DayOfWeek.Saturday or DayOfWeek.Sunday) continue;
            var staffed = assignments.Count(a => a.ShiftDate == d);
            var covAlert = ArbZgRuleEngine.EvaluateDailyCoverage(d, staffed, minDailyStaffing);
            if (covAlert is not null)
                alerts.Add(ToDto(covAlert));
        }

        return alerts;
    }

    private static bool TryParseIsoWeek(string isoWeek, out DateOnly startDate, out DateOnly endDate)
    {
        startDate = default;
        endDate = default;
        if (string.IsNullOrWhiteSpace(isoWeek)) return false;

        var parts = isoWeek.Split("-W", StringSplitOptions.TrimEntries);
        if (parts.Length != 2
            || !int.TryParse(parts[0], out var year)
            || !int.TryParse(parts[1], out var week)
            || week < 1 || week > 53)
            return false;

        startDate = DateOnly.FromDateTime(ISOWeek.ToDateTime(year, week, DayOfWeek.Monday));
        endDate = startDate.AddDays(6);
        return true;
    }
}
