import type { Db } from "./db";
import { activeWhere, inScope, type StaffScope } from "./reservations";

const include = {
  request: true,
  stock: { select: {
    bloodGroup: true, component: true, unitsOnHand: true,
    bloodBank: { select: { name: true, city: true, state: true, phone: true, stockReportedAt: true } },
  } },
} as const;

/** Finished requests this person may see, newest first. */
export function pastRequests(db: Db, staff: StaffScope, now = new Date()) {
  return db.reservation.findMany({ where: { AND: [inScope(staff), { NOT: activeWhere(now) }] }, include, orderBy: { createdAt: "desc" }, take: 100 });
}

/** Active requests this person may see: emergencies first, then soonest to expire. */
export function activeRequests(db: Db, staff: StaffScope, now = new Date()) {
  return db.reservation.findMany({
    where: { AND: [inScope(staff), activeWhere(now)] }, include,
    orderBy: [{ request: { urgency: "asc" } }, { expiresAt: "asc" }], // EMERGENCY is declared before NORMAL
    take: 200,
  });
}
