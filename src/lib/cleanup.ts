import { config } from "./config";
import { type Db, getDb } from "./db";

/** Erases patient details some time after a reservation ends. Reservations still being held are kept. */
export async function erasePatientDetails(db: Db, now = new Date()): Promise<number> {
  const before = new Date(now.getTime() - config.patientRetentionDays * 86_400_000);
  const { count } = await db.request.updateMany({
    where: {
      patientName: { not: "" },
      reservation: { OR: [
        { status: { in: ["COMPLETED", "CANCELLED", "RELEASED", "EXPIRED"] }, updatedAt: { lt: before } },
        { status: "PENDING", expiresAt: { lt: before } },
      ] },
    },
    data: { patientName: "", contactPhone: "", locationLabel: "" },
  });
  return count;
}

let nextRun = 0;
/** Runs after normal visits, at most hourly per server. */
export async function cleanUp() {
  if (Date.now() < nextRun) return;
  nextRun = Date.now() + 3_600_000;
  try {
    await erasePatientDetails(getDb());
    await getDb().rateLimit.deleteMany({ where: { resetAt: { lt: new Date() } } });
  } catch (e) {
    console.error("clean-up failed:", e instanceof Error ? e.name : "unknown error");
  }
}
