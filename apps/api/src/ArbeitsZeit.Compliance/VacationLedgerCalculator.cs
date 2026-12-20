namespace ArbeitsZeit.Compliance;

/// <summary>
/// Pure BUrIG vacation workday counter and ledger calculator.
/// Automatically excludes weekends and statutory/practice holidays (supports 0.5-day overrides like 24.12 / 31.12).
/// </summary>
public static class VacationLedgerCalculator
{
    public static decimal CountVacationWorkdays(
        DateOnly startDate,
        DateOnly endDate,
        string bundeslandCode = "NW",
        IEnumerable<HolidayOverride>? practiceOverrides = null)
    {
        if (endDate < startDate)
            throw new ArgumentException("endDate must be on or after startDate.");

        var overridesList = practiceOverrides?.ToList() ?? [];
        var holidayCache = new Dictionary<int, IReadOnlyDictionary<DateOnly, HolidayOverride>>();
        decimal total = 0m;

        for (var date = startDate; date <= endDate; date = date.AddDays(1))
        {
            if (date.DayOfWeek is DayOfWeek.Saturday or DayOfWeek.Sunday)
                continue;

            if (!holidayCache.TryGetValue(date.Year, out var yearHolidays))
            {
                yearHolidays = GermanHolidayEngine.MergeWithOverrides(date.Year, bundeslandCode, overridesList);
                holidayCache[date.Year] = yearHolidays;
            }

            if (yearHolidays.TryGetValue(date, out var holiday))
            {
                total += Math.Max(0m, 1.0m - holiday.DayWeight);
            }
            else
            {
                total += 1.0m;
            }
        }

        return total;
    }

    public static decimal CalculateProratedAnnualDays(decimal fullTimeAnnualDays, decimal workdaysPerWeek, decimal fullTimeWorkdaysPerWeek = 5.0m)
    {
        if (fullTimeWorkdaysPerWeek <= 0)
            throw new ArgumentException("fullTimeWorkdaysPerWeek must be positive.", nameof(fullTimeWorkdaysPerWeek));

        var raw = fullTimeAnnualDays * (workdaysPerWeek / fullTimeWorkdaysPerWeek);
        // Round to nearest 0.5 day per German practice convention
        return Math.Round(raw * 2m, MidpointRounding.AwayFromZero) / 2m;
    }

    public static VacationLedgerResult CalculateLedger(
        decimal annualDays,
        decimal carryOverDays,
        DateOnly carryOverExpiresOn,
        decimal takenDays,
        decimal plannedDays,
        DateOnly asOfDate)
    {
        var carryOverExpired = asOfDate > carryOverExpiresOn;
        var effectiveCarryOver = carryOverExpired ? 0m : carryOverDays;
        var remaining = annualDays + effectiveCarryOver - takenDays - plannedDays;

        return new VacationLedgerResult(
            AnnualDays: annualDays,
            EffectiveCarryOverDays: effectiveCarryOver,
            TakenDays: takenDays,
            PlannedDays: plannedDays,
            RemainingDays: remaining,
            CarryOverExpired: carryOverExpired
        );
    }
}
