import "dotenv/config";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createDb } from "@/lib/db";
import { convertState } from "@/lib/eraktkosh";
import { refreshState, saveState } from "@/lib/live-sync";
import { findBlood } from "@/lib/matching";
import { reserveUnits, setStock } from "@/lib/reservations";

const db = createDb(process.env.TEST_DATABASE_URL);
const now = new Date("2026-12-30T09:00:00Z");
const minutes = (n: number) => new Date(now.getTime() + n * 60_000);
/** One blood bank reporting this many O+ red cells at this Indian time. */
const report = (units: number, entrydate = "2026-12-30 14:00:00", at = now, code = "1") => convertState([{
  hospitalCode: code, hospitalname: `Bank ${code}`, hospitaladd: "Road, Guntur, Guntur, Andhra Pradesh", hospitalcontact: "Phone: 9985525948 ,Fax: -", hospitalType: "Govt.", type: "Blood Bank",
  entrydate, components: { "Packed Red Blood Cells": { available_WithQty: `O+Ve : ${units}`, not_available_WithQty: "" } },
}], [{ hospitalCode: code, latitude: "16.3", longitude: "80.4", address: "", phone: "" }], at);
const search = async (at = now) => (await findBlood(db, { latitude: 16.3, longitude: 80.4, bloodGroup: "O+", component: "RED_CELLS", units: 1 }, at)).exact[0];

beforeEach(async () => {
  await db.$executeRaw`TRUNCATE "BloodBank", "Stock", "Request", "Reservation", "StaffUser", "StockChange", "StateSync" RESTART IDENTITY CASCADE`;
});
afterAll(() => db.$disconnect());

describe("live stock", () => {
  it("shows the newest report, and nothing older than 3 days", async () => {
    await saveState(db, 28, report(4), now);
    expect(await search()).toMatchObject({ name: "Bank 1", options: [{ available: 4 }] });
    await saveState(db, 28, report(9), now);
    expect((await search()).options[0].available).toBe(9);
    expect(await search(minutes(3 * 1440 + 60))).toBeUndefined();
  });
  it("can be requested only when the authority or the blood bank can answer", async () => {
    await saveState(db, 28, report(4), now);
    const found = await search();
    const book = () => reserveUnits(db, { patientName: "Test", contactPhone: "9000000001", bloodGroup: "O+", component: "RED_CELLS", units: 3, urgency: "NORMAL", locationLabel: "x", stockId: found.options[0].stockId }, now);
    expect(found.accepts).toBe(false);
    await expect(book()).rejects.toThrow("not open for this blood bank");
    await db.staffUser.create({ data: { email: "a@example.com", passwordHash: "", role: "AUTHORITY" } });
    expect((await search()).accepts).toBe(true);
    await book();
    expect((await search()).options[0].available).toBe(1);
    // A new report must not hand out units that are already held.
    await saveState(db, 28, report(4), now);
    expect((await search()).options[0].available).toBe(1);
  });
  it("keeps a staff edit until the blood bank sends a newer report", async () => {
    await saveState(db, 28, report(4), now);
    const { bankId } = await search();
    const staff = await db.staffUser.create({ data: { email: "a@example.com", passwordHash: "", bloodBankId: bankId } });
    await setStock(db, { id: staff.id, bloodBankId: bankId }, { component: "RED_CELLS", bloodGroup: "O+", units: 7, previous: 4 }, now);
    await saveState(db, 28, report(4), minutes(20));
    expect((await search()).options[0].available).toBe(7);
    await saveState(db, 28, report(2, "2026-12-30 15:00:00", minutes(60)), minutes(60));
    expect((await search(minutes(60))).options[0].available).toBe(2);
  });
  it("drops blood banks that leave the list", async () => {
    await saveState(db, 28, report(4), now);
    await saveState(db, 28, report(5, undefined, now, "2"), now);
    expect((await search()).name).toBe("Bank 2");
  });
});

describe("refreshing", () => {
  it("asks e-RaktKosh once, however many people search, and again after 15 minutes", async () => {
    let calls = 0;
    const load = async () => { calls++; return report(4); };
    const results = await Promise.all(Array.from({ length: 8 }, () => refreshState(db, 28, load, now)));
    expect(results.filter((r) => r === "done")).toHaveLength(1);
    expect(calls).toBe(1);
    expect(await refreshState(db, 28, load, minutes(14))).toBe("skipped");
    expect(await refreshState(db, 28, load, minutes(15))).toBe("done");
  });
  it("keeps the last known stock when e-RaktKosh fails, then tries again", async () => {
    await refreshState(db, 28, async () => report(4), now);
    const fail = async () => { throw new Error("timed out"); };
    expect(await refreshState(db, 28, fail, minutes(20))).toBe("failed");
    expect((await search()).options[0].available).toBe(4);
    expect(await refreshState(db, 28, async () => report(6), minutes(22))).toBe("done");
  });
});
