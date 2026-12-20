namespace ArbeitsZeit.Infrastructure.Persistence.Entities;

public sealed class Practice
{
    public Guid Id { get; set; }
    public string Name { get; set; } = string.Empty;
    public string BundeslandCode { get; set; } = "NW";
    public string Timezone { get; set; } = "Europe/Berlin";
    public int MinDailyStaffing { get; set; } = 2;
    public DateTimeOffset? AvvAcceptedAtUtc { get; set; }
    public string? AvvVersion { get; set; }
    public string Status { get; set; } = "active";
    public DateTimeOffset CreatedAtUtc { get; set; }
    public DateTimeOffset UpdatedAtUtc { get; set; }
}

public sealed class EmployeeType
{
    public Guid Id { get; set; }
    public Guid PracticeId { get; set; }
    public string Code { get; set; } = string.Empty;
    public string DisplayName { get; set; } = string.Empty;
    public decimal DefaultWeeklyHours { get; set; }
    public decimal DefaultAnnualVacation { get; set; } = 30.0m;
    public decimal? MonthlyEurCap { get; set; }
    public bool IsMinorJarbSchg { get; set; }
    public bool BerufsschuleCredit { get; set; }
    public bool NotdienstEligible { get; set; }
    public DateTimeOffset CreatedAtUtc { get; set; }
    public DateTimeOffset UpdatedAtUtc { get; set; }
}

public sealed class Employee
{
    public Guid Id { get; set; }
    public Guid PracticeId { get; set; }
    public string? ExternalAuthSub { get; set; }
    public Guid EmployeeTypeId { get; set; }
    public string Role { get; set; } = "mitarbeiterin";
    public string FirstName { get; set; } = string.Empty;
    public string LastName { get; set; } = string.Empty;
    public string Email { get; set; } = string.Empty;
    public string? TeamTag { get; set; }
    public decimal WeeklyTargetHours { get; set; }
    public decimal WorkdaysPerWeek { get; set; } = 5.0m;
    public bool IsUnder18 { get; set; }
    public DateOnly EmploymentStartDate { get; set; }
    public DateOnly? EmploymentEndDate { get; set; }
    public DateOnly? RetentionDeleteAfter { get; set; }
    public bool IsActive { get; set; } = true;
    public DateTimeOffset CreatedAtUtc { get; set; }
    public DateTimeOffset UpdatedAtUtc { get; set; }
}

public sealed class ShiftTemplate
{
    public Guid Id { get; set; }
    public Guid PracticeId { get; set; }
    public string Name { get; set; } = string.Empty;
    public string ColorToken { get; set; } = "sage";
    public TimeOnly StartTimeLocal { get; set; }
    public TimeOnly EndTimeLocal { get; set; }
    public int PlannedBreakMins { get; set; } = 30;
    public bool CountsAsStaffed { get; set; } = true;
    public bool IsActive { get; set; } = true;
    public DateTimeOffset CreatedAtUtc { get; set; }
    public DateTimeOffset UpdatedAtUtc { get; set; }
}

public sealed class ShiftAssignment
{
    public Guid Id { get; set; }
    public Guid PracticeId { get; set; }
    public Guid EmployeeId { get; set; }
    public DateOnly ShiftDate { get; set; }
    public Guid? ShiftTemplateId { get; set; }
    public DateTimeOffset StartUtc { get; set; }
    public DateTimeOffset EndUtc { get; set; }
    public int PlannedBreakMins { get; set; } = 30;
    public string Status { get; set; } = "draft";
    public DateTimeOffset? PublishedAtUtc { get; set; }
    public Guid? PublishedById { get; set; }
    public DateTimeOffset CreatedAtUtc { get; set; }
    public DateTimeOffset UpdatedAtUtc { get; set; }
}

