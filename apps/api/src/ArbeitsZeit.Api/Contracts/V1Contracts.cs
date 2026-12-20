using System.Text.Json.Serialization;

namespace ArbeitsZeit.Api.Contracts;

// ---- Session & Dashboard ----
public sealed record SessionResponse(
    string? Sub,
    Guid? PracticeId,
    Guid? EmployeeId,
    string DisplayName,
    string? Role
);

public sealed record TodayStaffItem(
    Guid EmployeeId,
    string FullName,
    string? TeamTag,
    string Status, // "scheduled", "vacation", "eau", "off"
    string? Detail
);

public sealed record TodayDashboardResponse(
    DateOnly Date,
    string PracticeName,
    string BundeslandCode,
    int ScheduledTodayCount,
    int PendingLeaveRequestsCount,
    int EauCountToday,
    int MinDailyStaffing,
    bool IsUnderstaffed,
    IReadOnlyList<TodayStaffItem> Staff
);

// ---- Employees (A1) ----
public sealed record EmployeeDto(
    Guid Id,
    Guid PracticeId,
    Guid EmployeeTypeId,
    string Role,
    string FirstName,
    string LastName,
    string Email,
    string? TeamTag,
    decimal WeeklyTargetHours,
    decimal WorkdaysPerWeek,
    bool IsUnder18,
    DateOnly EmploymentStartDate,
    DateOnly? EmploymentEndDate,
    bool IsActive
);

public sealed record CreateEmployeeRequest(
    Guid EmployeeTypeId,
    string Role,
    string FirstName,
    string LastName,
    string Email,
    string? TeamTag,
    decimal WeeklyTargetHours,
    decimal WorkdaysPerWeek,
    bool IsUnder18,
    DateOnly EmploymentStartDate,
    decimal? InitialAnnualVacationDays,
    string? Reason
);

public sealed record UpdateEmployeeRequest(
    Guid? EmployeeTypeId,
    string? Role,
    string? TeamTag,
    decimal? WeeklyTargetHours,
    decimal? WorkdaysPerWeek,
    bool? IsUnder18,
    DateOnly? EmploymentEndDate,
    bool? IsActive,
    string Reason
);

// ---- Schedules (A2) ----
public sealed record ShiftAssignmentDto(
    Guid Id,
    Guid EmployeeId,
    DateOnly ShiftDate,
    Guid? ShiftTemplateId,
    DateTimeOffset StartUtc,
    DateTimeOffset EndUtc,
    int PlannedBreakMins,
    string Status
);

public sealed record PublicHolidayDto(
    DateOnly HolidayDate,
    string Name,
    decimal DayWeight,
    bool IsStatutory
);

public sealed record ComplianceAlertDto(
    string Code,
    string Severity,
    string MessageDe,
    DateOnly? Date
);

public sealed record WeekScheduleResponse(
    string IsoWeek,
    DateOnly StartDate,
    DateOnly EndDate,
    IReadOnlyList<ShiftAssignmentDto> Assignments,
    IReadOnlyList<PublicHolidayDto> Holidays,
    IReadOnlyList<ComplianceAlertDto> Alerts
);

public sealed record UpsertShiftAssignmentRequest(
    Guid EmployeeId,
    DateOnly ShiftDate,
    Guid? ShiftTemplateId,
    DateTimeOffset StartUtc,
    DateTimeOffset EndUtc,
    int PlannedBreakMins,
    string? Reason
);

public sealed record PublishWeekRequest(string? Reason);

public sealed record PublishWeekResponse(
    string IsoWeek,
    int PublishedCount,
    IReadOnlyList<ComplianceAlertDto> Alerts
);

// ---- Vacation (A3) ----
public sealed record LeaveBalanceResponse(
    Guid EmployeeId,
    int CalendarYear,
    decimal AnnualDays,
    decimal CarryOverDays,
    DateOnly CarryOverExpiresOn,
    decimal TakenDays,
    decimal PlannedDays,
    decimal RemainingDays,
    bool CarryOverExpired
);

public sealed record UpdateLeaveEntitlementRequest(
    int CalendarYear,
    decimal AnnualDays,
    decimal CarryOverDays,
    DateOnly? CarryOverExpiresOn,
    bool ProratePartTime,
    string Reason
);

public sealed record LeaveRequestDto(
    Guid Id,
    Guid EmployeeId,
    DateOnly StartDate,
    DateOnly EndDate,
    decimal CalculatedWorkdays,
    string? Label,
    string Status,
    Guid? DecidedById,
    DateTimeOffset? DecidedAtUtc,
    string? DecisionReason
);

public sealed record CreateLeaveRequestBody(
    Guid? EmployeeId,
    DateOnly StartDate,
    DateOnly EndDate,
    string? Label
);

public sealed record DecideLeaveRequestBody(
    string Decision, // "approved" | "declined" | "cancelled"
    string Reason
);

// ---- eAU (A4) — STRICTLY DSGVO-SAFE: NO DIAGNOSIS FIELDS ALLOWED ----
[JsonUnmappedMemberHandling(JsonUnmappedMemberHandling.Disallow)]
public sealed record CreateEauAbsenceRequest(
    Guid? EmployeeId,
    DateOnly StartDate,
    DateOnly EndDate,
    string? EauStatus,
    bool? ManagerNotified
);

public sealed record EauAbsenceDto(
    Guid Id,
    Guid EmployeeId,
    DateOnly StartDate,
    DateOnly EndDate,
    string EauStatus,
    bool ManagerNotified,
    DateTimeOffset CreatedAtUtc
);
