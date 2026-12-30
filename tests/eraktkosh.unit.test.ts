import { describe, expect, it } from "vitest";
import { convertState, type DirectoryRow, parseQuantities, parseReportedAt, type StockRow } from "@/lib/eraktkosh";

const now = new Date("2026-12-30T09:00:00Z");
const row = (code: string, extra: Partial<StockRow> = {}): StockRow => ({
  hospitalCode: code, hospitalname: `Bank ${code}`, hospitaladd: `Road ${code}, Guntur, 522002, Guntur, Andhra Pradesh`,
  hospitalcontact: "Phone: 9985525948 ,Fax: 1234567890, Email: private@example.com", hospitalType: "Govt.", type: "Blood Bank",
  entrydate: "2026-12-30 08:43:11", components: { "Whole Blood": { available_WithQty: "A+Ve : 5, O-Ve : 2", not_available_WithQty: "B+Ve : 0, AB-Ve : -14, Oh+VE : 3" } }, ...extra,
});
const place = (hospitalCode: string, latitude = "16.3", longitude = "80.4"): DirectoryRow => ({ hospitalCode, latitude, longitude, address: "", phone: "08632220035" });

describe("reading e-RaktKosh", () => {
  it("reads quantities, treating negative stock as none and ignoring unknown groups", () => {
    expect(Object.fromEntries(parseQuantities("A+Ve : 15, O-Ve : -3, AB-VE : 1, Oh+VE : 9, rubbish"))).toEqual({ "A+": 15, "O-": 0, "AB-": 1 });
    expect(parseQuantities("").size).toBe(0);
  });
  it("reads times as Indian time, and never as the future", () => {
    expect(parseReportedAt("2026-12-30 08:43:11", now)?.toISOString()).toBe("2026-12-30T03:13:11.000Z");
    expect(parseReportedAt("2027-06-01 00:00:00", now)).toEqual(now);
    expect(parseReportedAt("", now)).toBeNull();
  });
  it("converts a blood bank, without its email", () => {
    const { banks, stock } = convertState([row("1")], [place("1")], now);
    expect(banks[0]).toMatchObject({ sourceId: "ERK-1", state: "Andhra Pradesh", district: "Guntur", pincode: "522002", phone: "9985525948", latitude: 16.3, category: "Government", locationSource: "DIRECTORY" });
    expect(JSON.stringify(banks)).not.toContain("private@example.com");
    expect(stock.find((s) => s.bloodGroup === "A+")).toEqual({ sourceId: "ERK-1", bloodGroup: "A+", component: "WHOLE_BLOOD", units: 5 });
    expect(stock.find((s) => s.bloodGroup === "AB-")?.units).toBe(0);
  });
  it("estimates a missing location from the same PIN code", () => {
    const { banks } = convertState([row("1"), row("2")], [place("1"), place("2", "", "")], now);
    expect(banks[1]).toMatchObject({ latitude: 16.3, longitude: 80.4, locationSource: "ESTIMATED_PIN" });
  });
  it("marks positions shared by several blood banks as approximate", () => {
    const { banks } = convertState([row("1"), row("2"), row("3")], [place("1"), place("2"), place("3", "16.31")], now);
    expect(banks.map((b) => b.locationSource)).toEqual(["ESTIMATED_CITY", "ESTIMATED_CITY", "DIRECTORY"]);
  });
  it("leaves out blood banks with a placeholder phone or no report time", () => {
    const rows = [row("1"), row("2", { hospitalcontact: "Phone: 1234567890 ,Fax: -" }), row("3", { entrydate: "" })];
    const { banks, stock } = convertState(rows, [place("1"), { ...place("2"), phone: "9999999999" }, place("3")], now);
    expect(banks.map((b) => b.sourceId)).toEqual(["ERK-1"]);
    expect(stock.every((s) => s.sourceId === "ERK-1")).toBe(true);
  });
  it("adds platelet types that mean the same, but keeps single donor platelets apart", () => {
    const q = (n: number) => ({ available_WithQty: `O+Ve : ${n}`, not_available_WithQty: "" });
    const { stock } = convertState([row("1", { components: { "Random Donor Platelets": q(2), "Platelet Concentrate": q(3), "Single Donor Platelet": q(1), "Unknown": q(9) } })], [place("1")], now);
    expect(stock.map((s) => [s.component, s.units])).toEqual([["PLATELETS", 5], ["SINGLE_DONOR_PLATELETS", 1]]);
  });
});
