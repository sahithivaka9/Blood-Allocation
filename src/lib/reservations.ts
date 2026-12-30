import { randomInt } from "node:crypto";
import type { Prisma } from "@/generated/prisma/client";
import type { ReservationStatus, StaffRole, Urgency } from "@/generated/prisma/enums";
import { type BloodGroup, type ComponentType, donorGroups } from "./compatibility";
import { config } from "./config";
import type { Db } from "./db";
import { STATUS_LABELS } from "./status";

export type ReserveInput = {
  patientName: string; contactPhone: string; bloodGroup: BloodGroup; component: ComponentType;
  units: number; urgency: Urgency; locationLabel: string; hospital?: string; stockId: number; userId?: number;
};
/** Who is acting. The authority covers every blood bank; everyone else only their own. */
export type StaffScope = { id: number; role: StaffRole; bloodBankId: number | null };
export const inScope = (staff: StaffScope): Prisma.ReservationWhereInput =>
  staff.role === "AUTHORITY" ? {} : { stock: { bloodBankId: staff.bloodBankId ?? -1 } };

type Tx = Prisma.TransactionClient;

/** An expected problem whose message is safe to show to the user. */
export class ReservationError extends Error {}

// No 0/O, 1/I/L: codes are read out over the phone.
const ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";
export function newReferenceCode(): string {
  const chars = Array.from({ length: 10 }, () => ALPHABET[randomInt(ALPHABET.length)]).join("");
  return `${chars.slice(0, 5)}-${chars.slice(5)}`;
}

export function expiryFor(urgency: Urgency, now: Date): Date {
  return new Date(now.getTime() + config.lockHours[urgency] * 3_600_000);
}

/** Pending locks past their time count as expired immediately, whatever the stored status. */
export function effectiveStatus(r: { status: ReservationStatus; expiresAt: Date }, now = new Date()): ReservationStatus {
  return r.status === "PENDING" && r.expiresAt <= now ? "EXPIRED" : r.status;
}

export const activeWhere = (now: Date) =>
  ({ OR: [{ status: "CONFIRMED" }, { status: "PENDING", expiresAt: { gt: now } }] }) satisfies Prisma.ReservationWhereInput;

/** Every change to stock or its reservations takes this row lock first, so they run one at a time. */
async function lockStock(tx: Tx, stockId: number) {
  const rows = await tx.$queryRaw<{ id: number; bloodBankId: number; bloodGroup: BloodGroup; component: ComponentType; unitsOnHand: number }[]>`
    SELECT id, "bloodBankId", "bloodGroup", component::text AS component, "unitsOnHand"
    FROM "Stock" WHERE id = ${stockId}::int FOR UPDATE`;
  return rows[0];
}

async function heldUnits(tx: Tx, stockId: number, now: Date): Promise<number> {
  const sum = await tx.reservation.aggregate({ _sum: { units: true }, where: { stockId, ...activeWhere(now) } });
  return sum._sum.units ?? 0;
}

