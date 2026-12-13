import { NotFoundException } from "@nestjs/common";
import { PrismaClient } from "@prisma/client";

type UnknownRecord = Record<string, unknown>;

const UNIQUE_READ_OPS = new Set(["findUnique", "findUniqueOrThrow"]);
const UNIQUE_WRITE_OPS = new Set(["update", "delete"]);

const WHERE_FILTER_OPS = new Set([
  "findFirst",
  "findFirstOrThrow",
  "findMany",
  "count",
  "aggregate",
  "groupBy",
  "updateMany",
  "deleteMany",
]);

const CREATE_OPS = new Set(["create", "createMany", "createManyAndReturn"]);

function isRecord(value: unknown): value is UnknownRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function tenantFieldFor(model: string): "id" | "practice_id" {
  return model === "Practice" ? "id" : "practice_id";
}

function scopeWhere(
  existingWhere: unknown,
  tenantField: "id" | "practice_id",
  practiceId: string,
): UnknownRecord {
  const tenantFilter: UnknownRecord = { [tenantField]: practiceId };
  if (!isRecord(existingWhere) || Object.keys(existingWhere).length === 0) {
    return tenantFilter;
  }
  return { AND: [existingWhere, tenantFilter] };
}

function scopeUniqueWhere(
  existingWhere: unknown,
  tenantField: "id" | "practice_id",
  practiceId: string,
  model: string,
): UnknownRecord {
  if (!isRecord(existingWhere)) {
    return { [tenantField]: practiceId };
  }
  if (tenantField in existingWhere && existingWhere[tenantField] !== practiceId) {
    throw new NotFoundException(`${model} not found`);
  }
  return { ...existingWhere, [tenantField]: practiceId };
}

function scopeCreateData(
  data: unknown,
  tenantField: "id" | "practice_id",
  practiceId: string,
): unknown {
  if (Array.isArray(data)) {
    return data.map((item) => scopeCreateData(item, tenantField, practiceId));
  }
  if (isRecord(data)) {
    const copy: UnknownRecord = { ...data, [tenantField]: practiceId };
    if (tenantField === "practice_id" && "practice" in copy) {
      delete copy["practice"];
    }
    return copy;
  }
  return data;
}

export function createTenantPrismaClient(base: PrismaClient, getPracticeId: () => string) {
  return base.$extends({
    query: {
      $allModels: {
        async $allOperations({ model, operation, args, query }) {
          const practiceId = getPracticeId();
          const tenantField = tenantFieldFor(model);
          const argsRecord: UnknownRecord = isRecord(args) ? { ...args } : {};

          if (UNIQUE_READ_OPS.has(operation)) {
            const result: unknown = await query(args);
            if (result === null || result === undefined) {
              return result;
            }
            if (!isRecord(result) || result[tenantField] !== practiceId) {
              if (operation === "findUniqueOrThrow") {
                throw new NotFoundException(`${model} not found`);
              }
              return null;
            }
            return result;
          }

          if (UNIQUE_WRITE_OPS.has(operation)) {
            argsRecord["where"] = scopeUniqueWhere(
              argsRecord["where"],
              tenantField,
              practiceId,
              model,
            );
            return query(argsRecord as typeof args);
          }

          if (WHERE_FILTER_OPS.has(operation)) {
            argsRecord["where"] = scopeWhere(argsRecord["where"], tenantField, practiceId);
            return query(argsRecord as typeof args);
          }

          if (CREATE_OPS.has(operation)) {
            argsRecord["data"] = scopeCreateData(argsRecord["data"], tenantField, practiceId);
            return query(argsRecord as typeof args);
          }

          if (operation === "upsert") {
            argsRecord["where"] = scopeUniqueWhere(
              argsRecord["where"],
              tenantField,
              practiceId,
              model,
            );
            argsRecord["create"] = scopeCreateData(argsRecord["create"], tenantField, practiceId);
            if (isRecord(argsRecord["update"])) {
              const updateCopy: UnknownRecord = { ...argsRecord["update"] };
              delete updateCopy[tenantField];
              if (tenantField === "practice_id") {
                delete updateCopy["practice"];
              }
              argsRecord["update"] = updateCopy;
            }
            return query(argsRecord as typeof args);
          }

          return query(args);
        },
      },
    },
  });
}

export type TenantPrismaClient = ReturnType<typeof createTenantPrismaClient>;
