import { config } from "./config";
import { type Db, getDb } from "./db";
import { notify } from "./notifications";

/** Erases patient details some time after a reservation ends. Reservations still being held are kept. */
export async function erasePatientDetails(db: Db, now = new Date()): Promise<number> {
  const before = new Date(now.getTime() - config.patientRetentionDays * 86_400_000);
  const { count } = await db.request.updateMany({
    where: {
      patientName: { not: "" },
      reservation: { OR: [
        { status: { in: ["COMPLETED", "CANCELLED", "DECLINED", "RELEASED", "EXPIRED"] }, updatedAt: { lt: before } },
        { status: "PENDING", expiresAt: { lt: before } },
      ] },
    },
    data: { patientName: "", contactPhone: "", locationLabel: "", hospital: "" },
  });
  return count;
}

/**
 * Marks overdue locks as expired and returns their ids. Each id is returned once only, so
 * each person gets one email. Units were already free the moment the lock ran out.
 */
export async function expireOverdue(db: Db, now = new Date()): Promise<number[]> {
  const rows = await db.reservation.updateManyAndReturn({
    where: { status: "PENDING", expiresAt: { lte: now } }, data: { status: "EXPIRED" }, select: { id: true },
  });
  return rows.map((r) => r.id);
}

let nextExpiry = 0;
let nextErase = 0;
/** Runs after normal visits: expiry at most once a minute, erasing at most once an hour. */
export async function cleanUp() {
  try {
    if (Date.now() < nextExpiry) return;
    nextExpiry = Date.now() + 60_000;
    for (const id of await expireOverdue(getDb())) await notify(getDb(), id);
    if (Date.now() < nextErase) return;
    nextErase = Date.now() + 3_600_000;
    await erasePatientDetails(getDb());
    await getDb().loginCode.deleteMany({ where: { expiresAt: { lt: new Date() } } });
    await getDb().rateLimit.deleteMany({ where: { resetAt: { lt: new Date() } } });
  } catch (e) {
    console.error("clean-up failed:", e instanceof Error ? e.name : "unknown error");
  }
}
