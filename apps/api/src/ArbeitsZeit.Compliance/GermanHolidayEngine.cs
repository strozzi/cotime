namespace ArbeitsZeit.Compliance;

/// <summary>
/// Pure German statutory holiday calculator supporting all 16 Bundesländer (default: NRW / "NW")
/// using the Gregorian Computus Easter algorithm, plus practice overrides (e.g., 24.12 / 31.12 = 0.5).
/// </summary>
public static class GermanHolidayEngine
{
    public static readonly IReadOnlySet<string> ValidBundeslaender = new HashSet<string>(StringComparer.OrdinalIgnoreCase)
    {
        "BW", "BY", "BE", "BB", "HB", "HH", "HE", "MV",
        "NI", "NW", "RP", "SL", "SN", "ST", "SH", "TH"
    };

    /// <summary>
    /// Computes Easter Sunday for the given Gregorian year (Anonymous Gregorian / Meeus algorithm).
    /// </summary>
    public static DateOnly ComputeEasterSunday(int year)
    {
        var a = year % 19;
        var b = year / 100;
        var c = year % 100;
        var d = b / 4;
        var e = b % 4;
        var f = (b + 8) / 25;
        var g = (b - f + 1) / 3;
        var h = (19 * a + b - d - g + 15) % 30;
        var i = c / 4;
        var k = c % 4;
        var l = (32 + 2 * e + 2 * i - h - k) % 7;
        var m = (a + 11 * h + 22 * l) / 451;
        var month = (h + l - 7 * m + 114) / 31;
        var day = ((h + l - 7 * m + 114) % 31) + 1;
        return new DateOnly(year, month, day);
    }

    public static IReadOnlyDictionary<DateOnly, HolidayOverride> GetStatutoryHolidays(int year, string bundeslandCode = "NW")
    {
        var code = bundeslandCode.Trim().ToUpperInvariant();
        if (!ValidBundeslaender.Contains(code))
            throw new ArgumentException($"Unsupported Bundesland code: '{bundeslandCode}'.", nameof(bundeslandCode));

        var easter = ComputeEasterSunday(year);
        var holidays = new Dictionary<DateOnly, HolidayOverride>();

        void Add(DateOnly date, string name) => holidays[date] = new HolidayOverride(date, name, 1.0m);

        // Nationwide statutory holidays (9 days)
        Add(new DateOnly(year, 1, 1), "Neujahr");
        Add(easter.AddDays(-2), "Karfreitag");
        Add(easter.AddDays(1), "Ostermontag");
        Add(new DateOnly(year, 5, 1), "Tag der Arbeit");
        Add(easter.AddDays(39), "Christi Himmelfahrt");
        Add(easter.AddDays(50), "Pfingstmontag");
        Add(new DateOnly(year, 10, 3), "Tag der Deutschen Einheit");
        Add(new DateOnly(year, 12, 25), "1. Weihnachtstag");
        Add(new DateOnly(year, 12, 26), "2. Weihnachtstag");

        // Regional statutory holidays
        if (code is "BW" or "BY" or "ST")
            Add(new DateOnly(year, 1, 6), "Heilige Drei Könige");

        if (code is "BE" or "MV")
            Add(new DateOnly(year, 3, 8), "Internationaler Frauentag");

        if (code is "BB")
            Add(easter, "Ostersonntag");

        if (code is "BB")
            Add(easter.AddDays(49), "Pfingstsonntag");

        // Fronleichnam (NRW = NW)
        if (code is "BW" or "BY" or "HE" or "NW" or "RP" or "SL")
            Add(easter.AddDays(60), "Fronleichnam");

        if (code is "SL")
            Add(new DateOnly(year, 8, 15), "Mariä Himmelfahrt");

        if (code is "TH")
            Add(new DateOnly(year, 9, 20), "Weltkindertag");

        if (code is "BB" or "HB" or "HH" or "MV" or "NI" or "SH" or "SN" or "ST" or "TH")
            Add(new DateOnly(year, 10, 31), "Reformationstag");

        // Allerheiligen (NRW = NW)
        if (code is "BW" or "BY" or "NW" or "RP" or "SL")
            Add(new DateOnly(year, 11, 1), "Allerheiligen");

        if (code is "SN")
        {
            // Buß- und Bettag: Wednesday before Nov 23
            var nov23 = new DateOnly(year, 11, 23);
            var daysBack = ((int)nov23.DayOfWeek - (int)DayOfWeek.Wednesday + 7) % 7;
            if (daysBack == 0) daysBack = 7;
            Add(nov23.AddDays(-daysBack), "Buß- und Bettag");
        }

        return holidays;
    }

    public static IReadOnlyDictionary<DateOnly, HolidayOverride> MergeWithOverrides(
        int year,
        string bundeslandCode,
        IEnumerable<HolidayOverride>? practiceOverrides)
    {
        var merged = new Dictionary<DateOnly, HolidayOverride>(GetStatutoryHolidays(year, bundeslandCode));
        if (practiceOverrides is not null)
        {
            foreach (var ov in practiceOverrides)
            {
                if (ov.Date.Year == year)
                {
                    merged[ov.Date] = ov;
                }
            }
        }
        return merged;
    }
}
