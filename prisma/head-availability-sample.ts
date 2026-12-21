import type { PrismaClient } from "../src/generated/prisma/client";

type SampleDepartment = { id: string; contactPerson: string | null };

const DAY_MS = 86_400_000;

function manilaTodayUtcMidnight(): Date {
  const manila = new Date(Date.now() + 8 * 60 * 60 * 1000);
  return new Date(Date.UTC(manila.getUTCFullYear(), manila.getUTCMonth(), manila.getUTCDate()));
}

function addDays(date: Date, days: number): Date {
  return new Date(date.getTime() + days * DAY_MS);
}

function nextWeekday(date: Date): Date {
  let day = new Date(date.getTime());
  while (day.getUTCDay() === 0 || day.getUTCDay() === 6) day = addDays(day, 1);
  return day;
}

function addWeekdays(date: Date, count: number): Date {
  let day = new Date(date.getTime());
  let added = 0;
  while (added < count) {
    day = addDays(day, 1);
    if (day.getUTCDay() !== 0 && day.getUTCDay() !== 6) added += 1;
  }
  return day;
}

type SampleEntry = {
  type: "ON_LEAVE" | "OUT";
  allDay: boolean;
  startDate: Date;
  endDate: Date;
  startMinute: number | null;
  endMinute: number | null;
};

function sampleEntries(today: Date): SampleEntry[] {
  const leaveStart = nextWeekday(addDays(today, 2));
  const outStart = nextWeekday(addDays(today, 3));
  const partialDay = nextWeekday(addDays(today, 5));
  const tripStart = nextWeekday(addDays(today, 7));
  return [
    {
      type: "ON_LEAVE",
      allDay: true,
      startDate: leaveStart,
      endDate: addWeekdays(leaveStart, 1),
      startMinute: null,
      endMinute: null,
    },
    {
      type: "OUT",
      allDay: true,
      startDate: outStart,
      endDate: outStart,
      startMinute: null,
      endMinute: null,
    },
    {
      type: "OUT",
      allDay: false,
      startDate: partialDay,
      endDate: partialDay,
      startMinute: 8 * 60,
      endMinute: 12 * 60,
    },
    {
      type: "ON_LEAVE",
      allDay: true,
      startDate: tripStart,
      endDate: addWeekdays(tripStart, 2),
      startMinute: null,
      endMinute: null,
    },
  ];
}

/** Adds one sample head leave/out-of-office entry to departments that have none scheduled. */
export async function seedHeadAvailability(
  prisma: PrismaClient,
  departments: SampleDepartment[],
  createdById?: string
): Promise<number> {
  if (departments.length === 0) return 0;
  const today = manilaTodayUtcMidnight();
  const windowEnd = addDays(today, 59);
  const entries = sampleEntries(today);
  let created = 0;

  for (const [index, department] of departments.entries()) {
    if (!department.contactPerson?.trim()) continue;
    const existing = await prisma.departmentClosure.findFirst({
      where: {
        departmentId: department.id,
        scope: "HEAD",
        type: { in: ["ON_LEAVE", "OUT"] },
        startDate: { lte: windowEnd },
        endDate: { gte: today },
      },
      select: { id: true },
    });
    if (existing) continue;

    await prisma.departmentClosure.create({
      data: {
        departmentId: department.id,
        scope: "HEAD",
        ...entries[index % entries.length],
        createdById,
      },
    });
    created += 1;
  }

  return created;
}
