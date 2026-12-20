import type {
  AuditEntry,
  ClockSession,
  LeaveBalance,
  LeaveRequest,
  PracticeDataAdapter,
  PracticeSummary,
  StaffMember,
  WeeklyShiftsMap,
} from "./types";

export const PRACTICE_ID = "7d2f18a0-4c91-4d8e-a12b-3e9c8f4b2101";

/**
 * Backend-agnostic mock data adapter.
 * Swap this module for a REST/Supabase/Firebase/NestJS adapter without touching UI components.
 */
export const mockPracticeAdapter: PracticeDataAdapter = {
  getPracticeSummary(): PracticeSummary {
    return {
      practiceId: PRACTICE_ID,
      practiceName: "Praxis am Lindenpark",
      locationName: "Praxis Mitte",
      bundesland: "Nordrhein-Westfalen (NRW)",
      managerName: "Dr. Sabine Weber",
      managerRole: "Praxisleitung",
    };
  },

  getInitialStaff(): StaffMember[] {
    return [
      {
        id: "staff-lena",
        practiceId: PRACTICE_ID,
        name: "Lena Hoffmann",
        firstName: "Lena",
        initials: "LH",
        avatarTone: "sage",
        roleLabel: "Vollzeit MFA (Leitung)",
        employeeType: "VOLLZEIT_MFA",
        weeklyTargetHours: 38.5,
        monthlyHoursWorked: 124.5,
        liveStatus: "working",
        todayShiftLabel: "07:30 – 16:00",
        workedMinutesToday: 258,
        breakMinutesToday: 0,
        clockInUtc: "2026-12-19T06:32:00.000Z",
      },
      {
        id: "staff-mia",
        practiceId: PRACTICE_ID,
        name: "Mia Keller",
        firstName: "Mia",
        initials: "MK",
        avatarTone: "peach",
        roleLabel: "Vollzeit MFA",
        employeeType: "VOLLZEIT_MFA",
        weeklyTargetHours: 38.5,
        monthlyHoursWorked: 118.0,
        liveStatus: "working",
        todayShiftLabel: "07:30 – 16:00",
        workedMinutesToday: 330,
        breakMinutesToday: 0,
        clockInUtc: "2026-12-19T06:30:00.000Z",
      },
      {
        id: "staff-sarah",
        practiceId: PRACTICE_ID,
        name: "Sarah Brandt",
        firstName: "Sarah",
        initials: "SB",
        avatarTone: "mist",
        roleLabel: "Teilzeit MFA",
        employeeType: "TEILZEIT_MFA",
        weeklyTargetHours: 25,
        monthlyHoursWorked: 78.5,
        liveStatus: "on_break",
        todayShiftLabel: "08:00 – 14:30",
        workedMinutesToday: 215,
        breakMinutesToday: 20,
        clockInUtc: "2026-12-19T07:00:00.000Z",
      },
      {
        id: "staff-hannah",
        practiceId: PRACTICE_ID,
        name: "Hannah Neumann",
        firstName: "Hannah",
        initials: "HN",
        avatarTone: "rose",
        roleLabel: "Minijob",
        employeeType: "MINIJOB",
        weeklyTargetHours: 10,
        monthlyHoursWorked: 29.5,
        minijobEarnedEur: 478,
        liveStatus: "scheduled",
        todayShiftLabel: "Kommt 13:00",
        workedMinutesToday: 0,
        breakMinutesToday: 0,
      },
      {
        id: "staff-sophie",
        practiceId: PRACTICE_ID,
        name: "Sophie Richter",
        firstName: "Sophie",
        initials: "SR",
        avatarTone: "sand",
        roleLabel: "Auszubildende (<18 J.)",
        employeeType: "AZUBI_U18",
        weeklyTargetHours: 38.5,
        monthlyHoursWorked: 112.0,
        liveStatus: "working",
        todayShiftLabel: "08:00 – 16:00",
        workedMinutesToday: 220,
        breakMinutesToday: 30,
        clockInUtc: "2026-12-19T07:00:00.000Z",
      },
    ];
  },

  getInitialClockSession(staffId: string): ClockSession {
    return {
      practiceId: PRACTICE_ID,
      staffId,
      status: "working",
      clockInUtc: "2026-12-19T06:32:00.000Z",
      breakStartUtc: null,
      accumulatedWorkSeconds: 4 * 3600 + 18 * 60, // 04:18
      accumulatedBreakSeconds: 0,
      plannedShiftTitle: "Frühdienst",
      plannedStartBerlin: "07:30",
      plannedEndBerlin: "16:00",
      plannedBreakMinutes: 30,
      nextShiftLabel: "Freitag, 20. Dez · 07:30",
    };
  },

  getInitialWeeklyShifts(): WeeklyShiftsMap {
    return {
      "staff-lena": { mo: "frueh", di: "frueh", mi: "frueh", do: "spaet", fr: "frueh" },
      "staff-mia": { mo: "spaet", di: "frueh", mi: "spaet", do: "frueh", fr: "spaet" },
      "staff-sarah": { mo: "frueh", di: "spaet", mi: "urlaub", do: "urlaub", fr: "urlaub" },
      "staff-hannah": { mo: "spaet", di: "spaet", mi: "frueh", do: "frei", fr: "frueh" },
      "staff-sophie": { mo: "berufsschule", di: "berufsschule", mi: "frueh", do: "frueh", fr: "berufsschule" },
    };
  },

  getInitialLeaveBalance(staffId: string): LeaveBalance {
    return {
      practiceId: PRACTICE_ID,
      staffId,
      year: 2026,
      annualDays: 30,
      carryOverDays: 2,
      takenDays: 12,
      plannedDays: 4,
      remainingDays: 14,
    };
  },

  getInitialLeaveRequests(): LeaveRequest[] {
    return [
      {
        id: "req-1",
        practiceId: PRACTICE_ID,
        staffId: "staff-lena",
        staffName: "Lena Hoffmann",
        category: "urlaub",
        startDateIso: "2026-12-28",
        endDateIso: "2026-12-30",
        workDays: 3,
        label: "Winterurlaub",
        status: "pending",
        hasOverlapWarning: true,
      },
      {
        id: "req-2",
        practiceId: PRACTICE_ID,
        staffId: "staff-lena",
        staffName: "Lena Hoffmann",
        category: "urlaub",
        startDateIso: "2026-10-14",
        endDateIso: "2026-10-18",
        workDays: 5,
        label: "Herbsturlaub",
        status: "approved",
      },
      {
        id: "req-3",
        practiceId: PRACTICE_ID,
        staffId: "staff-sarah",
        staffName: "Sarah Brandt",
        category: "urlaub",
        startDateIso: "2026-12-18",
        endDateIso: "2026-12-20",
        workDays: 3,
        label: "Familientage",
        status: "approved",
      },
    ];
  },

  getInitialAuditLog(): AuditEntry[] {
    return [
      {
        id: "aud-1",
        practiceId: PRACTICE_ID,
        timestampUtc: "2026-12-18T16:15:00.000Z",
        actorName: "Lena Hoffmann",
        targetStaffName: "Lena Hoffmann",
        summary: "Ausstempeln korrigiert: 16:05 Uhr",
        reason: "Patientenübergabe an Empfang, Stempeln vergessen",
        approvedBy: "Dr. Sabine Weber",
      },
      {
        id: "aud-2",
        practiceId: PRACTICE_ID,
        timestampUtc: "2026-12-17T12:40:00.000Z",
        actorName: "Dr. Sabine Weber",
        targetStaffName: "Mia Keller",
        summary: "Pause nachgetragen: 30 Min (12:00–12:30)",
        reason: "Gemeinsame Mittagspause im Pausenraum",
        approvedBy: "Dr. Sabine Weber",
      },
    ];
  },
};
