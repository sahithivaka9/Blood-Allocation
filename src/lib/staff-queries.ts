import type { Db } from "./db";
import { activeWhere } from "./reservations";

/** Finished requests for one blood bank only, newest first. */
export function pastRequests(db: Db, bloodBankId: number, now = new Date()) {
  return db.reservation.findMany({
    where: { stock: { bloodBankId }, NOT: activeWhere(now) },
    include: { request: true, stock: { select: { bloodGroup: true, component: true } } },
    orderBy: { createdAt: "desc" }, take: 100,
  });
}

/** Active requests for one blood bank only: emergencies first, then soonest to expire. */
export function activeRequests(db: Db, bloodBankId: number, now = new Date()) {
  return db.reservation.findMany({
    where: { stock: { bloodBankId }, ...activeWhere(now) },
    include: { request: true, stock: { select: { bloodGroup: true, component: true } } },
    orderBy: [{ request: { urgency: "asc" } }, { expiresAt: "asc" }], // EMERGENCY is declared before NORMAL
    take: 200,
  });
}
