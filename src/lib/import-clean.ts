import { BLOOD_GROUPS, COMPONENTS } from "./compatibility";
import { distanceKm, inIndia, median, type Point } from "./geo";
import { firstPhone } from "./phone";

export type Row = Record<string, string>;
export type Issue = { file: string; line: number; id: string; action: "skipped" | "changed"; reason: string };
export type LocationSource = "DIRECTORY" | "ESTIMATED_PIN" | "ESTIMATED_CITY" | "ESTIMATED_DISTRICT";
export type CleanBank = Point & {
  sourceId: string; name: string; address: string; city: string; district: string; state: string;
  pincode: string | null; phone: string; helpline: string | null; category: string | null;
  openingHours: string | null; locationSource: LocationSource;
};
export type CleanStock = { sourceId: string; bloodGroup: string; component: string; units: number };

const BANKS = "blood_banks.csv";
const STOCK = "sample_stock.csv";
// A bank further than this from the middle of its city or district is misplaced.
const LIMIT_KM = { city: 60, district: 100, nearestInState: 200 };
const norm = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");

function groupBy<T>(items: T[], key: (item: T) => string | null) {
  const map = new Map<string, T[]>();
  for (const item of items) {
    const k = key(item);
    if (k) map.set(k, [...(map.get(k) ?? []), item]);
  }
  return map;
}
const middle = (points: Point[]): Point => ({
  latitude: median(points.map((p) => p.latitude)),
  longitude: median(points.map((p) => p.longitude)),
});

/** Line numbers count records, with the header as line 1. */
export function cleanBanks(rows: Row[]): { banks: CleanBank[]; issues: Issue[] } {
  const issues: Issue[] = [];
  const seen = new Set<string>();
  const ids = new Set<string>();
  type Draft = Omit<CleanBank, "locationSource"> & { line: number; badLocation: string | null };
  const drafts: Draft[] = [];

  rows.forEach((r, i) => {
    const line = i + 2;
    const id = r.source_id ?? "";
    const report = (action: Issue["action"], reason: string) => issues.push({ file: BANKS, line, id, action, reason });
    if (!id || !r.name || !r.state) return report("skipped", "missing id, name or state");
    if (ids.has(id)) return report("skipped", "repeated id");
    ids.add(id);
    const phone = [r.phone, r.helpline, r.mobile].find((p) => p && firstPhone(p));
    if (!phone) return report("skipped", "no usable phone number");
    const pincode = /^[1-9]\d{5}$/.test(r.pincode ?? "") ? r.pincode : null;
    // Without a PIN code, generic names ("District Hospital") need the address to match too.
    const key = [r.name, r.state, r.city, pincode ?? `${r.address}|${r.phone}`].map((s) => norm(s ?? "")).join("|");
    if (seen.has(key)) return report("skipped", "duplicate: same name, city and PIN code as an earlier row");
    seen.add(key);

    if (r.pincode && !pincode) report("changed", "invalid PIN code removed");
    const point = { latitude: r.latitude ? Number(r.latitude) : NaN, longitude: r.longitude ? Number(r.longitude) : NaN };
    const badLocation = Number.isNaN(point.latitude) || Number.isNaN(point.longitude) ? "missing coordinates"
      : inIndia(point) ? null : "coordinates outside India";
    drafts.push({
      line, badLocation, ...point, sourceId: id, name: r.name, address: r.address ?? "", city: r.city ?? "",
      district: r.district ?? "", state: r.state, pincode, phone, helpline: r.helpline || null,
      category: r.category || null, openingHours: r.service_time || null,
    });
  });

  const cityKey = (d: Draft) => (d.city ? `${d.state}|${norm(d.city)}` : null);
  const districtKey = (d: Draft) => (d.district ? `${d.state}|${norm(d.district)}` : null);

  // Judge every point against the original points, then apply the verdicts together.
  const located = drafts.filter((d) => !d.badLocation);
  const verdicts = new Map<Draft, string>();
  for (const [key, limit, label] of [[cityKey, LIMIT_KM.city, "city"], [districtKey, LIMIT_KM.district, "district"]] as const) {
    for (const group of groupBy(located, key).values()) {
      if (group.length < 4) continue;
      const centre = middle(group);
      for (const d of group) {
        const km = distanceKm(centre, d);
        if (km > limit) verdicts.set(d, `coordinates ${Math.round(km)} km from other banks in the same ${label}`);
      }
    }
  }
  for (const group of groupBy(located, (d) => d.state).values()) {
    if (group.length < 5) continue;
    for (const d of group) {
      if (!verdicts.has(d) && group.every((o) => o === d || distanceKm(o, d) > LIMIT_KM.nearestInState)) {
        verdicts.set(d, "coordinates far from every other bank in the state");
      }
    }
  }
  verdicts.forEach((reason, d) => (d.badLocation = reason));

  const good = drafts.filter((d) => !d.badLocation);
  const peers = [
    { source: "ESTIMATED_PIN", label: "PIN code", key: (d: Draft) => d.pincode, map: groupBy(good, (d) => d.pincode) },
    { source: "ESTIMATED_CITY", label: "city", key: cityKey, map: groupBy(good, cityKey) },
    { source: "ESTIMATED_DISTRICT", label: "district", key: districtKey, map: groupBy(good, districtKey) },
  ] as const;

  const banks: CleanBank[] = [];
  for (const { line, badLocation, ...bank } of drafts) {
    if (!badLocation) {
      banks.push({ ...bank, locationSource: "DIRECTORY" });
      continue;
    }
    const draft = { line, badLocation, ...bank };
    const match = peers.find((p) => p.map.has(p.key(draft) ?? ""));
    const issue = { file: BANKS, line, id: bank.sourceId };
    if (!match) {
      issues.push({ ...issue, action: "skipped", reason: `${badLocation}, and no nearby bank to estimate from` });
      continue;
    }
    banks.push({ ...bank, ...middle(match.map.get(match.key(draft)!)!), locationSource: match.source });
    issues.push({ ...issue, action: "changed", reason: `${badLocation}: estimated from ${match.label}` });
  }
  return { banks, issues };
}

export function cleanStock(rows: Row[], bankIds: Set<string>): { stock: CleanStock[]; issues: Issue[] } {
  const issues: Issue[] = [];
  const stock: CleanStock[] = [];
  const seen = new Set<string>();
  rows.forEach((r, i) => {
    const key = `${r.source_id}|${r.component}|${r.blood_group}`;
    const reason = !bankIds.has(r.source_id) ? "blood bank was not imported"
      : !(BLOOD_GROUPS as readonly string[]).includes(r.blood_group) ? "unknown blood group"
      : !(COMPONENTS as readonly string[]).includes(r.component) ? "unknown component"
      : !/^\d{1,5}$/.test(r.units ?? "") ? "units is not a whole number of 0 or more"
      : seen.has(key) ? "repeated stock row" : null;
    if (reason) {
      issues.push({ file: STOCK, line: i + 2, id: r.source_id ?? "", action: "skipped", reason });
      return;
    }
    seen.add(key);
    stock.push({ sourceId: r.source_id, bloodGroup: r.blood_group, component: r.component, units: Number(r.units) });
  });
  return { stock, issues };
}
