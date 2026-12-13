import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

export const DEFAULT_EMPLOYEE_TYPES = [
  {
    name: "Vollzeit",
    weekly_hours: 40,
    monthly_earnings_cap: null,
    is_minor: false,
    berufsschule_credit: false,
    notdienst_eligible: true,
  },
  {
    name: "Teilzeit",
    weekly_hours: 20,
    monthly_earnings_cap: null,
    is_minor: false,
    berufsschule_credit: false,
    notdienst_eligible: false,
  },
  {
    name: "Minijob",
    weekly_hours: 10,
    monthly_earnings_cap: 603,
    is_minor: false,
    berufsschule_credit: false,
    notdienst_eligible: false,
  },
  {
    name: "Auszubildende",
    weekly_hours: 40,
    monthly_earnings_cap: null,
    is_minor: false,
    berufsschule_credit: true,
    notdienst_eligible: false,
  },
  {
    name: "Auszubildende (minderjährig)",
    weekly_hours: 40,
    monthly_earnings_cap: null,
    is_minor: true,
    berufsschule_credit: true,
    notdienst_eligible: false,
  },
] as const;

async function main(): Promise<void> {
  // Synthetic demo practice only; no real personal data.
  const existing = await prisma.practice.findFirst({ where: { name: "Demo Praxis München" } });
  const practice =
    existing ??
    (await prisma.practice.create({ data: { name: "Demo Praxis München", bundesland: "BY" } }));

  for (const t of DEFAULT_EMPLOYEE_TYPES) {
    await prisma.employeeType.upsert({
      where: { practice_id_name: { practice_id: practice.id, name: t.name } },
      update: {},
      create: { practice_id: practice.id, ...t },
    });
  }
}

main()
  .catch((e: unknown) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
