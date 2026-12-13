import "reflect-metadata";
import { randomUUID } from "node:crypto";
import {
  BadRequestException,
  ForbiddenException,
  type INestApplication,
  UnauthorizedException,
  type ExecutionContext,
} from "@nestjs/common";
import { NestFactory, Reflector } from "@nestjs/core";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { AppModule } from "./app.module";
import { AuditLogService, ManualEditDto } from "./audit/audit-log.service";
import { IS_PUBLIC_KEY, ROLES_KEY } from "./auth/decorators";
import { signJwt, verifyJwt } from "./auth/jwt";
import { JwtAuthGuard, type AuthenticatedRequest } from "./auth/jwt-auth.guard";
import { RolesGuard } from "./auth/roles.guard";
import { GlobalValidationPipe } from "./common/validation.pipe";
import { ConfigService, validateEnv } from "./config/config.service";
import {
  TenantContextService,
  type AuthUser,
  type UserRole,
} from "./context/tenant-context.service";
import { PrismaService } from "./prisma/prisma.service";

const TEST_SECRET = "unit-test-jwt-secret-min-16";

function makeExecutionContext(
  request: AuthenticatedRequest,
  metadata: Record<string, unknown> = {},
): ExecutionContext {
  const handler = () => undefined;
  const controller = class TestController {};
  return {
    getHandler: () => handler,
    getClass: () => controller,
    switchToHttp: () => ({
      getRequest: <T = AuthenticatedRequest>() => request as unknown as T,
      getResponse: <T = unknown>() => ({}) as T,
      getNext: <T = unknown>() => ({}) as T,
    }),
    getArgs: () => [],
    getArgByIndex: () => undefined,
    switchToRpc: () => ({ getData: () => undefined, getContext: () => undefined }),
    switchToWs: () => ({ getData: () => undefined, getClient: () => undefined }),
    getType: () => "http",
    // metadata helper not part of ExecutionContext; read via mocked Reflector below
    ...({ __meta: metadata } as object),
  } as unknown as ExecutionContext;
}

function makeReflector(overrides: Record<string, unknown>): Reflector {
  return {
    getAllAndOverride: <T>(key: string): T => overrides[key] as T,
  } as unknown as Reflector;
}

describe("Config validation (validateEnv)", () => {
  const validEnv = {
    DATABASE_URL: "postgresql://user:pass@localhost:5432/db?sslmode=require",
    JWT_SECRET: TEST_SECRET,
    PORT: "4000",
    TZ: "UTC",
  };

  it("accepts a valid environment", () => {
    expect(validateEnv(validEnv)).toEqual({
      databaseUrl: validEnv.DATABASE_URL,
      jwtSecret: TEST_SECRET,
      port: 4000,
      tz: "UTC",
    });
  });

  it("rejects missing or non-postgres DATABASE_URL", () => {
    expect(() => validateEnv({ ...validEnv, DATABASE_URL: undefined })).toThrow(/DATABASE_URL/);
    expect(() => validateEnv({ ...validEnv, DATABASE_URL: "mysql://localhost/db" })).toThrow(
      /DATABASE_URL/,
    );
  });

  it("rejects short JWT_SECRET outside test fallback", () => {
    expect(() => validateEnv({ ...validEnv, JWT_SECRET: "short" })).toThrow(/JWT_SECRET/);
    expect(() =>
      validateEnv({ ...validEnv, JWT_SECRET: undefined, NODE_ENV: "production" }),
    ).toThrow(/JWT_SECRET/);
  });

  it("rejects non-UTC TZ and out-of-range PORT", () => {
    expect(() => validateEnv({ ...validEnv, TZ: "Europe/Berlin" })).toThrow(/TZ/);
    expect(() => validateEnv({ ...validEnv, PORT: "99999" })).toThrow(/PORT/);
  });
});

