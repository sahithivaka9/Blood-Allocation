import { beforeAll, describe, expect, it } from "vitest";
import { createToken, readToken } from "@/lib/auth";
import { cleanBanks, cleanStock, type Row } from "@/lib/import-clean";
import { firstPhone, indianMobile } from "@/lib/phone";
import { reserveSchema } from "@/lib/validation";

describe("phone numbers", () => {
  it.each([
    ["0863 2220035 (Ext No: 280)", "08632220035"], ["03192 233193, 03192 233993", "03192233193"],
    ["1204735555-1302", "1204735555"], ["044 28191132 044 2819 2138", "04428191132"],
    ["0625-2266055", "06252266055"], ["2570082", null], ["102", null], ["", null],
  ])("reads %j as %j", (text, expected) => expect(firstPhone(text)).toBe(expected));
  it("normalises Indian mobiles and rejects others", () => {
    for (const ok of ["9876543210", "+91 98765 43210", "09876543210"]) expect(indianMobile(ok)).toBe("9876543210");
    for (const bad of ["12345", "1234567890", "98765432100", "98765x43210"]) expect(indianMobile(bad)).toBeNull();
  });
});

describe("import cleaning", () => {
  const row = (id: number, extra: Row = {}): Row => ({
    source_id: String(id), name: `Bank ${id}`, state: "Kerala", district: "Kollam", city: "Kollam", address: `Road ${id}`,
    pincode: "691001", phone: "0474 2271341", latitude: "8.89", longitude: "76.61", ...extra,
  });
  it("skips unusable rows with a line number and reason", () => {
    const { banks, issues } = cleanBanks([row(1), row(2, { phone: "" }), row(3, { name: "Bank 1" }), row(4, { name: "" })]);
    expect(banks.map((b) => b.sourceId)).toEqual(["1"]);
    expect(issues.map((i) => [i.line, i.action])).toEqual([[3, "skipped"], [4, "skipped"], [5, "skipped"]]);
  });
  it("estimates missing, foreign and misplaced coordinates, and labels them", () => {
    const { banks } = cleanBanks([row(1), row(2), row(3), row(4), row(5, { latitude: "" }),
      row(6, { latitude: "21.7", longitude: "21.7" }), row(7, { latitude: "28.6", longitude: "77.2" })]);
    expect(banks.slice(4).map((b) => [b.latitude, b.longitude, b.locationSource])).toEqual(Array(3).fill([8.89, 76.61, "ESTIMATED_PIN"]));
    expect(banks[0].locationSource).toBe("DIRECTORY");
  });
  it("skips invalid stock", () => {
    const s = (extra: Row): Row => ({ source_id: "1", blood_group: "O+", component: "PLASMA", units: "3", ...extra });
    const { stock, issues } = cleanStock([s({}), s({}), s({ units: "-1", blood_group: "A+" }), s({ blood_group: "C+" }), s({ source_id: "9" })], new Set(["1"]));
    expect(stock).toHaveLength(1);
    expect(issues).toHaveLength(4);
  });
});

describe("request validation", () => {
  const ok = { patientName: "Asha Rao", contactPhone: "+91 98765 43210", bloodGroup: "O+", component: "RED_CELLS", units: 2, urgency: "NORMAL", locationLabel: "Pune", stockId: 1 };
  it("accepts a good request and rejects bad ones", () => {
    expect(reserveSchema.parse(ok).contactPhone).toBe("9876543210");
    for (const bad of [{ units: 0 }, { units: 1.5 }, { units: 999 }, { patientName: "<b>x</b>" }, { contactPhone: "123" }, { bloodGroup: "X" }, { stockId: "1" }]) {
      expect(reserveSchema.safeParse({ ...ok, ...bad }).success, JSON.stringify(bad)).toBe(false);
    }
  });
});

describe("staff session", () => {
  beforeAll(() => { process.env.SESSION_SECRET = "x".repeat(40); });
  it("rejects changed and expired cookies", () => {
    const token = createToken("staff", 7);
    expect(readToken("staff", token)?.id).toBe(7);
    expect(readToken("user", token)).toBeNull();
    expect(readToken("staff", createToken("user", 7))).toBeNull();
    expect(readToken("staff", token.replace(/^7/, "8"))).toBeNull();
    expect(readToken("staff", token, Date.now() + 9 * 3_600_000)).toBeNull();
    expect(readToken("staff", undefined)).toBeNull();
  });
});
