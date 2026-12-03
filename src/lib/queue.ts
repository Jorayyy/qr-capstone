import type { Prisma } from "@/generated/prisma/client";
import { manilaParts } from "@/lib/ph-time";

/** Ticket day as a UTC-midnight calendar date for the Manila day. */
export function phQueueDay(at: Date = new Date()): Date {
  const { year, month, day } = manilaParts(at);
  return new Date(Date.UTC(year, month, day));
}

/** Next ticket number for an office on a given ticket day. Callers retry on P2002. */
async function nextQueueNumber(
  tx: Prisma.TransactionClient,
  departmentId: string,
  day: Date
): Promise<number> {
  const last = await tx.visitStop.aggregate({
    where: { departmentId, queueDay: day },
    _max: { queueNumber: true },
  });
  return (last._max.queueNumber ?? 0) + 1;
}

/**
 * Gate check-in puts every still-unqueued stop of a visit into its office
 * queue. Runs inside the caller's transaction so arrival and tickets commit
 * together.
 */
export async function enqueueVisitStops(
  tx: Prisma.TransactionClient,
  visitId: string,
  at: Date
): Promise<void> {
  const day = phQueueDay(at);
  const stops = await tx.visitStop.findMany({
    where: { visitId, queuedAt: null },
    select: { id: true, departmentId: true },
    orderBy: { departmentId: "asc" },
  });

  for (const stop of stops) {
    const queueNumber = await nextQueueNumber(tx, stop.departmentId, day);
    await tx.visitStop.update({
      where: { id: stop.id },
      data: { queueNumber, queueDay: day, queuedAt: at },
    });
  }
}
