namespace ArbeitsZeit.Compliance;

/// <summary>
/// Pure German labor law rule engine implementing ArbZG §3–§5, JArbSchG (<18y),
/// Minijob 556 EUR cap guardrails, and daily staffing coverage validation.
/// Zero database/HTTP/framework dependencies.
/// </summary>
public static class ArbZgRuleEngine
{
    public const decimal SoftDailyLimitHours = 8.0m;
    public const decimal HardDailyLimitHours = 10.0m;
    public const decimal MinorHardDailyLimitHours = 8.0m;
    public const decimal Rolling24WeekDailyAverageCap = 8.0m;
    public const decimal MinRestHours = 11.0m;
    public const int MaxNormalBreakMinutes = 90;
    public const int MinimumSplitBreakBlockMinutes = 15;
    public const decimal MinijobMonthlyCapEur = 556.00m;

    private static readonly TimeZoneInfo BerlinTz = ResolveBerlinTimeZone();

    public static DateTimeOffset ToBerlinLocal(DateTimeOffset utcInstant) =>
        TimeZoneInfo.ConvertTime(utcInstant.ToUniversalTime(), BerlinTz);

    /// <summary>
    /// Validates a single shift against ArbZG §3 (max daily hours) and §4 (required breaks),
    /// applying stricter JArbSchG limits for Azubis under 18.
    /// </summary>
    public static IReadOnlyList<ComplianceAlert> EvaluateDailyShift(
        ShiftWindow shift,
        IReadOnlyList<int>? breakBlocksMinutes = null)
    {
        if (shift.EndUtc <= shift.StartUtc)
            throw new ArgumentException("Shift EndUtc must be strictly after StartUtc.", nameof(shift));

        var alerts = new List<ComplianceAlert>();
        var grossHours = (decimal)(shift.EndUtc - shift.StartUtc).TotalHours;
        var netHours = Math.Max(0m, grossHours - (shift.PlannedBreakMinutes / 60m));

        // §3 Max daily hours
        if (shift.IsUnder18)
        {
            if (netHours > MinorHardDailyLimitHours)
            {
                alerts.Add(new ComplianceAlert(
                    "JARBSCHG_MAX_DAILY_HOURS",
                    AlertSeverity.Red,
                    $"Azubi <18 J.: Geplante Netto-Arbeitszeit ({netHours:0.##} h) überschreitet das gesetzliche Limit von 8,0 h (JArbSchG).",
                    shift.ShiftDate));
            }
        }
        else
        {
            if (netHours > HardDailyLimitHours)
            {
                alerts.Add(new ComplianceAlert(
                    "ARBZG_MAX_DAILY_HOURS",
                    AlertSeverity.Red,
                    $"Geplante Netto-Arbeitszeit ({netHours:0.##} h) überschreitet die gesetzliche Höchstdauer von 10,0 h (ArbZG §3).",
                    shift.ShiftDate));
            }
            else if (netHours > SoftDailyLimitHours)
            {
                alerts.Add(new ComplianceAlert(
                    "ARBZG_SOFT_DAILY_LIMIT",
                    AlertSeverity.Amber,
                    $"Tagesarbeitszeit ({netHours:0.##} h) liegt über 8,0 h – Ausgleich innerhalb von 24 Wochen beachten (ArbZG §3).",
                    shift.ShiftDate));
            }
        }

        // §4 Breaks
        var requiredBreakMins = GetRequiredBreakMinutes(netHours, shift.IsUnder18);
        if (shift.PlannedBreakMinutes < requiredBreakMins)
        {
            alerts.Add(new ComplianceAlert(
                shift.IsUnder18 ? "JARBSCHG_BREAK_TOO_SHORT" : "ARBZG_BREAK_TOO_SHORT",
                AlertSeverity.Red,
                $"Pausenzeit ({shift.PlannedBreakMinutes} Min.) unterschreitet das gesetzliche Minimum von {requiredBreakMins} Min.",
                shift.ShiftDate));
        }
        else if (!shift.IsUnder18 && netHours >= 5.75m && netHours <= 6.0m && shift.PlannedBreakMinutes < 30)
        {
            alerts.Add(new ComplianceAlert(
                "ARBZG_BREAK_REMINDER_5H45",
                AlertSeverity.Blue,
                "Hinweis: Nach 5 Std. 45 Min. empfiehlt sich eine Pause von mindestens 30 Min. (ArbZG §4).",
                shift.ShiftDate));
        }

        if (breakBlocksMinutes is { Count: > 0 } && breakBlocksMinutes.Any(b => b < MinimumSplitBreakBlockMinutes))
        {
            alerts.Add(new ComplianceAlert(
                "ARBZG_BREAK_BLOCK_TOO_SHORT",
                AlertSeverity.Amber,
                $"Aufgeteilte Pausenblöcke müssen jeweils mindestens {MinimumSplitBreakBlockMinutes} Min. dauern (ArbZG §4).",
                shift.ShiftDate));
        }

        if (!shift.IsSplitShift && shift.PlannedBreakMinutes > MaxNormalBreakMinutes)
        {
            alerts.Add(new ComplianceAlert(
                "BREAK_TOO_LONG",
                AlertSeverity.Amber,
                $"Pause ({shift.PlannedBreakMinutes} Min.) ist länger als 90 Min. – bitte prüfen, ob ein Teildienst vorliegt.",
                shift.ShiftDate));
        }

        return alerts;
    }

