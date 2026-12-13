import {
  BadRequestException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import {
  BUNDESLAENDER,
  berlinDateKey,
  checkBreakReminder,
  checkBreaks,
  checkDailyHours,
  checkRestPeriod,
  eachDay,
  holidayOn,
  minutesBetween,
  qualifyingBreaks,
  requiredBreakMinutes,
  shiftWorkMinutes,
  workingDayWeight,
  type Bundesland,
  type ComplianceAlert,
  type HolidayOverride,
  type HolidayRegion,
  type Interval,
} from "@arbeitszeit/compliance";
import type { BreakEntry, TimeEntry } from "@prisma/client";
import { AuditLogService } from "../audit/audit-log.service";
import { TenantContextService } from "../context/tenant-context.service";
import { PrismaService } from "../prisma/prisma.service";

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function parseOptionalDate(raw: unknown, field: string): Date {
  if (raw === undefined || raw === null) {
    return new Date();
  }
  if (typeof raw !== "string") {
    throw new BadRequestException(`${field} must be an ISO timestamp string`);
  }
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) {
    throw new BadRequestException(`${field} is not a valid timestamp`);
  }
  return d;
}

function toHolidayRegion(code: string): HolidayRegion {
  if ((BUNDESLAENDER as readonly string[]).includes(code)) {
    return code as Bundesland;
  }
  return "BY";
}

function daysInMonth(month: string): { startKey: string; endKey: string } {
  const [yStr, mStr] = month.split("-");
  const y = Number(yStr);
  const m = Number(mStr);
  const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return {
    startKey: `${month}-01`,
    endKey: `${month}-${String(lastDay).padStart(2, "0")}`,
  };
}

function computeBreakMetrics(breaks: readonly BreakEntry[], now: Date) {
  const closedIntervals: Interval[] = [];
  let totalBreakMinutes = 0;
  let openBreak: BreakEntry | undefined;

  for (const b of breaks) {
    if (b.end_utc) {
      const mins = Math.max(0, Math.round(minutesBetween(b.start_utc, b.end_utc)));
      totalBreakMinutes += mins;
      closedIntervals.push({ startUtc: b.start_utc, endUtc: b.end_utc });
    } else {
      openBreak = b;
    }
  }

  const qualifying = qualifyingBreaks(closedIntervals);
  const qualifyingBreakMinutes = qualifying.reduce(
    (sum, b) => sum + Math.round(minutesBetween(b.startUtc, b.endUtc)),
    0,
  );

  const openBreakMinutes = openBreak
    ? Math.max(0, Math.round(minutesBetween(openBreak.start_utc, now)))
    : 0;

  return {
    closedIntervals,
    qualifying,
    totalBreakMinutes: totalBreakMinutes + openBreakMinutes,
    qualifyingBreakMinutes,
    openBreak,
  };
}

