import "reflect-metadata";
import { randomUUID } from "node:crypto";
import type { INestApplication } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { AppModule } from "./app.module";
import { signJwt } from "./auth/jwt";
import { ConfigService } from "./config/config.service";
import { PrismaService } from "./prisma/prisma.service";

const dbUrl = process.env["DATABASE_URL"];

describe.skipIf(!dbUrl)(
  "T-007 Time Tracking, Breaks, Compliance & Audited Corrections (Neon)",
  () => {
    let app: INestApplication;
    let baseUrl = "";
    let prisma: PrismaService;
    let jwtSecret = "";
    let practiceId = "";
    let managerToken = "";
    let employeeToken = "";
    let employeeId = "";
    let managerId = "";

    beforeAll(async () => {
      app = await NestFactory.create(AppModule, { logger: false });
      await app.listen(0);
      baseUrl = await app.getUrl();

      prisma = app.get(PrismaService);
      jwtSecret = app.get(ConfigService).jwtSecret;

      const runId = randomUUID();
      const practice = await prisma.raw.practice.create({
        data: { name: `Time Praxis ${runId}`, bundesland: "BY" },
      });
      practiceId = practice.id;

      await prisma.raw.publicHoliday.create({
        data: {
          practice_id: practiceId,
          date: new Date("2026-12-24T00:00:00.000Z"),
          name: "Heiligabend",
          day_fraction: 0.5,
        },
      });

      const et = await prisma.raw.employeeType.create({
        data: { practice_id: practiceId, name: "Vollzeit MFA", weekly_hours: 40 },
      });

      const mgr = await prisma.raw.employee.create({
        data: {
          practice_id: practiceId,
          employee_type_id: et.id,
          first_name: "Sarah",
          last_name: "Manager",
          email: `mgr-tt-${runId}@praxis.de`,
          role: "MANAGER",
          birth_date: new Date("1990-01-01T00:00:00.000Z"),
        },
      });
      const emp = await prisma.raw.employee.create({
        data: {
          practice_id: practiceId,
          employee_type_id: et.id,
          first_name: "Laura",
          last_name: "Worker",
          email: `emp-tt-${runId}@praxis.de`,
          role: "EMPLOYEE",
          birth_date: new Date("1993-02-01T00:00:00.000Z"),
        },
      });

      managerId = mgr.id;
      employeeId = emp.id;
      managerToken = signJwt(
        { sub: mgr.id, practiceId, role: "MANAGER", email: mgr.email },
        jwtSecret,
      );
      employeeToken = signJwt(
        { sub: emp.id, practiceId, role: "EMPLOYEE", email: emp.email },
        jwtSecret,
      );
    });

    afterAll(async () => {
      if (app) await app.close();
    });

    it("handles clock-in, break start/end, live break reminder, and clock-out ArbZG alerts", async () => {
      // Clock in 5h 50m ago so live continuousWorkMinutes triggers BREAK_DUE_SOON
      const clockInAt = new Date(Date.now() - 350 * 60_000).toISOString();
      const inRes = await fetch(`${baseUrl}/time-entries/clock-in`, {
        method: "POST",
        headers: { Authorization: `Bearer ${employeeToken}`, "Content-Type": "application/json" },
        body: JSON.stringify({ clockInUtc: clockInAt }),
      });
      expect(inRes.status).toBe(201);
      const inBody = (await inRes.json()) as { entry: { id: string } };
      const entryId = inBody.entry.id;

      const activeRes = await fetch(`${baseUrl}/time-entries/active`, {
        headers: { Authorization: `Bearer ${employeeToken}` },
      });
      expect(activeRes.status).toBe(200);
      const activeBody = (await activeRes.json()) as {
        metrics: { continuousWorkMinutes: number };
        alerts: Array<{ code: string; severity: string }>;
      };
      expect(activeBody.metrics.continuousWorkMinutes).toBeGreaterThanOrEqual(345);
      expect(
        activeBody.alerts.some((a) => a.code === "BREAK_DUE_SOON" && a.severity === "AMBER"),
      ).toBe(true);

      // Take only a 10m break (non-qualifying) and clock out after 7h span -> BREAK_TOO_SHORT (RED)
      const breakStart = new Date(new Date(clockInAt).getTime() + 180 * 60_000).toISOString();
      const breakEnd = new Date(new Date(clockInAt).getTime() + 190 * 60_000).toISOString();
      const clockOutAt = new Date(new Date(clockInAt).getTime() + 420 * 60_000).toISOString();

      expect(
        (
          await fetch(`${baseUrl}/time-entries/${entryId}/breaks/start`, {
            method: "POST",
            headers: {
              Authorization: `Bearer ${employeeToken}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({ startUtc: breakStart }),
          })
        ).status,
      ).toBe(201);

      expect(
        (
          await fetch(`${baseUrl}/time-entries/${entryId}/breaks/end`, {
            method: "POST",
            headers: {
              Authorization: `Bearer ${employeeToken}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({ endUtc: breakEnd }),
          })
        ).status,
      ).toBe(201);

      const outRes = await fetch(`${baseUrl}/time-entries/${entryId}/clock-out`, {
        method: "POST",
        headers: { Authorization: `Bearer ${employeeToken}`, "Content-Type": "application/json" },
        body: JSON.stringify({ clockOutUtc: clockOutAt }),
      });
      expect(outRes.status).toBe(201);
      const outBody = (await outRes.json()) as {
        alerts: Array<{ code: string; severity: string }>;
      };
      expect(outBody.alerts.some((a) => a.code === "BREAK_TOO_SHORT" && a.severity === "RED")).toBe(
        true,
      );

      // Next clock-in only 9h after previous clock-out -> REST_PERIOD_VIOLATION
      const nextInAt = new Date(new Date(clockOutAt).getTime() + 9 * 3600_000).toISOString();
      const nextInRes = await fetch(`${baseUrl}/time-entries/clock-in`, {
        method: "POST",
        headers: { Authorization: `Bearer ${employeeToken}`, "Content-Type": "application/json" },
        body: JSON.stringify({ clockInUtc: nextInAt }),
      });
      expect(nextInRes.status).toBe(201);
      const nextInBody = (await nextInRes.json()) as {
        entry: { id: string };
        alerts: Array<{ code: string }>;
      };
      expect(nextInBody.alerts.some((a) => a.code === "REST_PERIOD_VIOLATION")).toBe(true);
      // Cleanly clock out second entry
      await fetch(`${baseUrl}/time-entries/${nextInBody.entry.id}/clock-out`, {
        method: "POST",
        headers: { Authorization: `Bearer ${employeeToken}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          clockOutUtc: new Date(new Date(nextInAt).getTime() + 4 * 3600_000).toISOString(),
        }),
      });
    });

    it("builds Europe/Berlin monthly timesheet with holidays and enforces audited manual corrections", async () => {
      // Seed a shift on Dec 10, 2026 for employeeId
      const entry = await prisma.raw.timeEntry.create({
        data: {
          practice_id: practiceId,
          employee_id: employeeId,
          clock_in_utc: new Date("2026-12-10T07:00:00.000Z"),
          clock_out_utc: new Date("2026-12-10T15:00:00.000Z"),
        },
      });

      const tsRes = await fetch(
        `${baseUrl}/time-entries/timesheet?month=2026-12&employeeId=${employeeId}`,
        { headers: { Authorization: `Bearer ${managerToken}` } },
      );
      expect(tsRes.status).toBe(200);
      const ts = (await tsRes.json()) as {
        days: Array<{
          date: string;
          targetMinutes: number;
          netMinutes: number;
          holidayName: string | null;
        }>;
      };
      const dec10 = ts.days.find((d) => d.date === "2026-12-10");
      const dec24 = ts.days.find((d) => d.date === "2026-12-24");
      const dec25 = ts.days.find((d) => d.date === "2026-12-25");
      expect(dec10?.netMinutes).toBe(480);
      expect(dec24?.holidayName).toBe("Heiligabend");
      expect(dec24?.targetMinutes).toBe(240);
      expect(dec25?.targetMinutes).toBe(0);

      // Employee cannot self-correct (403)
      const empCorrect = await fetch(`${baseUrl}/time-entries/${entry.id}/correct`, {
        method: "POST",
        headers: { Authorization: `Bearer ${employeeToken}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          clockInUtc: "2026-12-10T07:00:00.000Z",
          clockOutUtc: "2026-12-10T15:30:00.000Z",
          breakMinutes: 30,
          reason: "Forgot break",
        }),
      });
      expect(empCorrect.status).toBe(403);

      // Manager correction without reason is rejected (400)
      const noReason = await fetch(`${baseUrl}/time-entries/${entry.id}/correct`, {
        method: "POST",
        headers: { Authorization: `Bearer ${managerToken}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          clockInUtc: "2026-12-10T07:00:00.000Z",
          clockOutUtc: "2026-12-10T15:30:00.000Z",
          breakMinutes: 30,
          reason: "   ",
        }),
      });
      expect(noReason.status).toBe(400);

      // Valid manager correction updates entry and writes immutable audit_logs row
      const okCorrect = await fetch(`${baseUrl}/time-entries/${entry.id}/correct`, {
        method: "POST",
        headers: { Authorization: `Bearer ${managerToken}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          clockInUtc: "2026-12-10T07:00:00.000Z",
          clockOutUtc: "2026-12-10T15:30:00.000Z",
          breakMinutes: 30,
          reason: "Added missed 30m lunch break",
          approverId: managerId,
        }),
      });
      expect(okCorrect.status).toBe(201);
      const corrected = (await okCorrect.json()) as {
        auditLog: { practice_id: string; entity_id: string; reason: string };
      };
      expect(corrected.auditLog.practice_id).toBe(practiceId);
      expect(corrected.auditLog.entity_id).toBe(entry.id);
      expect(corrected.auditLog.reason).toBe("Added missed 30m lunch break");
    });
  },
);
