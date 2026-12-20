using ArbeitsZeit.Compliance;
using Xunit;

namespace ArbeitsZeit.Compliance.Tests;

public sealed class ArbZgRuleEngineTests
{
    [Theory]
    [InlineData(5.5, 0, false, false, null)]
    [InlineData(6.0, 0, false, false, "ARBZG_BREAK_REMINDER_5H45")]
    [InlineData(6.5, 0, false, false, "ARBZG_BREAK_TOO_SHORT")]
    [InlineData(6.5, 30, false, false, null)]
    [InlineData(8.5, 30, false, false, "ARBZG_SOFT_DAILY_LIMIT")]
    [InlineData(9.5, 30, false, false, "ARBZG_BREAK_TOO_SHORT")]
    [InlineData(9.5, 45, false, false, "ARBZG_SOFT_DAILY_LIMIT")]
    [InlineData(10.5, 45, false, false, "ARBZG_MAX_DAILY_HOURS")]
    [InlineData(8.5, 60, true, false, "JARBSCHG_MAX_DAILY_HOURS")]
    [InlineData(5.0, 0, true, false, "JARBSCHG_BREAK_TOO_SHORT")]
    [InlineData(6.5, 30, true, false, "JARBSCHG_BREAK_TOO_SHORT")]
    [InlineData(6.5, 60, true, false, null)]
    public void EvaluateDailyShift_Boundaries(
        double netHours,
        int breakMins,
        bool isUnder18,
        bool isSplitShift,
        string? expectedCode)
    {
        var start = new DateTimeOffset(2026, 6, 8, 6, 0, 0, TimeSpan.Zero);
        var grossHours = netHours + (breakMins / 60.0);
        var shift = new ShiftWindow(
            new DateOnly(2026, 6, 8),
            start,
            start.AddHours(grossHours),
            breakMins,
            isUnder18,
            isSplitShift);

        var alerts = ArbZgRuleEngine.EvaluateDailyShift(shift);

        if (expectedCode is null)
            Assert.Empty(alerts);
        else
            Assert.Contains(alerts, a => a.Code == expectedCode);
    }

    [Fact]
    public void EvaluateDailyShift_FlagsShortSplitBreakBlock_AndLongBreak()
    {
        var start = new DateTimeOffset(2026, 6, 8, 6, 0, 0, TimeSpan.Zero);
        var shift = new ShiftWindow(
            new DateOnly(2026, 6, 8),
            start,
            start.AddHours(9.5), // 7.75h net + 105m break
            PlannedBreakMinutes: 105,
            IsUnder18: false,
            IsSplitShift: false);

        var alerts = ArbZgRuleEngine.EvaluateDailyShift(shift, breakBlocksMinutes: [10, 95]);

        Assert.Contains(alerts, a => a.Code == "ARBZG_BREAK_BLOCK_TOO_SHORT");
        Assert.Contains(alerts, a => a.Code == "BREAK_TOO_LONG");
    }

    [Fact]
    public void EvaluateRestBetweenShifts_HandlesEuropeBerlinSpringDstTransition()
    {
        // 2026-03-29 Europe/Berlin springs forward (CET UTC+1 -> CEST UTC+2) at 02:00 local (01:00 UTC).
        // Shift ends Sat 2026-03-28 21:00 CET = 20:00 UTC.
        // Next shift starts Sun 2026-03-29 07:30 CEST = 05:30 UTC -> ONLY 9.5h actual UTC rest!
        var prevEndUtc = new DateTimeOffset(2026, 3, 28, 20, 0, 0, TimeSpan.Zero);
        var nextStartUtc = new DateTimeOffset(2026, 3, 29, 5, 30, 0, TimeSpan.Zero);

        var alert = ArbZgRuleEngine.EvaluateRestBetweenShifts(prevEndUtc, nextStartUtc, new DateOnly(2026, 3, 29));

        Assert.NotNull(alert);
        Assert.Equal("ARBZG_REST_UNDER_11H", alert.Code);
        Assert.Equal(AlertSeverity.Red, alert.Severity);
    }

    [Fact]
    public void EvaluateRestBetweenShifts_HandlesEuropeBerlinAutumnDstTransition()
    {
        // 2026-10-25 Europe/Berlin falls back (CEST UTC+2 -> CET UTC+1).
        // Shift ends Sat 2026-10-24 22:00 CEST = 20:00 UTC.
        // Next shift starts Sun 2026-10-25 07:30 CET = 06:30 UTC -> 10.5h actual UTC rest (still < 11h!)
        var prevEndUtc = new DateTimeOffset(2026, 10, 24, 20, 0, 0, TimeSpan.Zero);
        var nextStartUtc = new DateTimeOffset(2026, 10, 25, 6, 30, 0, TimeSpan.Zero);

        var alertUnder = ArbZgRuleEngine.EvaluateRestBetweenShifts(prevEndUtc, nextStartUtc, new DateOnly(2026, 10, 25));
        Assert.NotNull(alertUnder);

        // Next shift starts Sun 2026-10-25 08:00 CET = 07:00 UTC -> exactly 11.0h actual UTC rest (compliant!)
        var compliantStartUtc = new DateTimeOffset(2026, 10, 25, 7, 0, 0, TimeSpan.Zero);
        var alertOk = ArbZgRuleEngine.EvaluateRestBetweenShifts(prevEndUtc, compliantStartUtc, new DateOnly(2026, 10, 25));
        Assert.Null(alertOk);
    }

    [Theory]
    [InlineData(475, 556, "MINIJOB_CAP_85", AlertSeverity.Amber)]
    [InlineData(530, 556, "MINIJOB_CAP_95", AlertSeverity.Red)]
    [InlineData(400, 556, null, AlertSeverity.Blue)]
    public void EvaluateMinijobMonthlyCap_Thresholds(
        decimal projected,
        decimal cap,
        string? expectedCode,
        AlertSeverity expectedSeverity)
    {
        var alert = ArbZgRuleEngine.EvaluateMinijobMonthlyCap(projected, cap);
        if (expectedCode is null)
        {
            Assert.Null(alert);
        }
        else
        {
            Assert.NotNull(alert);
            Assert.Equal(expectedCode, alert.Code);
            Assert.Equal(expectedSeverity, alert.Severity);
        }
    }

    [Fact]
    public void EvaluateRolling24WeekAverage_AndCoverage()
    {
        Assert.Null(ArbZgRuleEngine.EvaluateRolling24WeekAverage(960m, 120));
        Assert.Equal("ARBZG_24W_AVG_EXCEEDED", ArbZgRuleEngine.EvaluateRolling24WeekAverage(961m, 120)?.Code);
        Assert.Null(ArbZgRuleEngine.EvaluateDailyCoverage(new DateOnly(2026, 6, 8), 4, 4));
        Assert.Equal("UNDERSTAFFED_COVERAGE", ArbZgRuleEngine.EvaluateDailyCoverage(new DateOnly(2026, 6, 8), 3, 4)?.Code);
    }
}
