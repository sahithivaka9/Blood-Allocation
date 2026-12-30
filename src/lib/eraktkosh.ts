import { z } from "zod";
import { BLOOD_GROUPS, type ComponentType } from "./compatibility";
import { cleanBanks, type CleanBank, type Issue, type Row } from "./import-clean";
import { firstPhone } from "./phone";

/**
 * The public stock search behind https://eraktkosh.mohfw.gov.in (Ministry of Health and Family Welfare).
 * It needs no login. Only stock and blood bank contact details are read, never anything about donors.
 * It is not a documented API, so every field is checked and may change without notice.
 */
const BASE = "https://eraktkosh.mohfw.gov.in/eraktkoshPortal/eraktkosh";
export const STATE_CODES = [
  10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 27, 28, 29, 30, 32, 33, 34, 35, 36, 37, 91, 92, 93, 94, 95, 96, 97, 98, 99,
];

const text = z.union([z.string(), z.number()]).nullish().transform((v) => String(v ?? "").replace(/\s+/g, " ").trim());
const quantities = z.object({ available_WithQty: text, not_available_WithQty: text });
const stockRow = z.object({
  hospitalCode: text, hospitalname: text, hospitaladd: text, hospitalcontact: text, hospitalType: text, type: text, entrydate: text,
  components: z.record(z.string(), quantities).nullish(),
});
const directoryRow = z.object({ hospitalCode: text, address: text, phone: text, latitude: text, longitude: text });
export type StockRow = z.output<typeof stockRow>;
export type DirectoryRow = z.output<typeof directoryRow>;

/** Our components, and the portal's names for them. A blood bank uses one of the two platelet names, not both. */
const COMPONENT_NAMES: Record<string, ComponentType> = {
  "Whole Blood": "WHOLE_BLOOD", "Packed Red Blood Cells": "RED_CELLS",
  "Random Donor Platelets": "PLATELETS", "Platelet Concentrate": "PLATELETS", "Single Donor Platelet": "SINGLE_DONOR_PLATELETS",
  "Fresh Frozen Plasma": "PLASMA", "Cryoprecipitate": "CRYOPRECIPITATE",
};

/** "A+Ve : 15, O-Ve : -3" becomes { "A+": 15, "O-": 0 }. Rare Bombay (Oh) groups are left out. */
export function parseQuantities(value: string): Map<string, number> {
  const found = new Map<string, number>();
  for (const part of value.split(",")) {
    const match = /^\s*(\S+?)ve\s*:\s*(-?\d{1,6})\s*$/i.exec(part);
    if (match && (BLOOD_GROUPS as readonly string[]).includes(match[1])) found.set(match[1], Math.max(0, Number(match[2])));
  }
  return found;
}

/** The portal gives Indian time without saying so. A time in the future counts as now. */
export function parseReportedAt(value: string, now: Date): Date | null {
  const match = /^(\d{4}-\d\d-\d\d) (\d\d:\d\d:\d\d)/.exec(value);
  const date = match ? new Date(`${match[1]}T${match[2]}+05:30`) : null;
  return date && !Number.isNaN(date.getTime()) ? new Date(Math.min(date.getTime(), now.getTime())) : null;
}

/** Placeholder numbers such as 1234567890 or 9999999999. */
const isFake = (phone: string) => /^0*(1234567890?|(\d)\2{7,})$/.test(phone);
const usable = (phone: string) => { const p = firstPhone(phone); return p !== null && !isFake(p); };
const PIN = /\b[1-9]\d{2} ?\d{3}\b/;

export type LiveBank = CleanBank & { reportedAt: Date };
export type LiveStock = { sourceId: string; bloodGroup: string; component: ComponentType; units: number };

