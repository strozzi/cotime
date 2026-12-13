import { PrismaClient, type Role } from "@prisma/client";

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

const DEMO_EMPLOYEES: ReadonlyArray<{
  first_name: string;
  last_name: string;
  email: string;
  role: Role;
  typeName: (typeof DEFAULT_EMPLOYEE_TYPES)[number]["name"];
  birth_date: string;
  vacation_days_per_year: number;
}> = [
  {
    first_name: "Martin",
    last_name: "Weber",
    email: "weber@praxis-muenchen.de",
    role: "ADMIN",
    typeName: "Angestellter Arzt",
    birth_date: "1978-04-12",
    vacation_days_per_year: 30,
  },
  {
    first_name: "Sarah",
    last_name: "Müller",
    email: "mueller@praxis-muenchen.de",
    role: "MANAGER",
    typeName: "Vollzeit MFA",
    birth_date: "1991-08-22",
    vacation_days_per_year: 30,
  },
  {
    first_name: "Laura",
    last_name: "Becker",
    email: "becker@praxis-muenchen.de",
    role: "EMPLOYEE",
    typeName: "Teilzeit",
    birth_date: "1994-11-03",
    vacation_days_per_year: 24,
  },
  {
    first_name: "Aylin",
    last_name: "Kaya",
    email: "kaya@praxis-muenchen.de",
    role: "EMPLOYEE",
    typeName: "Minijob",
    birth_date: "1999-02-19",
    vacation_days_per_year: 12,
  },
  {
    first_name: "Jonas",
    last_name: "Fischer",
    email: "fischer@praxis-muenchen.de",
    role: "EMPLOYEE",
    typeName: "Azubi <18y",
    birth_date: "2010-06-01",
    vacation_days_per_year: 28,
  },
];

async function main(): Promise<void> {
  // Synthetic demo practice only; no real personal data.
  const existing = await prisma.practice.findFirst({ where: { name: "Demo Praxis München" } });
  const practice =
    existing ??
    (await prisma.practice.create({ data: { name: "Demo Praxis München", bundesland: "BY" } }));

  const locationExisting = await prisma.location.findFirst({
    where: { practice_id: practice.id, name: "Hauptstandort München" },
  });
  const location =
    locationExisting ??
    (await prisma.location.create({
      data: {
        practice_id: practice.id,
        name: "Hauptstandort München",
        bundesland: practice.bundesland,
      },
    }));

  const typeMap = new Map<string, string>();
  for (const t of DEFAULT_EMPLOYEE_TYPES) {
    const row = await prisma.employeeType.upsert({
      where: { practice_id_name: { practice_id: practice.id, name: t.name } },
      update: {},
      create: { practice_id: practice.id, ...t },
    });
    typeMap.set(row.name, row.id);
  }

  for (const emp of DEMO_EMPLOYEES) {
    const typeId = typeMap.get(emp.typeName);
    if (!typeId) continue;
    await prisma.employee.upsert({
      where: { practice_id_email: { practice_id: practice.id, email: emp.email } },
      update: {},
      create: {
        practice_id: practice.id,
        location_id: location.id,
        employee_type_id: typeId,
        first_name: emp.first_name,
        last_name: emp.last_name,
        email: emp.email,
        role: emp.role,
        birth_date: new Date(`${emp.birth_date}T00:00:00.000Z`),
        vacation_days_per_year: emp.vacation_days_per_year,
      },
    });
  }

  const holidayDefaults = [
    { date: "2026-08-15", name: "Mariä Himmelfahrt", day_fraction: 1.0 },
    { date: "2026-12-24", name: "Heiligabend", day_fraction: 0.5 },
    { date: "2026-12-31", name: "Silvester", day_fraction: 0.5 },
  ];
  for (const h of holidayDefaults) {
    await prisma.publicHoliday.upsert({
      where: {
        practice_id_date: {
          practice_id: practice.id,
          date: new Date(`${h.date}T00:00:00.000Z`),
        },
      },
      update: {},
      create: {
        practice_id: practice.id,
        date: new Date(`${h.date}T00:00:00.000Z`),
        name: h.name,
        day_fraction: h.day_fraction,
      },
    });
  }

  // Seed realistic sample entries in Dec 2026 for Sarah Müller if none exist yet.
  const mueller = await prisma.employee.findUnique({
    where: { practice_id_email: { practice_id: practice.id, email: "mueller@praxis-muenchen.de" } },
  });
  if (mueller) {
    const entryCount = await prisma.timeEntry.count({
      where: { practice_id: practice.id, employee_id: mueller.id },
    });
    if (entryCount === 0) {
      await prisma.timeEntry.create({
        data: {
          practice_id: practice.id,
          employee_id: mueller.id,
          clock_in_utc: new Date("2026-12-07T06:45:00.000Z"),
          clock_out_utc: new Date("2026-12-07T15:15:00.000Z"),
          break_entries: {
            create: {
              practice_id: practice.id,
              start_utc: new Date("2026-12-07T11:00:00.000Z"),
              end_utc: new Date("2026-12-07T11:30:00.000Z"),
            },
          },
        },
      });
      await prisma.timeEntry.create({
        data: {
          practice_id: practice.id,
          employee_id: mueller.id,
          clock_in_utc: new Date("2026-12-08T06:50:00.000Z"),
          clock_out_utc: new Date("2026-12-08T15:00:00.000Z"),
          break_entries: {
            create: {
              practice_id: practice.id,
              start_utc: new Date("2026-12-08T11:00:00.000Z"),
              end_utc: new Date("2026-12-08T11:20:00.000Z"),
            },
          },
        },
      });
      await prisma.complianceAlert.create({
        data: {
          practice_id: practice.id,
          employee_id: mueller.id,
          code: "BREAK_TOO_SHORT",
          severity: "RED",
          message: "Mindestens 30 Minuten Pause erforderlich (Blöcke ab 15 Minuten).",
          occurred_at: new Date("2026-12-08T15:00:00.000Z"),
        },
      });
      await prisma.timeEntry.create({
        data: {
          practice_id: practice.id,
          employee_id: mueller.id,
          clock_in_utc: new Date("2026-12-10T06:45:00.000Z"),
          clock_out_utc: new Date("2026-12-10T15:15:00.000Z"),
          break_entries: {
            create: {
              practice_id: practice.id,
              start_utc: new Date("2026-12-10T11:00:00.000Z"),
              end_utc: new Date("2026-12-10T11:45:00.000Z"),
            },
          },
        },
      });
    }
  }
}

main()
  .catch((e: unknown) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
