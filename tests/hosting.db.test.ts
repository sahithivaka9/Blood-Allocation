import "dotenv/config";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { erasePatientDetails } from "@/lib/cleanup";
import { createDb } from "@/lib/db";
import { describePoint } from "@/lib/places";
import { allow } from "@/lib/rate-limit";
import { cancelByCode, reserveUnits, staffAction } from "@/lib/reservations";
import { pastRequests } from "@/lib/staff-queries";

const db = createDb(process.env.TEST_DATABASE_URL);
const now = new Date("2026-01-01T00:00:00Z");
const days = (n: number) => new Date(now.getTime() + n * 86_400_000);
let bank: { id: number; stock: { id: number }[] };

beforeEach(async () => {
  await db.$executeRaw`TRUNCATE "BloodBank", "Stock", "Request", "Reservation", "StaffUser", "StockChange", "RateLimit" RESTART IDENTITY CASCADE`;
  bank = await db.bloodBank.create({
    data: { sourceId: "1", name: "Bank", address: "", city: "Pune", district: "", state: "Maharashtra", phone: "02012345678", latitude: 18.52, longitude: 73.85,
      locationSource: "DIRECTORY", live: true, stockReportedAt: new Date("2026-01-01T00:00:00Z"), stock: { create: { bloodGroup: "O+", component: "PLASMA", unitsOnHand: 9 } },
      staff: { create: { email: "bank@example.com", passwordHash: "" } } },
    include: { stock: true },
  });
});
afterAll(() => db.$disconnect());

const book = (contactPhone: string) => reserveUnits(db, {
  patientName: "Test Patient", contactPhone, bloodGroup: "O+", component: "PLASMA", units: 1, urgency: "NORMAL", locationLabel: "Pune", stockId: bank.stock[0].id,
}, now);

describe("request limits", () => {
  it("counts simultaneous requests exactly, and resets after the window", async () => {
    const results = await Promise.all(Array.from({ length: 12 }, () => allow("x", 5, 60_000, db, now)));
    expect(results.filter(Boolean)).toHaveLength(5);
    expect(await allow("y", 5, 60_000, db, now)).toBe(true);
    expect(await allow("x", 5, 60_000, db, new Date(now.getTime() + 60_000))).toBe(true);
  });
});

describe("old patient details", () => {
  it("are erased 30 days after a request ends, but never while units are held", async () => {
    await book("9000000001"); // left to expire after 1 day
    const held = await book("9000000002");
    const staff = await db.staffUser.create({ data: { email: "a@example.com", passwordHash: "", bloodBankId: bank.id } });
    await staffAction(db, staff, held.id, "confirm", now);
    expect(await erasePatientDetails(db, days(30))).toBe(0);
    expect(await erasePatientDetails(db, days(32))).toBe(1);
    expect((await db.request.findMany({ orderBy: { id: "asc" } })).map((r) => [r.patientName, r.contactPhone])).toEqual([["", ""], ["Test Patient", "9000000002"]]);
  });
});

describe("staff history", () => {
  it("lists finished requests for their own bank only", async () => {
    const r = await book("9000000003");
    await book("9000000004");
    await cancelByCode(db, r.referenceCode, null, now);
    const staff = (bloodBankId: number) => ({ id: 1, role: "BANK" as const, bloodBankId });
    expect((await pastRequests(db, staff(bank.id), now)).map((p) => p.id)).toEqual([r.id]);
    expect(await pastRequests(db, staff(bank.id + 1), now)).toEqual([]);
  });
});

describe("naming a map point", () => {
  it("uses the nearest city, or nothing when far from every bank", async () => {
    expect(await describePoint(db, { latitude: 18.6, longitude: 73.8 })).toBe("Pune, Maharashtra");
    expect(await describePoint(db, { latitude: 28.6, longitude: 77.2 })).toBeNull();
  });
});
