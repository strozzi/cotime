export type UserRoleView = "staff" | "manager";

export type NavTab = "overview" | "clock" | "shifts" | "vacation" | "reports";

export type EmployeeTypeCode =
  | "VOLLZEIT_MFA"
  | "TEILZEIT_MFA"
  | "MINIJOB"
  | "AZUBI_U18"
  | "ARZT";

export type LiveStatus = "working" | "on_break" | "scheduled" | "off" | "vacation";

export type ShiftCode = "frueh" | "spaet" | "urlaub" | "berufsschule" | "frei";

export type DayKey = "mo" | "di" | "mi" | "do" | "fr";

export interface PracticeSummary {
  practiceId: string;
  practiceName: string;
  locationName: string;
  bundesland: string;
  managerName: string;
  managerRole: string;
}

export interface StaffMember {
  id: string;
  practiceId: string;
  name: string;
  firstName: string;
  initials: string;
  avatarTone: "sage" | "peach" | "mist" | "sand" | "rose";
  roleLabel: string;
  employeeType: EmployeeTypeCode;
  weeklyTargetHours: number;
  monthlyHoursWorked: number;
  minijobEarnedEur?: number;
  liveStatus: LiveStatus;
  todayShiftLabel: string;
  workedMinutesToday: number;
  breakMinutesToday: number;
  clockInUtc?: string;
}

export interface ClockSession {
  practiceId: string;
  staffId: string;
  status: "idle" | "working" | "on_break";
  clockInUtc: string | null;
  breakStartUtc: string | null;
  accumulatedWorkSeconds: number;
  accumulatedBreakSeconds: number;
  plannedShiftTitle: string;
  plannedStartBerlin: string;
  plannedEndBerlin: string;
  plannedBreakMinutes: number;
  nextShiftLabel: string;
}

export interface GentleNudge {
  id: string;
  practiceId: string;
  severity: "sage" | "peach" | "alert";
  title: string;
  detail: string;
  staffName: string;
  actionType?: "approve_leave" | "remind_break";
  relatedRequestId?: string;
}

export interface LeaveBalance {
  practiceId: string;
  staffId: string;
  year: number;
  annualDays: number;
  carryOverDays: number;
  takenDays: number;
  plannedDays: number;
  remainingDays: number;
}

export type LeaveCategory = "urlaub" | "au_krank" | "sonderurlaub";

export interface LeaveRequest {
  id: string;
  practiceId: string;
  staffId: string;
  staffName: string;
  category: LeaveCategory;
  startDateIso: string; // YYYY-MM-DD
  endDateIso: string;   // YYYY-MM-DD
  workDays: number;
  label: string;
  status: "pending" | "approved" | "declined";
  hasOverlapWarning?: boolean;
}

export interface AuditEntry {
  id: string;
  practiceId: string;
  timestampUtc: string;
  actorName: string;
  targetStaffName: string;
  summary: string;
  reason: string;
  approvedBy: string;
}

export type WeeklyShiftsMap = Record<string, Record<DayKey, ShiftCode>>;

export interface PracticeDataAdapter {
  getPracticeSummary(): PracticeSummary;
  getInitialStaff(): StaffMember[];
  getInitialClockSession(staffId: string): ClockSession;
  getInitialWeeklyShifts(): WeeklyShiftsMap;
  getInitialLeaveBalance(staffId: string): LeaveBalance;
  getInitialLeaveRequests(): LeaveRequest[];
  getInitialAuditLog(): AuditEntry[];
}

export const SHIFT_META: Record<
  ShiftCode,
  { label: string; short: string; time: string; bg: string; ink: string; countsAsStaffed: boolean }
> = {
  frueh: {
    label: "Frühdienst",
    short: "Früh · 07:30–16:00",
    time: "07:30–16:00",
    bg: "bg-sage-soft",
    ink: "text-sage",
    countsAsStaffed: true,
  },
  spaet: {
    label: "Spätdienst",
    short: "Spät · 11:00–19:30",
    time: "11:00–19:30",
    bg: "bg-peach-soft",
    ink: "text-peach-deep",
    countsAsStaffed: true,
  },
  urlaub: {
    label: "Urlaub",
    short: "Urlaub",
    time: "Ganztägig",
    bg: "bg-mist-soft",
    ink: "text-mist-ink",
    countsAsStaffed: false,
  },
  berufsschule: {
    label: "Berufsschule",
    short: "Berufsschule",
    time: "08:00–15:00",
    bg: "bg-sand-soft",
    ink: "text-sand-ink",
    countsAsStaffed: false,
  },
  frei: {
    label: "Frei",
    short: "— Frei",
    time: "",
    bg: "bg-transparent",
    ink: "text-ink-muted",
    countsAsStaffed: false,
  },
};

export function formatBerlinTime(isoUtc: string): string {
  const date = new Date(isoUtc);
  return new Intl.DateTimeFormat("de-DE", {
    timeZone: "Europe/Berlin",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

export function formatDurationHM(totalSeconds: number): string {
  const clamped = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(clamped / 3600);
  const minutes = Math.floor((clamped % 3600) / 60);
  return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`;
}

export function formatDurationHMS(totalSeconds: number): string {
  const clamped = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(clamped / 3600);
  const minutes = Math.floor((clamped % 3600) / 60);
  const seconds = clamped % 60;
  return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}
