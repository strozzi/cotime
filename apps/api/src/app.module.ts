import { Module } from "@nestjs/common";
import { APP_GUARD, APP_PIPE } from "@nestjs/core";
import { AuditController } from "./audit/audit.controller";
import { AuditLogService } from "./audit/audit-log.service";
import { AuthController } from "./auth/auth.controller";
import { JwtAuthGuard } from "./auth/jwt-auth.guard";
import { RolesGuard } from "./auth/roles.guard";
import { GlobalValidationPipe } from "./common/validation.pipe";
import { ConfigModule } from "./config/config.module";
import { EmployeesController } from "./employees/employees.controller";
import { HealthController } from "./health/health.controller";
import { PrismaModule } from "./prisma/prisma.module";
import {
  EmployeeTypesController,
  PracticeController,
} from "./settings/practice-settings.controller";
import { TimeTrackingController } from "./time-tracking/time-tracking.controller";
import { TimeTrackingService } from "./time-tracking/time-tracking.service";

@Module({
  imports: [ConfigModule, PrismaModule],
  controllers: [
    HealthController,
    AuthController,
    PracticeController,
    EmployeeTypesController,
    TimeTrackingController,
    AuditController,
    EmployeesController,
  ],
  providers: [
    AuditLogService,
    TimeTrackingService,
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: RolesGuard },
    { provide: APP_PIPE, useClass: GlobalValidationPipe },
  ],
})
export class AppModule {}
