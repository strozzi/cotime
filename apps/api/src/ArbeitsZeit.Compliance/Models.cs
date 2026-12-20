namespace ArbeitsZeit.Compliance;

public enum AlertSeverity
{
    Blue,  // Informational / proactive reminder
    Amber, // Soft limit / warning
    Red    // Statutory violation (ArbZG / JArbSchG)
}

public sealed record ComplianceAlert(
    string Code,
    AlertSeverity Severity,
    string MessageDe,
    DateOnly? Date = null
);

public sealed record ShiftWindow(
    DateOnly ShiftDate,
    DateTimeOffset StartUtc,
    DateTimeOffset EndUtc,
    int PlannedBreakMinutes,
    bool IsUnder18 = false,
    bool IsSplitShift = false
);

public sealed record HolidayOverride(
    DateOnly Date,
    string Name,
    decimal DayWeight // 1.0 = full holiday, 0.5 = half-day (e.g. 24.12 / 31.12)
);

public sealed record VacationLedgerResult(
    decimal AnnualDays,
    decimal EffectiveCarryOverDays,
    decimal TakenDays,
    decimal PlannedDays,
    decimal RemainingDays,
    bool CarryOverExpired
);
