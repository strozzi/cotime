import { Body, Controller, Inject, Post } from "@nestjs/common";
import type { AuditLog } from "@prisma/client";
import { Roles } from "../auth/decorators";
import { AuditLogService, ManualEditDto } from "./audit-log.service";

@Controller("audit")
export class AuditController {
  constructor(@Inject(AuditLogService) private readonly auditLogService: AuditLogService) {}

  @Post("manual-edit")
  @Roles("MANAGER", "ADMIN")
  recordManualEdit(@Body() body: ManualEditDto): Promise<AuditLog> {
    return this.auditLogService.recordManualEdit(body);
  }
}
