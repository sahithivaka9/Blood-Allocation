import "dotenv/config";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { logIn, setPassword } from "@/lib/accounts";
import { expireOverdue } from "@/lib/cleanup";
import { createDb } from "@/lib/db";
import { createLoginCode, redeemLoginCode } from "@/lib/login-codes";
import { notify, updateMessage } from "@/lib/notifications";
import { cancelByCode, reserveUnits, staffAction } from "@/lib/reservations";

process.env.SESSION_SECRET ||= "x".repeat(40);
const db = createDb(process.env.TEST_DATABASE_URL);
const email = "person@example.com";
const now = new Date();
const minutes = (n: number) => new Date(now.getTime() + n * 60_000);

const wrong = (code: string) => (code === "000000" ? "000001" : "000000");

beforeEach(async () => {
  await db.$executeRaw`TRUNCATE "BloodBank", "Stock", "Request", "Reservation", "StaffUser", "StockChange", "User", "LoginCode" RESTART IDENTITY CASCADE`;
});
afterAll(() => db.$disconnect());

describe("sign-in codes", () => {
  it("work once, even when used twice at the same moment", async () => {
    const code = await createLoginCode(db, email, now);
    const results = await Promise.all([redeemLoginCode(db, email, code, now), redeemLoginCode(db, email, code, now)]);
    expect(results.filter(Boolean)).toHaveLength(1);
    expect(await redeemLoginCode(db, email, code, now)).toBeNull();
  });
  it("expire after 10 minutes, and a new code replaces the old one", async () => {
    const old = await createLoginCode(db, email, now);
    expect(await redeemLoginCode(db, email, old, minutes(10))).toBeNull();
    let fresh = await createLoginCode(db, email, now);
    while (fresh === old) fresh = await createLoginCode(db, email, now);
    expect(await redeemLoginCode(db, email, old, now)).toBeNull();
    expect(await redeemLoginCode(db, email, fresh, now)).toBeTruthy();
  });
  it("lock after 5 wrong tries, including simultaneous ones", async () => {
    const code = await createLoginCode(db, email, now);
    await Promise.all(Array.from({ length: 5 }, () => redeemLoginCode(db, email, wrong(code), now)));
    expect(await redeemLoginCode(db, email, code, now)).toBeNull();
  });
  it("do not work for another email, and are not stored in readable form", async () => {
    const code = await createLoginCode(db, email, now);
    expect(await redeemLoginCode(db, "other@example.com", code, now)).toBeNull();
    expect((await db.loginCode.findUniqueOrThrow({ where: { email } })).codeHash).not.toContain(code);
  });
});

describe("passwords", () => {
  const password = "correct horse";
  it("can be set only with the emailed code, and then log in", async () => {
    const code = await createLoginCode(db, email, now);
    expect(await setPassword(db, email, wrong(code), password, now)).toBeNull();
    expect(await logIn(db, email, password)).toBeNull();
    const id = await setPassword(db, email, code, password, now);
    expect(id).toBeTruthy();
    expect(await logIn(db, email, password)).toBe(id);
    expect(await logIn(db, email, "wrong password")).toBeNull();
    expect(await logIn(db, "nobody@example.com", password)).toBeNull();
  });
  it("stop working once reset, and are stored only as a hash", async () => {
    const id = await setPassword(db, email, await createLoginCode(db, email, now), password, now);
    expect(await setPassword(db, email, await createLoginCode(db, email, now), "new password", minutes(1))).toBe(id);
    expect(await logIn(db, email, password)).toBeNull();
    const user = await db.user.findUniqueOrThrow({ where: { email } });
    expect(user.passwordChangedAt).toEqual(minutes(1));
    expect(user.passwordHash).not.toContain("new password");
  });
  it("are separate for staff and the public", async () => {
    await setPassword(db, email, await createLoginCode(db, email, now), password, now);
    expect(await db.staffUser.findUnique({ where: { email } })).toBeNull();
  });
});

