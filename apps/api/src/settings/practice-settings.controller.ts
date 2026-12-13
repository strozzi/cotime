import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Delete,
  Get,
  Inject,
  NotFoundException,
  Param,
  Patch,
  Post,
} from "@nestjs/common";
import { Roles } from "../auth/decorators";
import { TenantContextService } from "../context/tenant-context.service";
import { PrismaService } from "../prisma/prisma.service";

const BUNDESLAENDER = new Set([
  "BW",
  "BY",
  "BE",
  "BB",
  "HB",
  "HE",
  "HH",
  "MV",
  "NI",
  "NW",
  "RP",
  "SL",
  "SN",
  "ST",
  "SH",
  "TH",
]);

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function parsePositiveNumber(val: unknown, field: string): number {
  const num = typeof val === "number" ? val : Number(val);
  if (!Number.isFinite(num) || num <= 0) {
    throw new BadRequestException(`${field} must be a positive number`);
  }
  return num;
}

@Controller("practice")
export class PracticeController {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(TenantContextService) private readonly tenantContext: TenantContextService,
  ) {}

  @Get()
  async getPractice() {
    const practice = await this.prisma.practice.findFirst({
      include: {
        locations: { orderBy: { name: "asc" } },
        public_holidays: { orderBy: { date: "asc" } },
      },
    });
    if (!practice) {
      throw new NotFoundException("Practice not found");
    }
    return practice;
  }

  @Patch()
  @Roles("MANAGER", "ADMIN")
  async updatePractice(@Body() body: unknown) {
    if (!isRecord(body)) {
      throw new BadRequestException("Practice payload must be an object");
    }

    const practiceId = this.tenantContext.requirePracticeId();
    const data: { name?: string; bundesland?: string } = {};

    if (body["name"] !== undefined) {
      if (typeof body["name"] !== "string" || body["name"].trim().length === 0) {
        throw new BadRequestException("Practice name must be non-empty");
      }
      data.name = body["name"].trim();
    }

    if (body["bundesland"] !== undefined) {
      if (typeof body["bundesland"] !== "string" || !BUNDESLAENDER.has(body["bundesland"].trim())) {
        throw new BadRequestException("Invalid Bundesland code");
      }
      data.bundesland = body["bundesland"].trim();
    }

    if (Object.keys(data).length > 0) {
      await this.prisma.practice.update({
        where: { id: practiceId },
        data,
      });
    }

    const year = typeof body["year"] === "number" ? body["year"] : 2026;

    if (typeof body["mariaHimmelfahrt"] === "boolean") {
      const date = new Date(`${year}-08-15T00:00:00.000Z`);
      await this.prisma.publicHoliday.upsert({
        where: { practice_id_date: { practice_id: practiceId, date } },
        update: {
          day_fraction: body["mariaHimmelfahrt"] ? 1.0 : 0.0,
          name: body["mariaHimmelfahrt"] ? "Mariä Himmelfahrt" : "Mariä Himmelfahrt (nicht aktiv)",
        },
        create: {
          practice_id: practiceId,
          date,
          name: body["mariaHimmelfahrt"] ? "Mariä Himmelfahrt" : "Mariä Himmelfahrt (nicht aktiv)",
          day_fraction: body["mariaHimmelfahrt"] ? 1.0 : 0.0,
        },
      });
    }

    if (typeof body["augsburgerFriedensfest"] === "boolean") {
      const date = new Date(`${year}-08-08T00:00:00.000Z`);
      if (body["augsburgerFriedensfest"]) {
        await this.prisma.publicHoliday.upsert({
          where: { practice_id_date: { practice_id: practiceId, date } },
          update: { day_fraction: 1.0, name: "Augsburger Friedensfest" },
          create: {
            practice_id: practiceId,
            date,
            name: "Augsburger Friedensfest",
            day_fraction: 1.0,
          },
        });
      } else {
        await this.prisma.publicHoliday.deleteMany({
          where: { practice_id: practiceId, date },
        });
      }
    }

    if (typeof body["halfDayEves"] === "boolean") {
      const eves = [
        { date: new Date(`${year}-12-24T00:00:00.000Z`), name: "Heiligabend" },
        { date: new Date(`${year}-12-31T00:00:00.000Z`), name: "Silvester" },
      ];
      for (const eve of eves) {
        if (body["halfDayEves"]) {
          await this.prisma.publicHoliday.upsert({
            where: { practice_id_date: { practice_id: practiceId, date: eve.date } },
            update: { day_fraction: 0.5, name: eve.name },
            create: {
              practice_id: practiceId,
              date: eve.date,
              name: eve.name,
              day_fraction: 0.5,
            },
          });
        } else {
          await this.prisma.publicHoliday.deleteMany({
            where: { practice_id: practiceId, date: eve.date },
          });
        }
      }
    }

    return this.getPractice();
  }
}

