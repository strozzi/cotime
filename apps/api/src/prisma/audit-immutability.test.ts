import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PrismaClient } from "@prisma/client";

// Integration test: needs a migrated database (DATABASE_URL_UNPOOLED). Skipped when absent.
const url = process.env["DATABASE_URL_UNPOOLED"];

describe.skipIf(!url)("audit_logs immutability", () => {
  const prisma = new PrismaClient();
  let practiceId = "";
  let auditId = "";
  const actor = "00000000-0000-4000-8000-000000000001";

  beforeAll(async () => {
    const p = await prisma.practice.create({ data: { name: "audit-test", bundesland: "BE" } });
    practiceId = p.id;
    const a = await prisma.auditLog.create({
      data: {
        practice_id: practiceId,
        actor_id: actor,
        entity: "time_entries",
        entity_id: "x",
        reason: "test",
        after: { a: 1 },
      },
    });
    auditId = a.id;
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it("allows INSERT", () => {
    expect(auditId).not.toBe("");
  });

  it("rejects UPDATE", async () => {
    await expect(
      prisma.auditLog.update({ where: { id: auditId }, data: { reason: "tampered" } }),
    ).rejects.toThrow(/immutable/i);
  });

  it("rejects DELETE", async () => {
    await expect(prisma.auditLog.delete({ where: { id: auditId } })).rejects.toThrow(/immutable/i);
  });

  it("rejects an empty reason", async () => {
    await expect(
      prisma.auditLog.create({
        data: {
          practice_id: practiceId,
          actor_id: actor,
          entity: "e",
          entity_id: "1",
          reason: " ",
        },
      }),
    ).rejects.toThrow();
  });
});
