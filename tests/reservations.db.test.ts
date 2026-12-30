import "dotenv/config";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createDb } from "@/lib/db";
import { findBlood } from "@/lib/matching";
import { cancelByCode, reserveUnits, ReservationError, setStock, staffAction } from "@/lib/reservations";
import { activeRequests } from "@/lib/staff-queries";

const db = createDb(process.env.TEST_DATABASE_URL);
const now = new Date("2026-01-01T00:00:00Z");
const later = (hours: number, ms = 0) => new Date(now.getTime() + hours * 3_600_000 + ms);
const delhi = { latitude: 28.6, longitude: 77.2 };
let stockId: number;
let staff: { id: number; bloodBankId: number };
let otherStaff: typeof staff;

async function addBank(sourceId: string, latitude: number, unitsOnHand: number, bloodGroup = "O+") {
  return db.bloodBank.create({
    data: { sourceId, name: sourceId, address: "", city: "", district: "", state: "", phone: "01123456789", latitude, longitude: 77.2,
      locationSource: "DIRECTORY", live: true, stockReportedAt: new Date("2026-01-10T00:00:00Z"), stock: { create: { bloodGroup, component: "RED_CELLS", unitsOnHand } } },
    include: { stock: true },
  });
}
let phone = 9000000000;
const book = (units: number, extra: Partial<Parameters<typeof reserveUnits>[1]> = {}, at = now) => reserveUnits(db, {
  patientName: "Test Patient", contactPhone: String(phone++), bloodGroup: "O+", component: "RED_CELLS", units, urgency: "NORMAL",
  locationLabel: "Delhi", stockId, ...extra,
}, at);
const search = (units: number, at = now) => findBlood(db, { ...delhi, bloodGroup: "O+", component: "RED_CELLS", units }, at);
const available = async (at = now) => (await search(1, at)).exact[0]?.options[0].available ?? 0;

beforeEach(async () => {
  await db.$executeRaw`TRUNCATE "BloodBank", "Stock", "Request", "Reservation", "StaffUser", "StockChange" RESTART IDENTITY CASCADE`;
  const bank = await addBank("near", 28.61, 5);
  const other = await addBank("other", 12, 0);
  stockId = bank.stock[0].id;
  staff = await db.staffUser.create({ data: { email: "a@example.com", passwordHash: "", bloodBankId: bank.id } });
  otherStaff = await db.staffUser.create({ data: { email: "b@example.com", passwordHash: "", bloodBankId: other.id } });
});
afterAll(() => db.$disconnect());

describe("two people at once", () => {
  it("gives the last units to exactly one of two simultaneous requests, 20 times over", async () => {
    for (let round = 0; round < 20; round++) {
      const results = await Promise.allSettled([book(5), book(5)]);
      const won = results.filter((r) => r.status === "fulfilled");
      const lost = results.filter((r) => r.status === "rejected");
      expect(won).toHaveLength(1);
      expect(lost[0].reason).toBeInstanceOf(ReservationError);
      expect(await available()).toBe(0);
      await cancelByCode(db, won[0].value.referenceCode, null, now);
    }
  });
  it("never oversells when 12 people want 2 of 5 units", async () => {
    const results = await Promise.allSettled(Array.from({ length: 12 }, () => book(2)));
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(2);
    expect(await available()).toBe(1);
  });
  it("applies the phone limit even to simultaneous requests", async () => {
    const results = await Promise.allSettled(Array.from({ length: 5 }, () => book(1, { contactPhone: "9999999999" })));
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(3);
  });
});

describe("lock expiry", () => {
  it("lasts 2 hours for emergencies and 24 hours for normal requests", async () => {
    expect((await book(1, { urgency: "EMERGENCY" })).expiresAt).toEqual(later(2));
    expect((await book(1)).expiresAt).toEqual(later(24));
  });
  it("returns units at the exact expiry time, and someone else can reserve them", async () => {
    const lock = await book(5, { urgency: "EMERGENCY" });
    expect(await available(later(2, -1))).toBe(0);
    await expect(book(5, {}, later(2, -1))).rejects.toThrow(ReservationError);
    expect(await available(later(2))).toBe(5);
    await expect(staffAction(db, staff, lock.id, "confirm", later(2))).rejects.toThrow("expired");
    await expect(book(5, {}, later(2))).resolves.toBeTruthy();
  });
  it("returns units on cancel, once only", async () => {
    const lock = await book(5);
    await cancelByCode(db, lock.referenceCode, null, now);
    expect(await available()).toBe(5);
    await expect(cancelByCode(db, lock.referenceCode, null, now)).rejects.toThrow("cancelled");
  });
  it("keeps confirmed units held, and deducts them on completion", async () => {
    const lock = await book(3);
    await staffAction(db, staff, lock.id, "confirm", now);
    expect(await available(later(100))).toBe(2);
    await staffAction(db, staff, lock.id, "complete", later(100));
    expect(await db.stock.findUnique({ where: { id: stockId } })).toMatchObject({ unitsOnHand: 2 });
    expect(await db.stockChange.findMany()).toMatchObject([{ change: -3, staffId: staff.id }]);
  });
});

describe("blood bank staff", () => {
  it("see only their own requests, emergencies first", async () => {
    await book(1);
    await book(1, { urgency: "EMERGENCY" });
    expect((await activeRequests(db, staff.bloodBankId, now)).map((r) => r.request.urgency)).toEqual(["EMERGENCY", "NORMAL"]);
    expect(await activeRequests(db, otherStaff.bloodBankId, now)).toEqual([]);
  });
  it("cannot change another blood bank's requests", async () => {
    const lock = await book(1);
    for (const action of ["confirm", "release", "complete"] as const) {
      await expect(staffAction(db, otherStaff, lock.id, action, now)).rejects.toThrow("not found");
    }
  });
  it("cannot set stock below reserved units or overwrite a newer number", async () => {
    await book(3);
    const input = { component: "RED_CELLS", bloodGroup: "O+", previous: 5 } as const;
    await expect(setStock(db, staff, { ...input, units: 2 }, now)).rejects.toThrow("3 units are reserved");
    await expect(setStock(db, staff, { ...input, units: 9, previous: 4 }, now)).rejects.toThrow("Stock changed");
    await setStock(db, staff, { ...input, units: 9 }, now);
    expect(await available()).toBe(6);
  });
});

describe("search", () => {
  it("widens the circle until enough stock is found, and says so", async () => {
    await addBank("far", 29.8, 8);
    expect(await search(5)).toMatchObject({ radiusKm: 25, widened: false, exact: [{ name: "near" }] });
    expect(await search(8)).toMatchObject({ radiusKm: 250, widened: true, exact: [{ name: "far" }] });
    expect(await search(9)).toMatchObject({ radiusKm: null, exact: [], compatible: [] });
  });
  it("refuses stock that is not compatible with the patient", async () => {
    await expect(book(1, { bloodGroup: "O-" })).rejects.toThrow("does not match");
    await expect(book(1, { component: "PLASMA" })).rejects.toThrow("does not match");
  });
});
