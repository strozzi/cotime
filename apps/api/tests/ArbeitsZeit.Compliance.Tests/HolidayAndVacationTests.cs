using ArbeitsZeit.Compliance;
using Xunit;

namespace ArbeitsZeit.Compliance.Tests;

public sealed class HolidayAndVacationTests
{
    [Fact]
    public void NrwStatutoryHolidays_2026And2027_MatchOfficialDates()
    {
        var nrw2026 = GermanHolidayEngine.GetStatutoryHolidays(2026, "NW");
        Assert.Equal(11, nrw2026.Count);
        Assert.Contains(new DateOnly(2026, 4, 3), nrw2026.Keys);  // Karfreitag
        Assert.Contains(new DateOnly(2026, 4, 6), nrw2026.Keys);  // Ostermontag
        Assert.Contains(new DateOnly(2026, 5, 14), nrw2026.Keys); // Christi Himmelfahrt
        Assert.Contains(new DateOnly(2026, 5, 25), nrw2026.Keys); // Pfingstmontag
        Assert.Contains(new DateOnly(2026, 6, 4), nrw2026.Keys);  // Fronleichnam (NRW)
        Assert.Contains(new DateOnly(2026, 11, 1), nrw2026.Keys); // Allerheiligen (NRW)

        var nrw2027 = GermanHolidayEngine.GetStatutoryHolidays(2027, "NW");
        Assert.Equal(11, nrw2027.Count);
        Assert.Contains(new DateOnly(2027, 5, 27), nrw2027.Keys); // Fronleichnam (NRW)
    }

    [Theory]
    [InlineData("BY", 12)] // includes Heilige Drei Könige, Fronleichnam, Allerheiligen
    [InlineData("BE", 10)] // includes Frauentag
    [InlineData("SN", 11)] // includes Reformationstag, Buß- und Bettag
    [InlineData("NW", 11)]
    public void GetStatutoryHolidays_SupportsAllBundeslaender(string code, int expectedCount)
    {
        var holidays = GermanHolidayEngine.GetStatutoryHolidays(2026, code);
        Assert.Equal(expectedCount, holidays.Count);
    }

    [Fact]
    public void CountVacationWorkdays_ExcludesWeekendsNrwHolidaysAndHalfDays()
    {
        var overrides = new[]
        {
            new HolidayOverride(new DateOnly(2026, 12, 24), "Heiligabend", 0.5m),
            new HolidayOverride(new DateOnly(2026, 12, 31), "Silvester", 0.5m)
        };

        // Week of Fronleichnam 2026 (Mon 01.06 -> Fri 05.06): Thu 04.06 is holiday -> 4 workdays
        var fronleichnamWeek = VacationLedgerCalculator.CountVacationWorkdays(
            new DateOnly(2026, 6, 1),
            new DateOnly(2026, 6, 5),
            "NW",
            overrides);
        Assert.Equal(4.0m, fronleichnamWeek);

        // Christmas / New Year range (Thu 24.12.2026 -> Fri 01.01.2027):
        // 24.12 = 0.5, 25.12 = 0, 26-27 = weekend, 28-30 = 3.0, 31.12 = 0.5, 01.01 = 0 => 4.0 days
        var yearEnd = VacationLedgerCalculator.CountVacationWorkdays(
            new DateOnly(2026, 12, 24),
            new DateOnly(2027, 1, 1),
            "NW",
            overrides);
        Assert.Equal(4.0m, yearEnd);
    }

    [Theory]
    [InlineData(2026, 3, 31, 4.0, 29.0, false)] // On expiry date: carry-over still valid
    [InlineData(2026, 4, 1, 0.0, 25.0, true)]   // Day after 31 March: carry-over expired
    public void CalculateLedger_CarryOverExpiresOnMarch31Boundary(
        int year,
        int month,
        int day,
        decimal expectedCarryOver,
        decimal expectedRemaining,
        bool expectedExpired)
    {
        var result = VacationLedgerCalculator.CalculateLedger(
            annualDays: 30.0m,
            carryOverDays: 4.0m,
            carryOverExpiresOn: new DateOnly(2026, 3, 31),
            takenDays: 3.0m,
            plannedDays: 2.0m,
            asOfDate: new DateOnly(year, month, day));

        Assert.Equal(expectedCarryOver, result.EffectiveCarryOverDays);
        Assert.Equal(expectedRemaining, result.RemainingDays);
        Assert.Equal(expectedExpired, result.CarryOverExpired);
    }

    [Fact]
    public void CalculateProratedAnnualDays_PartTime3Days()
    {
        Assert.Equal(18.0m, VacationLedgerCalculator.CalculateProratedAnnualDays(30.0m, 3.0m));
        Assert.Equal(24.0m, VacationLedgerCalculator.CalculateProratedAnnualDays(30.0m, 4.0m));
    }
}