describe("email updates", () => {
  type Mail = { to: string; subject: string; text: string };
  async function setup(signedIn: boolean) {
    const bank = await db.bloodBank.create({
      data: { sourceId: "1", name: "Test Bank", address: "", city: "Pune", district: "", state: "", phone: "02012345678", latitude: 18.5, longitude: 73.8,
        locationSource: "DIRECTORY", live: true, stockReportedAt: new Date("2026-01-01T00:00:00Z"), stock: { create: { bloodGroup: "O+", component: "RED_CELLS", unitsOnHand: 9 } } }, include: { stock: true },
    });
    const user = signedIn ? await db.user.create({ data: { email } }) : null;
    const staff = await db.staffUser.create({ data: { email: "s@example.com", passwordHash: "", bloodBankId: bank.id } });
    const book = async () => ({ userId: user?.id ?? null, ...(await reserveUnits(db, { patientName: "Secret Name", contactPhone: "9000000009", bloodGroup: "O+", component: "RED_CELLS", units: 1,
      urgency: "EMERGENCY", locationLabel: "Pune", stockId: bank.stock[0].id, userId: user?.id }, now)) });
    const mails: Mail[] = [];
    const send = async (to: string, subject: string, text: string) => { mails.push({ to, subject, text }); };
    return { staff, book, mails, send };
  }
  it("go out when a request is reserved, confirmed, completed and cancelled, without patient details", async () => {
    const { staff, book, mails, send } = await setup(true);
    const first = await book();
    await notify(db, first.id, send);
    await notify(db, await staffAction(db, staff, first.id, "confirm", now), send);
    await notify(db, await staffAction(db, staff, first.id, "complete", now), send);
    await notify(db, await cancelByCode(db, (await book()).referenceCode, first.userId, now), send);
    expect(mails.map((m) => m.subject.split(" (")[0])).toEqual(["Units reserved", "Confirmed by the blood bank", "Request completed", "Reservation cancelled"]);
    for (const m of mails) {
      expect(m.to).toBe(email);
      expect(m.subject + m.text).not.toMatch(/Secret Name|9000000009/);
    }
    expect(mails[0].text).toContain(`/r/${first.referenceCode}`);
  });
  it("are private to the owner: another person cannot cancel", async () => {
    const { book } = await setup(true);
    const mine = await book();
    const other = await db.user.create({ data: { email: "other@example.com" } });
    await expect(cancelByCode(db, mine.referenceCode, other.id, now)).rejects.toThrow("not found");
    await expect(cancelByCode(db, mine.referenceCode, null, now)).rejects.toThrow("not found");
    await expect(cancelByCode(db, mine.referenceCode, mine.userId, now)).resolves.toBe(mine.id);
  });
  it("go out once for an expired request", async () => {
    const { book, mails, send } = await setup(true);
    const { id } = await book();
    expect(await expireOverdue(db, minutes(119))).toEqual([]);
    const sweeps = await Promise.all([expireOverdue(db, minutes(120)), expireOverdue(db, minutes(120))]);
    expect(sweeps.flat()).toEqual([id]);
    await notify(db, id, send);
    expect(mails[0].subject).toMatch(/^Reservation expired/);
  });
  it("are not sent to guests, and a failed email does no harm", async () => {
    const guest = await setup(false);
    expect(await notify(db, (await guest.book()).id, guest.send)).toBe(false);
    await db.$executeRaw`TRUNCATE "BloodBank", "StaffUser", "User" RESTART IDENTITY CASCADE`;
    const { book } = await setup(true);
    expect(await notify(db, (await book()).id, async () => { throw new Error("mail server down"); })).toBe(false);
  });
  it("say what to do for every status", () => {
    for (const status of ["PENDING", "CONFIRMED", "COMPLETED", "CANCELLED", "RELEASED", "EXPIRED"] as const) {
      const m = updateMessage({ status, referenceCode: "ABCDE-23456", units: 1, bloodGroup: "O+", component: "PLASMA", bankName: "B", bankPhone: "1", expiresAt: now }, "https://x.test");
      expect(m.text).toContain("https://x.test/r/ABCDE-23456");
      expect(m.text).toContain("demo website");
    }
  });
});