describe("JWT & Guards (JwtAuthGuard, RolesGuard)", () => {
  const user: AuthUser = {
    sub: "11111111-1111-4111-8111-111111111111",
    practiceId: "22222222-2222-4222-8222-222222222222",
    role: "MANAGER",
    email: "manager@praxis.de",
  };

  it("signs and verifies a valid HS256 JWT", () => {
    const token = signJwt(user, TEST_SECRET, 60);
    expect(verifyJwt(token, TEST_SECRET)).toEqual(user);
  });

  it("rejects expired or tampered tokens", () => {
    const expired = signJwt(user, TEST_SECRET, -5);
    expect(() => verifyJwt(expired, TEST_SECRET)).toThrow(UnauthorizedException);

    const token = signJwt(user, TEST_SECRET, 60);
    const tampered = `${token.slice(0, -4)}xxxx`;
    expect(() => verifyJwt(tampered, TEST_SECRET)).toThrow(UnauthorizedException);
  });

  it("JwtAuthGuard allows @Public() routes and populates TenantContext on valid Bearer", () => {
    const config = { jwtSecret: TEST_SECRET } as ConfigService;
    const tenantContext = new TenantContextService();

    const publicGuard = new JwtAuthGuard(
      makeReflector({ [IS_PUBLIC_KEY]: true }),
      config,
      tenantContext,
    );
    expect(publicGuard.canActivate(makeExecutionContext({ headers: {} }))).toBe(true);

    const protectedGuard = new JwtAuthGuard(makeReflector({}), config, tenantContext);
    expect(() => protectedGuard.canActivate(makeExecutionContext({ headers: {} }))).toThrow(
      UnauthorizedException,
    );

    const token = signJwt(user, TEST_SECRET, 60);
    const req: AuthenticatedRequest = { headers: { authorization: `Bearer ${token}` } };
    tenantContext.run({ sub: "init", practiceId: "init", role: "EMPLOYEE" }, () => {
      expect(protectedGuard.canActivate(makeExecutionContext(req))).toBe(true);
      expect(req.user).toEqual(user);
      expect(tenantContext.requirePracticeId()).toBe(user.practiceId);
    });
  });

  it("RolesGuard enforces EMPLOYEE, MANAGER, ADMIN roles", () => {
    const tenantContext = new TenantContextService();
    const managerOrAdmin = new RolesGuard(
      makeReflector({ [ROLES_KEY]: ["MANAGER", "ADMIN"] satisfies UserRole[] }),
      tenantContext,
    );

    expect(() =>
      managerOrAdmin.canActivate(
        makeExecutionContext({
          headers: {},
          user: { ...user, role: "EMPLOYEE" },
        }),
      ),
    ).toThrow(ForbiddenException);

    expect(
      managerOrAdmin.canActivate(
        makeExecutionContext({
          headers: {},
          user: { ...user, role: "MANAGER" },
        }),
      ),
    ).toBe(true);

    expect(
      managerOrAdmin.canActivate(
        makeExecutionContext({
          headers: {},
          user: { ...user, role: "ADMIN" },
        }),
      ),
    ).toBe(true);
  });
});

describe("GlobalValidationPipe & ManualEditDto", () => {
  const pipe = new GlobalValidationPipe();
  const approverId = "33333333-3333-4333-8333-333333333333";

  it("rejects manual edit without reason with BadRequestException (400)", () => {
    const call = (payload: unknown) =>
      pipe.transform(payload, { type: "body", metatype: ManualEditDto });

    for (const bad of [
      { entity: "time_entries", entityId: "t1", approverId },
      { entity: "time_entries", entityId: "t1", reason: "", approverId },
      { entity: "time_entries", entityId: "t1", reason: "   ", approverId },
    ]) {
      try {
        call(bad);
        expect.unreachable("Expected BadRequestException");
      } catch (err) {
        expect(err).toBeInstanceOf(BadRequestException);
        expect((err as BadRequestException).getStatus()).toBe(400);
      }
    }
  });

  it("rejects manual edit without valid approverId with BadRequestException (400)", () => {
    expect(() =>
      ManualEditDto.validate({
        entity: "time_entries",
        entityId: "t1",
        reason: "Forgot to clock out",
      }),
    ).toThrow(BadRequestException);
  });

  it("accepts and trims a valid manual edit payload", () => {
    const dto = ManualEditDto.validate({
      entity: "time_entries",
      entityId: "t1",
      reason: "  Forgot to clock out  ",
      approverId,
      after: { clock_out_utc: "2026-05-04T16:00:00Z" },
    });
    expect(dto.reason).toBe("Forgot to clock out");
    expect(dto.approverId).toBe(approverId);
  });
});

const dbUrl = process.env["DATABASE_URL"];

