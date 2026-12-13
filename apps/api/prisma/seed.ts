import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

export const DEFAULT_EMPLOYEE_TYPES = [
  {
    name: "Vollzeit MFA",
    weekly_hours: 38.5,
    monthly_earnings_cap: null,
    is_minor: false,
    berufsschule_credit: false,
    notdienst_eligible: false,
  },
  {
    name: "Teilzeit",
    weekly_hours: 25,
    monthly_earnings_cap: null,
    is_minor: false,
    berufsschule_credit: false,
    notdienst_eligible: false,
  },
  {
    name: "Minijob",
    weekly_hours: 10,
    monthly_earnings_cap: 556,
    is_minor: false,
    berufsschule_credit: false,
    notdienst_eligible: false,
  },
  {
    name: "Azubi <18y",
    weekly_hours: 40,
    monthly_earnings_cap: null,
    is_minor: true,
    berufsschule_credit: true,
    notdienst_eligible: false,
  },
  {
    name: "Angestellter Arzt",
    weekly_hours: 40,
    monthly_earnings_cap: null,
    is_minor: false,
    berufsschule_credit: false,
    notdienst_eligible: true,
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