public sealed class LeaveEntitlement
{
    public Guid Id { get; set; }
    public Guid PracticeId { get; set; }
    public Guid EmployeeId { get; set; }
    public int CalendarYear { get; set; }
    public decimal AnnualDays { get; set; }
    public decimal CarryOverDays { get; set; }
    public DateOnly CarryOverExpiresOn { get; set; }
    public bool ProratePartTime { get; set; } = true;
    public DateTimeOffset CreatedAtUtc { get; set; }
    public DateTimeOffset UpdatedAtUtc { get; set; }
}

public sealed class LeaveRequest
{
    public Guid Id { get; set; }
    public Guid PracticeId { get; set; }
    public Guid EmployeeId { get; set; }
    public DateOnly StartDate { get; set; }
    public DateOnly EndDate { get; set; }
    public decimal CalculatedWorkdays { get; set; }
    public string? Label { get; set; }
    public string Status { get; set; } = "pending";
    public Guid? DecidedById { get; set; }
    public DateTimeOffset? DecidedAtUtc { get; set; }
    public string? DecisionReason { get; set; }
    public DateTimeOffset CreatedAtUtc { get; set; }
    public DateTimeOffset UpdatedAtUtc { get; set; }
}

/// <summary>
/// Strictly DSGVO-safe eAU sick-leave record. NEVER add diagnosis, symptom, or ICD-10 columns.
/// </summary>
public sealed class EauAbsence
{
    public Guid Id { get; set; }
    public Guid PracticeId { get; set; }
    public Guid EmployeeId { get; set; }
    public DateOnly StartDate { get; set; }
    public DateOnly EndDate { get; set; }
    public string EauStatus { get; set; } = "reported";
    public bool ManagerNotified { get; set; } = true;
    public DateTimeOffset CreatedAtUtc { get; set; }
    public DateTimeOffset UpdatedAtUtc { get; set; }
}

public sealed class PublicHoliday
{
    public Guid Id { get; set; }
    public Guid PracticeId { get; set; }
    public DateOnly HolidayDate { get; set; }
    public string Name { get; set; } = string.Empty;
    public decimal DayWeight { get; set; } = 1.0m;
    public bool IsStatutory { get; set; } = true;
    public string BundeslandCode { get; set; } = "NW";
    public DateTimeOffset CreatedAtUtc { get; set; }
    public DateTimeOffset UpdatedAtUtc { get; set; }
}

public sealed class GdprRequest
{
    public Guid Id { get; set; }
    public Guid PracticeId { get; set; }
    public Guid? TargetEmployeeId { get; set; }
    public Guid? RequestedById { get; set; }
    public string RequestType { get; set; } = string.Empty;
    public string Status { get; set; } = "completed";
    public string? Reason { get; set; }
    public DateTimeOffset RequestedAtUtc { get; set; }
    public DateTimeOffset? CompletedAtUtc { get; set; }
}

/// <summary>
/// Append-only immutable audit log entry protected by DB trigger and revoked UPDATE/DELETE.
/// </summary>
public sealed class AuditLog
{
    public Guid Id { get; set; }
    public Guid PracticeId { get; set; }
    public DateTimeOffset OccurredAtUtc { get; set; }
    public Guid? ActorEmployeeId { get; set; }
    public string ActorDisplayName { get; set; } = string.Empty;
    public string EntityType { get; set; } = string.Empty;
    public Guid EntityId { get; set; }
    public string Action { get; set; } = string.Empty;
    public string? Reason { get; set; }
    public string? BeforeJson { get; set; }
    public string AfterJson { get; set; } = "{}";
}

public sealed class EmployeeLeaveBalanceView
{
    public Guid PracticeId { get; set; }
    public Guid EmployeeId { get; set; }
    public int CalendarYear { get; set; }
    public decimal AnnualDays { get; set; }
    public decimal CarryOverDays { get; set; }
    public DateOnly CarryOverExpiresOn { get; set; }
    public decimal TakenDays { get; set; }
    public decimal PlannedDays { get; set; }
    public decimal RemainingDays { get; set; }
}
