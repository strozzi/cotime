import { Body, Controller, Get, Inject, Post } from "@nestjs/common";
import type { AuditLog } from "@prisma/client";
import { Roles } from "../auth/decorators";
import { PrismaService } from "../prisma/prisma.service";
import { AuditLogService, ManualEditDto } from "./audit-log.service";

@Controller("audit")
export class AuditController {
  constructor(
    @Inject(AuditLogService) private readonly auditLogService: AuditLogService,
    @Inject(PrismaService) private readonly prisma: PrismaService,
  ) {}

  @Get()
  listRecent(): Promise<AuditLog[]> {
    return this.prisma.auditLog.findMany({
      orderBy: { created_at: "desc" },
      take: 50,
    });
  }

  @Post("manual-edit")
  @Roles("MANAGER", "ADMIN")
  recordManualEdit(@Body() body: ManualEditDto): Promise<AuditLog> {
    return this.auditLogService.recordManualEdit(body);
  }
}