export function convertState(stock: StockRow[], directory: DirectoryRow[], now: Date): { banks: LiveBank[]; stock: LiveStock[]; issues: Issue[] } {
  const byCode = new Map(directory.map((d) => [d.hospitalCode, d]));
  const places = stock.map((s) => s.hospitaladd.split(",").map((p) => p.trim()).filter((p) => p && p !== "-"));
  // A few rows have no state in the address, so use the one most rows give.
  const counts = new Map<string, number>();
  for (const p of places) counts.set(p.at(-1) ?? "", (counts.get(p.at(-1) ?? "") ?? 0) + 1);
  const state = [...counts].sort((a, b) => b[1] - a[1])[0]?.[0] ?? "";

  const reported = new Map<string, Date>();
  const rows: Row[] = stock.map((s, i) => {
    const d = byCode.get(s.hospitalCode);
    const parts = places[i].at(-1) === state ? places[i].slice(0, -1) : places[i];
    const district = parts.at(-1) ?? "";
    const address = parts.slice(0, -1).filter((p, n, all) => all.findIndex((o) => o.toLowerCase() === p.toLowerCase()) === n).join(", ");
    const pin = (PIN.exec(address) ?? PIN.exec(d?.address ?? ""))?.[0].replace(" ", "") ?? "";
    const phone = [/Phone:\s*(.*?)\s*,\s*Fax/i.exec(s.hospitalcontact)?.[1] ?? "", d?.phone ?? ""].find(usable) ?? "";
    const at = parseReportedAt(s.entrydate, now);
    const id = s.hospitalCode ? `ERK-${s.hospitalCode}` : "";
    if (at) reported.set(id, at);
    return {
      source_id: at ? id : "", name: s.hospitalname, state, district, city: "", address: address.replace(PIN, "").replace(/[\s,.-]+$/, ""),
      pincode: pin, phone, latitude: d?.latitude ?? "", longitude: d?.longitude ?? "",
      category: s.type === "BSU" ? "Storage unit: may only supply its own hospital" : s.hospitalType.replace("Charitable/Vol", "Charitable").replace("Govt.", "Government"),
    };
  });
  const { banks, issues } = cleanBanks(rows);
  // Several blood banks at exactly the same point usually means a city centre, not their real address.
  const spot = (b: CleanBank) => `${b.latitude},${b.longitude}`;
  const atSpot = new Map<string, number>();
  for (const b of banks) if (b.locationSource === "DIRECTORY") atSpot.set(spot(b), (atSpot.get(spot(b)) ?? 0) + 1);
  const source = (b: CleanBank) => b.locationSource === "DIRECTORY" && atSpot.get(spot(b))! > 1 ? "ESTIMATED_CITY" as const : b.locationSource;
  const kept = new Set(banks.map((b) => b.sourceId));

  const units = new Map<string, LiveStock>();
  for (const s of stock) {
    const sourceId = `ERK-${s.hospitalCode}`;
    if (!kept.has(sourceId)) continue;
    for (const [name, q] of Object.entries(s.components ?? {})) {
      const component = COMPONENT_NAMES[name];
      if (!component) continue;
      for (const [bloodGroup, n] of [...parseQuantities(q.not_available_WithQty), ...parseQuantities(q.available_WithQty)]) {
        const key = `${sourceId}|${component}|${bloodGroup}`;
        const row = units.get(key) ?? { sourceId, bloodGroup, component, units: 0 };
        row.units += n;
        units.set(key, row);
      }
    }
  }
  return { banks: banks.map((b) => ({ ...b, locationSource: source(b), city: b.district, reportedAt: reported.get(b.sourceId)! })), stock: [...units.values()], issues };
}

async function get<S extends z.ZodType>(path: string, schema: S): Promise<z.output<S>[]> {
  const res = await fetch(`${BASE}${path}`, { headers: { "User-Agent": "blood-finder-demo/1.0", Accept: "application/json" }, signal: AbortSignal.timeout(50_000) });
  if (!res.ok) throw new Error(`e-RaktKosh answered ${res.status}`);
  return z.array(schema).parse(await res.json());
}

export async function fetchState(stateCode: number, now = new Date()) {
  const stock = await get(`/blood-availability?stateCode=${stateCode}`, stockRow);
  const directory = await get(`/bloodbank/nearest?stateCode=${stateCode}&districtCode=-1`, directoryRow);
  if (!stock.length) throw new Error("e-RaktKosh sent no blood banks");
  return convertState(stock, directory, now);
}
