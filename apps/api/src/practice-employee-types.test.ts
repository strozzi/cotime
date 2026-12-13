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

describe.skipIf(!dbUrl)("T-006 Auth, Practice Settings & Employee Types CRUD (Neon)", () => {
  let app: INestApplication;
  let baseUrl = "";
  let prisma: PrismaService;
  let jwtSecret = "";
  let practiceId = "";
  let otherPracticeId = "";
  let managerToken = "";
  let employeeToken = "";

  beforeAll(async () => {
    app = await NestFactory.create(AppModule, { logger: false });
    await app.listen(0);
    baseUrl = await app.getUrl();

    prisma = app.get(PrismaService);
    jwtSecret = app.get(ConfigService).jwtSecret;

    const runId = randomUUID();
    const practice = await prisma.raw.practice.create({
      data: { name: `Praxis Settings ${runId}`, bundesland: "BY" },
    });
    const otherPractice = await prisma.raw.practice.create({
      data: { name: `Other Practice ${runId}`, bundesland: "BE" },
    });
    practiceId = practice.id;
    otherPracticeId = otherPractice.id;

    const et = await prisma.raw.employeeType.create({
      data: { practice_id: practiceId, name: "Vollzeit MFA", weekly_hours: 38.5 },
    });
    await prisma.raw.employeeType.create({
      data: { practice_id: otherPracticeId, name: "Secret Other Type", weekly_hours: 40 },
    });

    const mgr = await prisma.raw.employee.create({
      data: {
        practice_id: practiceId,
        employee_type_id: et.id,
        first_name: "Sarah",
        last_name: "Manager",
        email: `mgr-${runId}@praxis.de`,
        role: "MANAGER",
        birth_date: new Date("1990-05-01T00:00:00.000Z"),
      },
    });
    const emp = await prisma.raw.employee.create({
      data: {
        practice_id: practiceId,
        employee_type_id: et.id,
        first_name: "Laura",
        last_name: "Staff",
        email: `emp-${runId}@praxis.de`,
        role: "EMPLOYEE",
        birth_date: new Date("1995-07-01T00:00:00.000Z"),
      },
    });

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

  it("logs in via POST /auth/login and resolves GET /auth/me", async () => {
    const usersRes = await fetch(`${baseUrl}/auth/demo-users`);
    expect(usersRes.status).toBe(200);
    const demoUsers = (await usersRes.json()) as Array<{ email: string }>;
    expect(demoUsers.length).toBeGreaterThanOrEqual(5);

    const loginRes = await fetch(`${baseUrl}/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: demoUsers[0]?.email }),
    });
    expect(loginRes.status).toBe(201);
    const loginBody = (await loginRes.json()) as { token: string; employee: { email: string } };
    expect(loginBody.token).toBeTruthy();

    const meRes = await fetch(`${baseUrl}/auth/me`, {
      headers: { Authorization: `Bearer ${loginBody.token}` },
    });
    expect(meRes.status).toBe(200);
    const me = (await meRes.json()) as { email: string };
    expect(me.email).toBe(demoUsers[0]?.email);
  });

  it("reads and updates practice Bundesland and holiday overrides (RBAC enforced)", async () => {
    const getRes = await fetch(`${baseUrl}/practice`, {
      headers: { Authorization: `Bearer ${employeeToken}` },
    });
    expect(getRes.status).toBe(200);
    const initial = (await getRes.json()) as { bundesland: string };
    expect(initial.bundesland).toBe("BY");

    const forbidden = await fetch(`${baseUrl}/practice`, {
      method: "PATCH",
      headers: { Authorization: `Bearer ${employeeToken}`, "Content-Type": "application/json" },
      body: JSON.stringify({ bundesland: "NW" }),
    });
    expect(forbidden.status).toBe(403);

    const updatedRes = await fetch(`${baseUrl}/practice`, {
      method: "PATCH",
      headers: { Authorization: `Bearer ${managerToken}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        bundesland: "NW",
        augsburgerFriedensfest: true,
        halfDayEves: true,
      }),
    });
    expect(updatedRes.status).toBe(200);
    const updated = (await updatedRes.json()) as {
      bundesland: string;
      public_holidays: Array<{ name: string; day_fraction: string }>;
    };
    expect(updated.bundesland).toBe("NW");
    expect(
      updated.public_holidays.some(
        (h) => h.name === "Heiligabend" && Number(h.day_fraction) === 0.5,
      ),
    ).toBe(true);
  });

  it("performs tenant-scoped CRUD on /employee-types with RBAC", async () => {
    const listRes = await fetch(`${baseUrl}/employee-types`, {
      headers: { Authorization: `Bearer ${employeeToken}` },
    });
    expect(listRes.status).toBe(200);
    const list = (await listRes.json()) as Array<{ name: string }>;
    expect(list.some((t) => t.name === "Secret Other Type")).toBe(false);

    const createForbidden = await fetch(`${baseUrl}/employee-types`, {
      method: "POST",
      headers: { Authorization: `Bearer ${employeeToken}`, "Content-Type": "application/json" },
      body: JSON.stringify({ name: "Werkstudent", weekly_hours: 20 }),
    });
    expect(createForbidden.status).toBe(403);

    const createRes = await fetch(`${baseUrl}/employee-types`, {
      method: "POST",
      headers: { Authorization: `Bearer ${managerToken}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        name: "Werkstudent",
        weekly_hours: 20,
        is_minor: false,
        berufsschule_credit: false,
        notdienst_eligible: false,
      }),
    });
    expect(createRes.status).toBe(201);
    const created = (await createRes.json()) as { id: string; practice_id: string; name: string };
    expect(created.practice_id).toBe(practiceId);

    const patchRes = await fetch(`${baseUrl}/employee-types/${created.id}`, {
      method: "PATCH",
      headers: { Authorization: `Bearer ${managerToken}`, "Content-Type": "application/json" },
      body: JSON.stringify({ weekly_hours: 18 }),
    });
    expect(patchRes.status).toBe(200);
    const patched = (await patchRes.json()) as { weekly_hours: string };
    expect(Number(patched.weekly_hours)).toBe(18);

    const delRes = await fetch(`${baseUrl}/employee-types/${created.id}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${managerToken}` },
    });
    expect(delRes.status).toBe(200);
  });
});
