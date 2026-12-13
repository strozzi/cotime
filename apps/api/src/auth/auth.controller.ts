import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Inject,
  NotFoundException,
  Post,
} from "@nestjs/common";
import { ConfigService } from "../config/config.service";
import { TenantContextService } from "../context/tenant-context.service";
import { PrismaService } from "../prisma/prisma.service";
import { Public } from "./decorators";
import { signJwt } from "./jwt";

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

@Controller("auth")
export class AuthController {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(ConfigService) private readonly config: ConfigService,
    @Inject(TenantContextService) private readonly tenantContext: TenantContextService,
  ) {}

  @Public()
  @Get("demo-users")
  async listDemoUsers() {
    const practice = await this.prisma.raw.practice.findFirst({
      where: { name: "Demo Praxis München" },
    });
    if (!practice) {
      return [];
    }
    return this.prisma.raw.employee.findMany({
      where: { practice_id: practice.id, active: true },
      orderBy: [{ role: "asc" }, { last_name: "asc" }],
      select: {
        id: true,
        practice_id: true,
        first_name: true,
        last_name: true,
        email: true,
        role: true,
        vacation_days_per_year: true,
        employee_type: {
          select: {
            id: true,
            name: true,
            weekly_hours: true,
            is_minor: true,
            monthly_earnings_cap: true,
            berufsschule_credit: true,
            notdienst_eligible: true,
          },
        },
        practice: {
          select: {
            id: true,
            name: true,
            bundesland: true,
          },
        },
      },
    });
  }

  @Public()
  @Post("login")
  async login(@Body() body: unknown) {
    if (!isRecord(body)) {
      throw new BadRequestException("Login payload must be an object");
    }
    const email = typeof body["email"] === "string" ? body["email"].trim().toLowerCase() : "";
    const employeeId = typeof body["employeeId"] === "string" ? body["employeeId"].trim() : "";
    if (!email && !employeeId) {
      throw new BadRequestException("Provide email or employeeId");
    }

    const employee = await this.prisma.raw.employee.findFirst({
      where: {
        active: true,
        ...(employeeId ? { id: employeeId } : { email }),
      },
      include: {
        employee_type: true,
        practice: true,
      },
    });

    if (!employee) {
      throw new NotFoundException("Employee not found");
    }

    const token = signJwt(
      {
        sub: employee.id,
        practiceId: employee.practice_id,
        role: employee.role,
        email: employee.email,
      },
      this.config.jwtSecret,
      86400,
    );

    return {
      token,
      employee,
      practice: employee.practice,
    };
  }

  @Get("me")
  async me() {
    const user = this.tenantContext.requireUser();
    const employee = await this.prisma.employee.findUnique({
      where: { id: user.sub },
      include: {
        employee_type: true,
        practice: {
          include: {
            public_holidays: { orderBy: { date: "asc" } },
          },
        },
      },
    });
    if (!employee) {
      throw new NotFoundException("Authenticated employee not found");
    }
    return employee;
  }
}
