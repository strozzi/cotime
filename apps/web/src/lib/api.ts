export const BUNDESLAND_LABELS: Readonly<Record<string, string>> = {
  BW: "Baden-Württemberg",
  BY: "Bayern",
  BE: "Berlin",
  BB: "Brandenburg",
  HB: "Bremen",
  HE: "Hessen",
  HH: "Hamburg",
  MV: "Mecklenburg-Vorpommern",
  NI: "Niedersachsen",
  NW: "Nordrhein-Westfalen",
  RP: "Rheinland-Pfalz",
  SL: "Saarland",
  SN: "Sachsen",
  ST: "Sachsen-Anhalt",
  SH: "Schleswig-Holstein",
  TH: "Thüringen",
};

export interface EmployeeTypeDto {
  id: string;
  practice_id: string;
  name: string;
  weekly_hours: string | number;
  monthly_earnings_cap: string | number | null;
  is_minor: boolean;
  berufsschule_credit: boolean;
  notdienst_eligible: boolean;
  _count?: { employees: number };
}

export interface PracticeHolidayDto {
  id: string;
  date: string;
  name: string;
  day_fraction: string | number;
}

export interface PracticeDto {
  id: string;
  name: string;
  bundesland: string;
  public_holidays: PracticeHolidayDto[];
}

export interface DemoUserDto {
  id: string;
  practice_id: string;
  first_name: string;
  last_name: string;
  email: string;
  role: "ADMIN" | "MANAGER" | "EMPLOYEE";
  vacation_days_per_year: number;
  employee_type: EmployeeTypeDto;
  practice: { id: string; name: string; bundesland: string };
}

export interface ComplianceAlertDto {
  code: string;
  severity: "RED" | "AMBER" | "BLUE";
  message: string;
  limitMinutes: number;
  actualMinutes: number;
}

export interface ActiveShiftDto {
  activeEntry: {
    id: string;
    clock_in_utc: string;
    clock_out_utc: string | null;
    note: string | null;
    break_entries: Array<{ id: string; start_utc: string; end_utc: string | null }>;
  } | null;
  employee: DemoUserDto;
  targetMinutes: number;
  metrics: {
    elapsedWorkMinutes: number;
    totalBreakMinutes: number;
    qualifyingBreakMinutes: number;
    continuousWorkMinutes: number;
    requiredBreakMinutes: number;
    breakInProgress: boolean;
  } | null;
  alerts: ComplianceAlertDto[];
}

export interface TimesheetDayDto {
  date: string;
  entries: Array<{
    id: string;
    clockInUtc: string;
    clockOutUtc: string | null;
    breakMinutes: number;
    note: string | null;
  }>;
  breakMinutes: number;
  netMinutes: number;
  targetMinutes: number;
  saldoMinutes: number;
  holidayName: string | null;
  holidayFraction: number;
  status: string;
  alerts: ComplianceAlertDto[];
}

export interface AuditLogDto {
  id: string;
  practice_id: string;
  actor_id: string;
  entity: string;
  entity_id: string;
  before: unknown;
  after: unknown;
  reason: string;
  approver_id: string | null;
  created_at: string;
}

export interface TimesheetResponseDto {
  month: string;
  employee: DemoUserDto;
  practice: { id: string; name: string; bundesland: string };
  days: TimesheetDayDto[];
  summary: {
    totalNetMinutes: number;
    totalTargetMinutes: number;
    totalSaldoMinutes: number;
    vacationDaysPerYear: number;
  };
  recentAuditLogs: AuditLogDto[];
}

const TOKEN_KEY = "arbeitszeit_token";

export function getStoredToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function setStoredToken(token: string): void {
  localStorage.setItem(TOKEN_KEY, token);
}

export async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const token = getStoredToken();
  const headers = new Headers(init?.headers);
  if (init?.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  if (token && !headers.has("Authorization")) {
    headers.set("Authorization", `Bearer ${token}`);
  }

  const res = await fetch(`/api${path}`, { ...init, headers });
  if (!res.ok) {
    let msg = `Request failed (${res.status})`;
    try {
      const errBody = (await res.json()) as { message?: string | string[] };
      if (Array.isArray(errBody.message)) {
        msg = errBody.message.join(", ");
      } else if (typeof errBody.message === "string") {
        msg = errBody.message;
      }
    } catch {
      // ignore non-JSON error body
    }
    throw new Error(msg);
  }
  return (await res.json()) as T;
}