describe.skipIf(!dbUrl)(
  "Multi-tenant isolation, HTTP guards, and AuditLog integration (Neon)",
  () => {
    let app: INestApplication;
    let baseUrl = "";
    let prisma: PrismaService;
    let tenantContext: TenantContextService;
    let auditLogService: AuditLogService;
    let jwtSecret = "";

    let practiceAId = "";
    let practiceBId = "";
    let empAId = "";
    let empBId = "";
    let managerAUser: AuthUser;
    let employeeAUser: AuthUser;

    beforeAll(async () => {
      app = await NestFactory.create(AppModule, { logger: false });
      await app.listen(0);
      baseUrl = await app.getUrl();

      prisma = app.get(PrismaService);
      tenantContext = app.get(TenantContextService);
      auditLogService = app.get(AuditLogService);
      jwtSecret = app.get(ConfigService).jwtSecret;

      const runId = randomUUID();
      const practiceA = await prisma.raw.practice.create({
        data: { name: `Praxis A ${runId}`, bundesland: "BY" },
      });
      const practiceB = await prisma.raw.practice.create({
        data: { name: `Praxis B ${runId}`, bundesland: "BE" },
      });
      practiceAId = practiceA.id;
      practiceBId = practiceB.id;

      const typeA = await prisma.raw.employeeType.create({
        data: { practice_id: practiceAId, name: "Vollzeit", weekly_hours: 40 },
      });
      const typeB = await prisma.raw.employeeType.create({
        data: { practice_id: practiceBId, name: "Vollzeit", weekly_hours: 40 },
      });

      const empA = await prisma.raw.employee.create({
        data: {
          practice_id: practiceAId,
          employee_type_id: typeA.id,
          first_name: "Alice",
          last_name: "Mueller",
          email: `alice-${runId}@praxis-a.de`,
          role: "MANAGER",
          birth_date: new Date("1990-01-15T00:00:00.000Z"),
        },
      });
      const empB = await prisma.raw.employee.create({
        data: {
          practice_id: practiceBId,
          employee_type_id: typeB.id,
          first_name: "Bob",
          last_name: "Schmidt",
          email: `bob-${runId}@praxis-b.de`,
          role: "EMPLOYEE",
          birth_date: new Date("1992-03-20T00:00:00.000Z"),
        },
      });
      empAId = empA.id;
      empBId = empB.id;

      managerAUser = {
        sub: empAId,
        practiceId: practiceAId,
        role: "MANAGER",
        email: empA.email,
      };
      employeeAUser = {
        sub: randomUUID(),
        practiceId: practiceAId,
        role: "EMPLOYEE",
      };
    });

    afterAll(async () => {
      if (app) {
        await app.close();
      }
    });

    it("cross-tenant read via PrismaService returns nothing for Practice B", async () => {
      await expect(prisma.employee.findMany()).rejects.toThrow(UnauthorizedException);

      await tenantContext.run(managerAUser, async () => {
        const list = await prisma.employee.findMany();
        expect(list.map((e) => e.id)).toEqual([empAId]);

        const crossUnique = await prisma.employee.findUnique({ where: { id: empBId } });
        expect(crossUnique).toBeNull();

        const crossFirst = await prisma.employee.findFirst({ where: { id: empBId } });
        expect(crossFirst).toBeNull();

        const spoofedFilter = await prisma.employee.findMany({
          where: { practice_id: practiceBId },
        });
        expect(spoofedFilter).toEqual([]);
      });
    });

    it("HTTP /health is public, /employees requires JWT and enforces tenant isolation", async () => {
      const healthRes = await fetch(`${baseUrl}/health`);
      expect(healthRes.status).toBe(200);
      expect(await healthRes.json()).toEqual({ status: "ok" });

      const unauthRes = await fetch(`${baseUrl}/employees`);
      expect(unauthRes.status).toBe(401);

      const tokenA = signJwt(managerAUser, jwtSecret, 120);
      const listRes = await fetch(`${baseUrl}/employees`, {
        headers: { Authorization: `Bearer ${tokenA}` },
      });
      expect(listRes.status).toBe(200);
      const rows = (await listRes.json()) as Array<{ id: string; practice_id: string }>;
      expect(rows.map((r) => r.id)).toEqual([empAId]);

      const crossHttpRes = await fetch(`${baseUrl}/employees/${empBId}`, {
        headers: { Authorization: `Bearer ${tokenA}` },
      });
      expect(crossHttpRes.status).toBe(404);
    });

    it("manual edit rejects EMPLOYEE (403), missing reason (400), and writes immutable audit_logs row", async () => {
      const employeeToken = signJwt(employeeAUser, jwtSecret, 120);
      const managerToken = signJwt(managerAUser, jwtSecret, 120);

      const forbiddenRes = await fetch(`${baseUrl}/audit/manual-edit`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${employeeToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          entity: "time_entries",
          entityId: "entry-1",
          reason: "Forgot to clock out",
          approverId: empAId,
        }),
      });
      expect(forbiddenRes.status).toBe(403);

      const noReasonRes = await fetch(`${baseUrl}/audit/manual-edit`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${managerToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          entity: "time_entries",
          entityId: "entry-1",
          reason: "   ",
          approverId: empAId,
        }),
      });
      expect(noReasonRes.status).toBe(400);

      await tenantContext.run(managerAUser, async () => {
        await expect(
          auditLogService.recordManualEdit({
            entity: "time_entries",
            entityId: "entry-1",
            reason: "",
            approverId: empAId,
          }),
        ).rejects.toThrow(BadRequestException);
      });

      const okRes = await fetch(`${baseUrl}/audit/manual-edit`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${managerToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          entity: "time_entries",
          entityId: "entry-1",
          reason: "Manual clock-out correction after terminal outage",
          approverId: empAId,
          before: { clock_out_utc: null },
          after: { clock_out_utc: "2026-05-04T16:30:00.000Z" },
        }),
      });
      expect(okRes.status).toBe(201);
      const created = (await okRes.json()) as {
        id: string;
        practice_id: string;
        actor_id: string;
        approver_id: string;
        reason: string;
      };
      expect(created.practice_id).toBe(practiceAId);
      expect(created.actor_id).toBe(empAId);
      expect(created.approver_id).toBe(empAId);
      expect(created.reason).toBe("Manual clock-out correction after terminal outage");

      await expect(
        prisma.raw.auditLog.update({
          where: { id: created.id },
          data: { reason: "tampered" },
        }),
      ).rejects.toThrow(/immutable/i);
    });
  },
);