@Injectable()
export class TimeTrackingService {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(TenantContextService) private readonly tenantContext: TenantContextService,
    @Inject(AuditLogService) private readonly auditLogService: AuditLogService,
  ) {}

  private async persistAlerts(
    practiceId: string,
    employeeId: string,
    alerts: readonly ComplianceAlert[],
    occurredAt: Date,
  ): Promise<void> {
    for (const alert of alerts) {
      await this.prisma.complianceAlert.create({
        data: {
          practice_id: practiceId,
          employee_id: employeeId,
          code: alert.code,
          severity: alert.severity,
          message: alert.message,
          occurred_at: occurredAt,
        },
      });
    }
  }

  async getActive(requestedEmployeeId?: string) {
    const user = this.tenantContext.requireUser();
    const targetId =
      requestedEmployeeId && (user.role === "MANAGER" || user.role === "ADMIN")
        ? requestedEmployeeId
        : user.sub;

    const employee = await this.prisma.employee.findUnique({
      where: { id: targetId },
      include: { employee_type: true },
    });
    if (!employee) {
      throw new NotFoundException("Employee not found");
    }

    const activeEntry = await this.prisma.timeEntry.findFirst({
      where: { employee_id: targetId, clock_out_utc: null },
      orderBy: { clock_in_utc: "desc" },
      include: { break_entries: { orderBy: { start_utc: "asc" } } },
    });

    const targetMinutes = Math.round((Number(employee.employee_type.weekly_hours) / 5) * 60);
    if (!activeEntry) {
      return { activeEntry: null, employee, targetMinutes, metrics: null, alerts: [] };
    }

    const now = new Date();
    const { totalBreakMinutes, qualifying, qualifyingBreakMinutes, openBreak } =
      computeBreakMetrics(activeEntry.break_entries, now);
    const effectiveEnd = openBreak ? openBreak.start_utc : now;
    const rawSpanMinutes = Math.max(
      0,
      Math.round(minutesBetween(activeEntry.clock_in_utc, effectiveEnd)),
    );
    const closedBreakBeforeEffective = activeEntry.break_entries
      .filter((b) => b.end_utc !== null)
      .reduce(
        (sum, b) => sum + Math.max(0, Math.round(minutesBetween(b.start_utc, b.end_utc!))),
        0,
      );
    const elapsedWorkMinutes = Math.max(0, rawSpanMinutes - closedBreakBeforeEffective);

    const lastQualifyingBreak = qualifying[qualifying.length - 1];
    const continuousStart = lastQualifyingBreak
      ? lastQualifyingBreak.endUtc
      : activeEntry.clock_in_utc;
    const nonQualifyingSinceLast = activeEntry.break_entries
      .filter((b) => b.end_utc !== null && b.start_utc >= continuousStart)
      .reduce((sum, b) => {
        const len = Math.round(minutesBetween(b.start_utc, b.end_utc!));
        return len < 15 ? sum + len : sum;
      }, 0);
    const continuousWorkMinutes = openBreak
      ? 0
      : Math.max(0, Math.round(minutesBetween(continuousStart, now)) - nonQualifyingSinceLast);

    const isMinor = employee.employee_type.is_minor;
    const alerts = checkBreakReminder(continuousWorkMinutes, isMinor);

    return {
      activeEntry,
      employee,
      targetMinutes,
      metrics: {
        elapsedWorkMinutes,
        totalBreakMinutes,
        qualifyingBreakMinutes,
        continuousWorkMinutes,
        requiredBreakMinutes: requiredBreakMinutes(elapsedWorkMinutes, isMinor),
        breakInProgress: openBreak !== undefined,
      },
      alerts,
    };
  }

  async clockIn(body: unknown) {
    const user = this.tenantContext.requireUser();
    const payload = isRecord(body) ? body : {};
    const clockInAt = parseOptionalDate(payload["clockInUtc"], "clockInUtc");
    const note = typeof payload["note"] === "string" ? payload["note"].trim() || null : null;

    const open = await this.prisma.timeEntry.findFirst({
      where: { employee_id: user.sub, clock_out_utc: null },
    });
    if (open) {
      throw new BadRequestException("An active shift is already clocked in");
    }

    const previous = await this.prisma.timeEntry.findFirst({
      where: { employee_id: user.sub, clock_out_utc: { not: null } },
      orderBy: { clock_out_utc: "desc" },
    });

    const alerts: ComplianceAlert[] = [];
    if (previous?.clock_out_utc) {
      alerts.push(...checkRestPeriod(previous.clock_out_utc, clockInAt));
    }

    const entry = await this.prisma.timeEntry.create({
      data: {
        practice_id: user.practiceId,
        employee_id: user.sub,
        clock_in_utc: clockInAt,
        note,
      },
      include: { break_entries: true },
    });

    if (alerts.length > 0) {
      await this.persistAlerts(user.practiceId, user.sub, alerts, clockInAt);
    }

    return { entry, alerts };
  }

  private async requireOpenEntryForActor(
    entryId: string,
  ): Promise<TimeEntry & { break_entries: BreakEntry[] }> {
    const user = this.tenantContext.requireUser();
    const entry = await this.prisma.timeEntry.findUnique({
      where: { id: entryId },
      include: { break_entries: { orderBy: { start_utc: "asc" } } },
    });
    if (!entry) {
      throw new NotFoundException("Time entry not found");
    }
    if (entry.employee_id !== user.sub && user.role === "EMPLOYEE") {
      throw new ForbiddenException("Cannot modify another employee's shift");
    }
    if (entry.clock_out_utc !== null) {
      throw new BadRequestException("Shift is already clocked out");
    }
    return entry;
  }

  async startBreak(entryId: string, body: unknown) {
    const user = this.tenantContext.requireUser();
    const entry = await this.requireOpenEntryForActor(entryId);
    const payload = isRecord(body) ? body : {};
    const startAt = parseOptionalDate(payload["startUtc"], "startUtc");

    if (entry.break_entries.some((b) => b.end_utc === null)) {
      throw new BadRequestException("A break is already in progress");
    }
    if (startAt < entry.clock_in_utc) {
      throw new BadRequestException("Break cannot start before clock-in");
    }

    return this.prisma.breakEntry.create({
      data: {
        practice_id: user.practiceId,
        time_entry_id: entry.id,
        start_utc: startAt,
      },
    });
  }

  async endBreak(entryId: string, body: unknown) {
    const entry = await this.requireOpenEntryForActor(entryId);
    const payload = isRecord(body) ? body : {};
    const endAt = parseOptionalDate(payload["endUtc"], "endUtc");

    const openBreak = entry.break_entries.find((b) => b.end_utc === null);
    if (!openBreak) {
      throw new BadRequestException("No active break to end");
    }
    if (endAt <= openBreak.start_utc) {
      throw new BadRequestException("Break end must be after break start");
    }

    return this.prisma.breakEntry.update({
      where: { id: openBreak.id },
      data: { end_utc: endAt },
    });
  }

  async clockOut(entryId: string, body: unknown) {
    const user = this.tenantContext.requireUser();
    const entry = await this.requireOpenEntryForActor(entryId);
    const payload = isRecord(body) ? body : {};
    const clockOutAt = parseOptionalDate(payload["clockOutUtc"], "clockOutUtc");

    if (clockOutAt <= entry.clock_in_utc) {
      throw new BadRequestException("Clock-out must be after clock-in");
    }

    const openBreak = entry.break_entries.find((b) => b.end_utc === null);
    if (openBreak) {
      await this.prisma.breakEntry.update({
        where: { id: openBreak.id },
        data: { end_utc: clockOutAt },
      });
    }

    const updated = await this.prisma.timeEntry.update({
      where: { id: entry.id },
      data: { clock_out_utc: clockOutAt },
      include: {
        break_entries: { orderBy: { start_utc: "asc" } },
        employee: { include: { employee_type: true } },
      },
    });

    const breaks: Interval[] = updated.break_entries
      .filter((b) => b.end_utc !== null)
      .map((b) => ({ startUtc: b.start_utc, endUtc: b.end_utc! }));
    const isMinor = updated.employee.employee_type.is_minor;
    const workMinutes = Math.round(
      shiftWorkMinutes({
        clockInUtc: updated.clock_in_utc,
        clockOutUtc: clockOutAt,
        breaks,
      }),
    );

    const alerts: ComplianceAlert[] = [
      ...checkDailyHours(workMinutes, isMinor),
      ...checkBreaks({
        clockInUtc: updated.clock_in_utc,
        clockOutUtc: clockOutAt,
        breaks,
        isMinor,
      }),
    ];

    if (alerts.length > 0) {
      await this.persistAlerts(user.practiceId, updated.employee_id, alerts, clockOutAt);
    }

    return { entry: updated, workMinutes, alerts };
  }

  async getTimesheet(monthParam?: string, requestedEmployeeId?: string) {
    const user = this.tenantContext.requireUser();
    const month = monthParam?.trim() || berlinDateKey(new Date()).slice(0, 7);
    if (!/^\d{4}-\d{2}$/.test(month)) {
      throw new BadRequestException("month must match YYYY-MM");
    }

    const targetId =
      requestedEmployeeId && (user.role === "MANAGER" || user.role === "ADMIN")
        ? requestedEmployeeId
        : user.sub;

    const [employee, practice] = await Promise.all([
      this.prisma.employee.findUnique({
        where: { id: targetId },
        include: { employee_type: true },
      }),
      this.prisma.practice.findFirst({
        include: { public_holidays: true },
      }),
    ]);

    if (!employee || !practice) {
      throw new NotFoundException("Employee or practice not found");
    }

    const { startKey, endKey } = daysInMonth(month);
    const rangeStartUtc = new Date(new Date(`${startKey}T00:00:00Z`).getTime() - 86_400_000);
    const rangeEndUtc = new Date(new Date(`${endKey}T23:59:59Z`).getTime() + 86_400_000);

    const entries = await this.prisma.timeEntry.findMany({
      where: {
        employee_id: targetId,
        clock_in_utc: { gte: rangeStartUtc, lte: rangeEndUtc },
      },
      orderBy: { clock_in_utc: "asc" },
      include: { break_entries: { orderBy: { start_utc: "asc" } } },
    });

    const entriesByDay = new Map<string, typeof entries>();
    for (const entry of entries) {
      const key = berlinDateKey(entry.clock_in_utc);
      if (key >= startKey && key <= endKey) {
        const list = entriesByDay.get(key) ?? [];
        list.push(entry);
        entriesByDay.set(key, list);
      }
    }

    const overrides: HolidayOverride[] = practice.public_holidays.map((h) => ({
      date: h.date.toISOString().slice(0, 10),
      name: h.name,
      dayFraction: Number(h.day_fraction),
    }));
    const region = toHolidayRegion(practice.bundesland);
    const dailyContractMinutes = Math.round((Number(employee.employee_type.weekly_hours) / 5) * 60);
    const isMinor = employee.employee_type.is_minor;
    const now = new Date();

    let totalNetMinutes = 0;
    let totalTargetMinutes = 0;

    const days = eachDay(startKey, endKey).map((dateKey) => {
      const dayEntries = entriesByDay.get(dateKey) ?? [];
      const holiday = holidayOn(dateKey, region, overrides);
      const weight = workingDayWeight(dateKey, region, overrides);
      const targetMinutes = Math.round(dailyContractMinutes * weight);

      let netMinutes = 0;
      let breakMinutes = 0;
      let hasOpen = false;
      const alerts: ComplianceAlert[] = [];

      for (const e of dayEntries) {
        const end = e.clock_out_utc ?? now;
        if (!e.clock_out_utc) hasOpen = true;
        const { totalBreakMinutes, closedIntervals } = computeBreakMetrics(e.break_entries, end);
        breakMinutes += totalBreakMinutes;
        const effectiveBreaks: Interval[] = e.clock_out_utc
          ? closedIntervals
          : e.break_entries.map((b) => ({ startUtc: b.start_utc, endUtc: b.end_utc ?? end }));
        const work = Math.max(
          0,
          Math.round(
            shiftWorkMinutes({
              clockInUtc: e.clock_in_utc,
              clockOutUtc: end,
              breaks: effectiveBreaks,
            }),
          ),
        );
        netMinutes += work;
        if (e.clock_out_utc) {
          alerts.push(
            ...checkDailyHours(work, isMinor),
            ...checkBreaks({
              clockInUtc: e.clock_in_utc,
              clockOutUtc: e.clock_out_utc,
              breaks: closedIntervals,
              isMinor,
            }),
          );
        }
      }

      totalNetMinutes += netMinutes;
      totalTargetMinutes += targetMinutes;

      const hasRed = alerts.some((a) => a.severity === "RED");
      const hasAmber = alerts.some((a) => a.severity === "AMBER");
      const status = hasOpen
        ? "IN_PROGRESS"
        : hasRed
          ? "VIOLATION"
          : hasAmber
            ? "WARNING"
            : holiday && dayEntries.length === 0
              ? "HOLIDAY"
              : dayEntries.length > 0
                ? "COMPLIANT"
                : weight === 0
                  ? "OFF"
                  : "UNLOGGED";

      return {
        date: dateKey,
        entries: dayEntries.map((e) => ({
          id: e.id,
          clockInUtc: e.clock_in_utc.toISOString(),
          clockOutUtc: e.clock_out_utc ? e.clock_out_utc.toISOString() : null,
          breakMinutes: computeBreakMetrics(e.break_entries, e.clock_out_utc ?? now)
            .totalBreakMinutes,
          note: e.note,
        })),
        breakMinutes,
        netMinutes,
        targetMinutes,
        saldoMinutes: dayEntries.length > 0 || weight === 0 ? netMinutes - targetMinutes : 0,
        holidayName: holiday?.name ?? null,
        holidayFraction: holiday?.dayFraction ?? 0,
        status,
        alerts,
      };
    });

    const recentAuditLogs = await this.prisma.auditLog.findMany({
      where: { entity: "time_entries" },
      orderBy: { created_at: "desc" },
      take: 10,
    });

    return {
      month,
      employee: {
        id: employee.id,
        first_name: employee.first_name,
        last_name: employee.last_name,
        email: employee.email,
        role: employee.role,
        vacation_days_per_year: employee.vacation_days_per_year,
        employee_type: employee.employee_type,
      },
      practice: {
        id: practice.id,
        name: practice.name,
        bundesland: practice.bundesland,
      },
      days,
      summary: {
        totalNetMinutes,
        totalTargetMinutes,
        totalSaldoMinutes: totalNetMinutes - totalTargetMinutes,
        vacationDaysPerYear: employee.vacation_days_per_year,
      },
      recentAuditLogs,
    };
  }

  async correctTimeEntry(entryId: string, body: unknown) {
    const user = this.tenantContext.requireUser();
    if (!isRecord(body)) {
      throw new BadRequestException("Correction payload must be an object");
    }

    const reason = typeof body["reason"] === "string" ? body["reason"].trim() : "";
    if (!reason) {
      throw new BadRequestException("Manual time correction requires a non-empty reason");
    }

    const existing = await this.prisma.timeEntry.findUnique({
      where: { id: entryId },
      include: { break_entries: { orderBy: { start_utc: "asc" } } },
    });
    if (!existing) {
      throw new NotFoundException("Time entry not found");
    }

    const clockInUtc = parseOptionalDate(body["clockInUtc"], "clockInUtc");
    const clockOutUtc = parseOptionalDate(body["clockOutUtc"], "clockOutUtc");
    if (clockOutUtc <= clockInUtc) {
      throw new BadRequestException("clockOutUtc must be after clockInUtc");
    }

    const rawBreak = body["breakMinutes"];
    let breakMinutes: number | undefined;
    if (rawBreak !== undefined && rawBreak !== null) {
      const parsed = Number(rawBreak);
      if (!Number.isInteger(parsed) || parsed < 0) {
        throw new BadRequestException("breakMinutes must be a non-negative integer");
      }
      if (parsed >= Math.round(minutesBetween(clockInUtc, clockOutUtc))) {
        throw new BadRequestException("breakMinutes must be shorter than total shift duration");
      }
      breakMinutes = parsed;
    }

    const prevBreakMinutes = computeBreakMetrics(
      existing.break_entries,
      existing.clock_out_utc ?? new Date(),
    ).totalBreakMinutes;

    const before = {
      clock_in_utc: existing.clock_in_utc.toISOString(),
      clock_out_utc: existing.clock_out_utc ? existing.clock_out_utc.toISOString() : null,
      break_minutes: prevBreakMinutes,
    };

    if (breakMinutes !== undefined) {
      await this.prisma.breakEntry.deleteMany({ where: { time_entry_id: existing.id } });
      if (breakMinutes > 0) {
        const breakStart = new Date(clockInUtc.getTime() + 60_000);
        const breakEnd = new Date(breakStart.getTime() + breakMinutes * 60_000);
        await this.prisma.breakEntry.create({
          data: {
            practice_id: user.practiceId,
            time_entry_id: existing.id,
            start_utc: breakStart,
            end_utc: breakEnd,
          },
        });
      }
    }

    const updated = await this.prisma.timeEntry.update({
      where: { id: existing.id },
      data: {
        clock_in_utc: clockInUtc,
        clock_out_utc: clockOutUtc,
      },
      include: { break_entries: { orderBy: { start_utc: "asc" } } },
    });

    const after = {
      clock_in_utc: updated.clock_in_utc.toISOString(),
      clock_out_utc: updated.clock_out_utc ? updated.clock_out_utc.toISOString() : null,
      break_minutes: breakMinutes ?? prevBreakMinutes,
    };

    const approverId =
      typeof body["approverId"] === "string" && body["approverId"].trim().length > 0
        ? body["approverId"].trim()
        : user.sub;

    const auditLog = await this.auditLogService.recordManualEdit({
      entity: "time_entries",
      entityId: existing.id,
      reason,
      approverId,
      before,
      after,
    });

    return { entry: updated, auditLog };
  }
}