@Controller("employee-types")
export class EmployeeTypesController {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(TenantContextService) private readonly tenantContext: TenantContextService,
  ) {}

  @Get()
  list() {
    return this.prisma.employeeType.findMany({
      orderBy: { name: "asc" },
      include: { _count: { select: { employees: true } } },
    });
  }

  @Post()
  @Roles("MANAGER", "ADMIN")
  async create(@Body() body: unknown) {
    if (!isRecord(body)) {
      throw new BadRequestException("EmployeeType payload must be an object");
    }
    const practiceId = this.tenantContext.requirePracticeId();
    const rawName = body["name"];
    if (typeof rawName !== "string" || rawName.trim().length === 0) {
      throw new BadRequestException("EmployeeType name is required");
    }
    const weeklyHours = parsePositiveNumber(body["weekly_hours"], "weekly_hours");
    const capRaw = body["monthly_earnings_cap"];
    const monthlyCap =
      capRaw === null || capRaw === undefined || capRaw === ""
        ? null
        : parsePositiveNumber(capRaw, "monthly_earnings_cap");

    const existing = await this.prisma.employeeType.findFirst({
      where: { name: rawName.trim() },
    });
    if (existing) {
      throw new ConflictException(`EmployeeType '${rawName.trim()}' already exists`);
    }

    return this.prisma.employeeType.create({
      data: {
        practice_id: practiceId,
        name: rawName.trim(),
        weekly_hours: weeklyHours,
        monthly_earnings_cap: monthlyCap,
        is_minor: Boolean(body["is_minor"]),
        berufsschule_credit: Boolean(body["berufsschule_credit"]),
        notdienst_eligible: Boolean(body["notdienst_eligible"]),
      },
    });
  }

  @Patch(":id")
  @Roles("MANAGER", "ADMIN")
  async update(@Param("id") id: string, @Body() body: unknown) {
    if (!isRecord(body)) {
      throw new BadRequestException("EmployeeType payload must be an object");
    }
    const existing = await this.prisma.employeeType.findUnique({ where: { id } });
    if (!existing) {
      throw new NotFoundException("EmployeeType not found");
    }

    const data: {
      name?: string;
      weekly_hours?: number;
      monthly_earnings_cap?: number | null;
      is_minor?: boolean;
      berufsschule_credit?: boolean;
      notdienst_eligible?: boolean;
    } = {};

    if (body["name"] !== undefined) {
      if (typeof body["name"] !== "string" || body["name"].trim().length === 0) {
        throw new BadRequestException("EmployeeType name must be non-empty");
      }
      data.name = body["name"].trim();
    }
    if (body["weekly_hours"] !== undefined) {
      data.weekly_hours = parsePositiveNumber(body["weekly_hours"], "weekly_hours");
    }
    if (body["monthly_earnings_cap"] !== undefined) {
      const capRaw = body["monthly_earnings_cap"];
      data.monthly_earnings_cap =
        capRaw === null || capRaw === ""
          ? null
          : parsePositiveNumber(capRaw, "monthly_earnings_cap");
    }
    if (body["is_minor"] !== undefined) data.is_minor = Boolean(body["is_minor"]);
    if (body["berufsschule_credit"] !== undefined) {
      data.berufsschule_credit = Boolean(body["berufsschule_credit"]);
    }
    if (body["notdienst_eligible"] !== undefined) {
      data.notdienst_eligible = Boolean(body["notdienst_eligible"]);
    }

    return this.prisma.employeeType.update({
      where: { id },
      data,
    });
  }

  @Delete(":id")
  @Roles("MANAGER", "ADMIN")
  async remove(@Param("id") id: string) {
    const existing = await this.prisma.employeeType.findUnique({
      where: { id },
      include: { _count: { select: { employees: true } } },
    });
    if (!existing) {
      throw new NotFoundException("EmployeeType not found");
    }
    if (existing._count.employees > 0) {
      throw new ConflictException("Cannot delete an EmployeeType assigned to employees");
    }
    await this.prisma.employeeType.delete({ where: { id } });
    return { deleted: true, id };
  }
}
