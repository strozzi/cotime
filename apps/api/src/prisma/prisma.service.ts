import { Inject, Injectable, OnModuleDestroy, OnModuleInit } from "@nestjs/common";
import { PrismaClient } from "@prisma/client";
import { TenantContextService } from "../context/tenant-context.service";
import { createTenantPrismaClient, type TenantPrismaClient } from "./tenant-extension";

@Injectable()
export class PrismaService implements OnModuleInit, OnModuleDestroy {
  readonly raw: PrismaClient;
  readonly db: TenantPrismaClient;

  constructor(@Inject(TenantContextService) private readonly tenantContext: TenantContextService) {
    this.raw = new PrismaClient();
    this.db = createTenantPrismaClient(this.raw, () => this.tenantContext.requirePracticeId());
  }

  async onModuleInit(): Promise<void> {
    await this.raw.$connect();
  }

  async onModuleDestroy(): Promise<void> {
    await this.raw.$disconnect();
  }

  get practice() {
    return this.db.practice;
  }

  get location() {
    return this.db.location;
  }

  get employeeType() {
    return this.db.employeeType;
  }

  get employee() {
    return this.db.employee;
  }

  get timeEntry() {
    return this.db.timeEntry;
  }

  get breakEntry() {
    return this.db.breakEntry;
  }

  get shiftPlan() {
    return this.db.shiftPlan;
  }

  get leaveRequest() {
    return this.db.leaveRequest;
  }

  get publicHoliday() {
    return this.db.publicHoliday;
  }

  get complianceAlert() {
    return this.db.complianceAlert;
  }

  get auditLog() {
    return this.db.auditLog;
  }
}