export async function reserveUnits(db: Db, input: ReserveInput, now = new Date()) {
  return db.$transaction(async (tx) => {
    // One request per phone at a time, so the limit below cannot be raced.
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${input.contactPhone}))`;
    const active = await tx.reservation.count({
      where: { request: { contactPhone: input.contactPhone }, ...activeWhere(now) },
    });
    if (active >= config.maxActiveLocksPerPhone) {
      throw new ReservationError(`This phone number already has ${active} active requests. Cancel one first, or call the blood bank.`);
    }

    const stock = await lockStock(tx, input.stockId);
    if (!stock || stock.component !== input.component || !donorGroups(input.bloodGroup, input.component).includes(stock.bloodGroup)) {
      throw new ReservationError("That stock does not match this request. Please search again.");
    }
    if (stock.unitsOnHand - (await heldUnits(tx, stock.id, now)) < input.units) {
      throw new ReservationError("Someone else has just requested these units. Please choose another blood bank.");
    }
    const oldest = new Date(now.getTime() - config.maxStockAgeDays * 86_400_000);
    if (!(await tx.bloodBank.count({ where: { id: stock.bloodBankId, live: true, stockReportedAt: { gte: oldest } } }))) {
      throw new ReservationError("This blood bank has no recent stock report. Please search again.");
    }
    // Never take a request that nobody can answer.
    if (!(await tx.staffUser.count({ where: { OR: [{ role: "AUTHORITY" }, { bloodBankId: stock.bloodBankId }] } }))) {
      throw new ReservationError("Online requests are not open for this blood bank. Please call them.");
    }
    const { stockId, userId, ...request } = input;
    return tx.reservation.create({
      data: {
        referenceCode: newReferenceCode(), units: input.units, createdAt: now, expiresAt: expiryFor(input.urgency, now),
        stock: { connect: { id: stockId } }, request: { create: { ...request, createdAt: now, ...(userId ? { user: { connect: { id: userId } } } : {}) } },
      },
    });
  }, { maxWait: 10_000, timeout: 15_000 });
}

const TRANSITIONS = {
  confirm: { from: ["PENDING"], to: "CONFIRMED" },
  complete: { from: ["CONFIRMED"], to: "COMPLETED" },
  decline: { from: ["PENDING"], to: "DECLINED" },
  release: { from: ["CONFIRMED"], to: "RELEASED" },
  cancel: { from: ["PENDING", "CONFIRMED"], to: "CANCELLED" },
} as const;
export type StaffAction = "confirm" | "decline" | "complete" | "release";

async function transition(
  db: Db, where: Prisma.ReservationWhereInput, action: keyof typeof TRANSITIONS, now: Date, staffId?: number, declineReason?: string,
): Promise<number> {
  return db.$transaction(async (tx) => {
    const found = await tx.reservation.findFirst({ where, select: { id: true, stockId: true } });
    if (!found) throw new ReservationError("Request not found.");
    await lockStock(tx, found.stockId);
    // Read again now that nothing else can change it.
    const r = await tx.reservation.findUniqueOrThrow({ where: { id: found.id } });
    const { from, to } = TRANSITIONS[action];
    const status = effectiveStatus(r, now);
    if (!(from as readonly string[]).includes(status)) {
      throw new ReservationError(`This request is ${STATUS_LABELS[status].toLowerCase()}, so it can't be changed that way.`);
    }
    // Matching the old status too means a simultaneous expiry cannot be overwritten.
    const { count } = await tx.reservation.updateMany({ where: { id: r.id, status: r.status }, data: {
      status: to, ...(action === "confirm" || action === "decline" ? { decidedById: staffId, decidedAt: now, declineReason } : {}),
    } });
    if (!count) throw new ReservationError("This request has just changed. Please check it again.");
    if (action === "complete") {
      await tx.stock.update({ where: { id: r.stockId }, data: { unitsOnHand: { decrement: r.units }, staffUpdatedAt: now } });
      await tx.stockChange.create({ data: { stockId: r.stockId, staffId: staffId!, change: -r.units, reason: `Completed ${r.referenceCode}` } });
    }
    return r.id;
  }, { maxWait: 10_000, timeout: 15_000 });
}

/** Only the person who reserved can cancel. If no account owns it any more, the code is enough. */
export const cancelByCode = (db: Db, referenceCode: string, userId: number | null, now = new Date()) =>
  transition(db, { referenceCode, request: { OR: [{ userId: null }, ...(userId ? [{ userId }] : [])] } }, "cancel", now);

/** The scope is part of the lookup, so blood bank staff can never touch another bank's requests. */
export const staffAction = (
  db: Db, staff: StaffScope, reservationId: number, action: StaffAction, now = new Date(), declineReason?: string,
) => transition(db, { AND: [{ id: reservationId }, inScope(staff)] }, action, now, staff.id, declineReason);

export async function setStock(
  db: Db, staff: { id: number; bloodBankId: number },
  input: { component: ComponentType; bloodGroup: BloodGroup; units: number; previous: number }, now = new Date(),
) {
  await db.$transaction(async (tx) => {
    const key = { bloodBankId: staff.bloodBankId, component: input.component, bloodGroup: input.bloodGroup };
    const row = await tx.stock.upsert({
      where: { bloodBankId_component_bloodGroup: key }, create: { ...key, unitsOnHand: 0 }, update: {},
    });
    const stock = await lockStock(tx, row.id);
    if (stock.unitsOnHand !== input.previous) {
      throw new ReservationError("Stock changed while you were editing. Check the new number and try again.");
    }
    const held = await heldUnits(tx, row.id, now);
    if (input.units < held) {
      throw new ReservationError(`${held} units are reserved. Decline or release a request before going below that.`);
    }
    if (input.units === stock.unitsOnHand) return;
    await tx.stock.update({ where: { id: row.id }, data: { unitsOnHand: input.units, staffUpdatedAt: now } });
    await tx.stockChange.create({
      data: { stockId: row.id, staffId: staff.id, change: input.units - stock.unitsOnHand, reason: "Stock updated by staff" },
    });
  }, { maxWait: 10_000, timeout: 15_000 });
}
