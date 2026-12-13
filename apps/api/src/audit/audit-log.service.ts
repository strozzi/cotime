import { BadRequestException, Inject, Injectable } from "@nestjs/common";
import type { AuditLog, Prisma } from "@prisma/client";
import { TenantContextService } from "../context/tenant-context.service";
import { PrismaService } from "../prisma/prisma.service";

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isJsonValue(value: unknown): value is Prisma.InputJsonValue {
  if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") {
    return typeof value !== "number" || Number.isFinite(value);
  }
  if (Array.isArray(value)) {
    return value.every((item) => item === null || isJsonValue(item));
  }
  if (isPlainRecord(value)) {
    return Object.values(value).every((v) => v === undefined || v === null || isJsonValue(v));
  }
  return false;
}

export interface ManualEditInput {
  entity: string;
  entityId: string;
  reason: string;
  approverId: string;
  before?: Prisma.InputJsonValue;
  after?: Prisma.InputJsonValue;
}

export class ManualEditDto implements ManualEditInput {
  entity!: string;
  entityId!: string;
  reason!: string;
  approverId!: string;
  before?: Prisma.InputJsonValue;
  after?: Prisma.InputJsonValue;

  static validate(input: unknown): ManualEditDto {
    if (!isPlainRecord(input)) {
      throw new BadRequestException("Manual edit payload must be an object");
    }

    const rawEntity = input["entity"];
    if (typeof rawEntity !== "string" || rawEntity.trim().length === 0) {
      throw new BadRequestException("Manual edit requires a non-empty entity");
    }

    const rawEntityId = input["entityId"];
    if (typeof rawEntityId !== "string" || rawEntityId.trim().length === 0) {
      throw new BadRequestException("Manual edit requires a non-empty entityId");
    }

    const rawReason = input["reason"];
    if (typeof rawReason !== "string" || rawReason.trim().length === 0) {
      throw new BadRequestException("Manual edit requires a non-empty reason");
    }

    const rawApproverId = input["approverId"];
    if (typeof rawApproverId !== "string" || !UUID_REGEX.test(rawApproverId.trim())) {
      throw new BadRequestException(
        "Manual edit requires manager approval (valid approverId UUID)",
      );
    }

    const dto = new ManualEditDto();
    dto.entity = rawEntity.trim();
    dto.entityId = rawEntityId.trim();
    dto.reason = rawReason.trim();
    dto.approverId = rawApproverId.trim();

    if (input["before"] !== undefined && input["before"] !== null) {
      if (!isJsonValue(input["before"])) {
        throw new BadRequestException("Invalid JSON value for before");
      }
      dto.before = input["before"];
    }

    if (input["after"] !== undefined && input["after"] !== null) {
      if (!isJsonValue(input["after"])) {
        throw new BadRequestException("Invalid JSON value for after");
      }
      dto.after = input["after"];
    }

    return dto;
  }
}

@Injectable()
export class AuditLogService {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(TenantContextService) private readonly tenantContext: TenantContextService,
  ) {}

  async recordManualEdit(input: unknown): Promise<AuditLog> {
    const dto = ManualEditDto.validate(input);
    const user = this.tenantContext.requireUser();

    return this.prisma.auditLog.create({
      data: {
        practice_id: user.practiceId,
        actor_id: user.sub,
        entity: dto.entity,
        entity_id: dto.entityId,
        reason: dto.reason,
        approver_id: dto.approverId,
        ...(dto.before !== undefined ? { before: dto.before } : {}),
        ...(dto.after !== undefined ? { after: dto.after } : {}),
      },
    });
  }
}