    public static int GetRequiredBreakMinutes(decimal netHours, bool isUnder18)
    {
        if (isUnder18)
        {
            if (netHours > 6.0m) return 60;
            if (netHours > 4.5m) return 30;
            return 0;
        }

        if (netHours > 9.0m) return 45;
        if (netHours > 6.0m) return 30;
        return 0;
    }

    /// <summary>
    /// Validates ArbZG §5 mandatory 11.0h uninterrupted rest between two consecutive shifts (UTC, DST-safe).
    /// </summary>
    public static ComplianceAlert? EvaluateRestBetweenShifts(
        DateTimeOffset previousShiftEndUtc,
        DateTimeOffset nextShiftStartUtc,
        DateOnly nextShiftDate)
    {
        var restHours = (decimal)(nextShiftStartUtc.ToUniversalTime() - previousShiftEndUtc.ToUniversalTime()).TotalHours;
        if (restHours < MinRestHours)
        {
            return new ComplianceAlert(
                "ARBZG_REST_UNDER_11H",
                AlertSeverity.Red,
                $"Ruhezeit ({restHours:0.##} h) unterschreitet das gesetzliche Minimum von 11,0 h (ArbZG §5).",
                nextShiftDate);
        }

        return null;
    }

    /// <summary>
    /// Validates the 24-week rolling average daily working time (must be ≤ 8.0h/workday).
    /// </summary>
    public static ComplianceAlert? EvaluateRolling24WeekAverage(decimal totalNetHoursIn24Weeks, int workdaysCount)
    {
        if (workdaysCount <= 0) return null;
        var avg = totalNetHoursIn24Weeks / workdaysCount;
        if (avg > Rolling24WeekDailyAverageCap)
        {
            return new ComplianceAlert(
                "ARBZG_24W_AVG_EXCEEDED",
                AlertSeverity.Red,
                $"24-Wochen-Durchschnitt ({avg:0.00} h/Tag) überschreitet 8,0 h/Tag (ArbZG §3).");
        }
        return null;
    }

    /// <summary>
    /// Checks daily staffed count against practice minimum staffing coverage.
    /// </summary>
    public static ComplianceAlert? EvaluateDailyCoverage(DateOnly date, int staffedCount, int minDailyStaffing)
    {
        if (staffedCount < minDailyStaffing)
        {
            return new ComplianceAlert(
                "UNDERSTAFFED_COVERAGE",
                AlertSeverity.Amber,
                $"Unterbesetzung am {date:dd.MM.yyyy}: {staffedCount}/{minDailyStaffing} Mitarbeitende eingeplant.",
                date);
        }
        return null;
    }

    /// <summary>
    /// Minijob 556 €/month guardrail (Amber at 85%, Red at ≥95%).
    /// </summary>
    public static ComplianceAlert? EvaluateMinijobMonthlyCap(decimal projectedEur, decimal monthlyCapEur = MinijobMonthlyCapEur)
    {
        if (monthlyCapEur <= 0) return null;
        var ratio = projectedEur / monthlyCapEur;

        if (ratio >= 0.95m)
        {
            return new ComplianceAlert(
                "MINIJOB_CAP_95",
                AlertSeverity.Red,
                $"Minijob-Grenze kritisch ({projectedEur:0.00} € / {monthlyCapEur:0.00} €, {ratio * 100:0}%).");
        }
        if (ratio >= 0.85m)
        {
            return new ComplianceAlert(
                "MINIJOB_CAP_85",
                AlertSeverity.Amber,
                $"Minijob-Grenze bald erreicht ({projectedEur:0.00} € / {monthlyCapEur:0.00} €, {ratio * 100:0}%).");
        }
        return null;
    }

    private static TimeZoneInfo ResolveBerlinTimeZone()
    {
        try
        {
            return TimeZoneInfo.FindSystemTimeZoneById("Europe/Berlin");
        }
        catch (TimeZoneNotFoundException)
        {
            return TimeZoneInfo.FindSystemTimeZoneById("W. Europe Standard Time");
        }
    }
}