export function fetchDemoUsers(): Promise<DemoUserDto[]> {
  return apiFetch("/auth/demo-users");
}

export async function loginDemoUser(payload: {
  email?: string;
  employeeId?: string;
}): Promise<{ token: string; employee: DemoUserDto; practice: PracticeDto }> {
  const res = await apiFetch<{ token: string; employee: DemoUserDto; practice: PracticeDto }>(
    "/auth/login",
    {
      method: "POST",
      body: JSON.stringify(payload),
    },
  );
  setStoredToken(res.token);
  return res;
}

export function fetchPractice(): Promise<PracticeDto> {
  return apiFetch("/practice");
}

export function updatePractice(payload: {
  name?: string;
  bundesland?: string;
  mariaHimmelfahrt?: boolean;
  augsburgerFriedensfest?: boolean;
  halfDayEves?: boolean;
}): Promise<PracticeDto> {
  return apiFetch("/practice", {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}

export function fetchEmployeeTypes(): Promise<EmployeeTypeDto[]> {
  return apiFetch("/employee-types");
}

export function createEmployeeType(payload: {
  name: string;
  weekly_hours: number;
  monthly_earnings_cap: number | null;
  is_minor: boolean;
  berufsschule_credit: boolean;
  notdienst_eligible: boolean;
}): Promise<EmployeeTypeDto> {
  return apiFetch("/employee-types", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function updateEmployeeType(
  id: string,
  payload: Partial<{
    name: string;
    weekly_hours: number;
    monthly_earnings_cap: number | null;
    is_minor: boolean;
    berufsschule_credit: boolean;
    notdienst_eligible: boolean;
  }>,
): Promise<EmployeeTypeDto> {
  return apiFetch(`/employee-types/${id}`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}

export function deleteEmployeeType(id: string): Promise<{ deleted: boolean; id: string }> {
  return apiFetch(`/employee-types/${id}`, { method: "DELETE" });
}

export function fetchActiveShift(employeeId?: string): Promise<ActiveShiftDto> {
  const q = employeeId ? `?employeeId=${encodeURIComponent(employeeId)}` : "";
  return apiFetch(`/time-entries/active${q}`);
}

export function clockInShift(
  clockInUtc?: string,
): Promise<{ entry: unknown; alerts: ComplianceAlertDto[] }> {
  return apiFetch("/time-entries/clock-in", {
    method: "POST",
    body: JSON.stringify(clockInUtc ? { clockInUtc } : {}),
  });
}

export function startShiftBreak(entryId: string): Promise<unknown> {
  return apiFetch(`/time-entries/${entryId}/breaks/start`, {
    method: "POST",
    body: JSON.stringify({}),
  });
}

export function endShiftBreak(entryId: string): Promise<unknown> {
  return apiFetch(`/time-entries/${entryId}/breaks/end`, {
    method: "POST",
    body: JSON.stringify({}),
  });
}

export function clockOutShift(
  entryId: string,
): Promise<{ entry: unknown; workMinutes: number; alerts: ComplianceAlertDto[] }> {
  return apiFetch(`/time-entries/${entryId}/clock-out`, {
    method: "POST",
    body: JSON.stringify({}),
  });
}

export function fetchTimesheet(month: string, employeeId?: string): Promise<TimesheetResponseDto> {
  const params = new URLSearchParams({ month });
  if (employeeId) params.set("employeeId", employeeId);
  return apiFetch(`/time-entries/timesheet?${params.toString()}`);
}

export function correctTimeEntry(
  entryId: string,
  payload: {
    clockInUtc: string;
    clockOutUtc: string;
    breakMinutes: number;
    reason: string;
  },
): Promise<{ entry: unknown; auditLog: AuditLogDto }> {
  return apiFetch(`/time-entries/${entryId}/correct`, {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function fetchAuditLogs(): Promise<AuditLogDto[]> {
  return apiFetch("/audit");
}
