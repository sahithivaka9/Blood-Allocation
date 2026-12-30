import { type BloodGroup, type ComponentType, donorGroups } from "./compatibility";
import { config } from "./config";
import type { Db } from "./db";
import { boundingBox, distanceKm, type Point } from "./geo";

export type StockOption = { stockId: number; bloodGroup: BloodGroup; available: number };
export type BankResult = Point & {
  bankId: number; name: string; address: string; city: string; state: string; pincode: string | null; phone: string;
  helpline: string | null; openingHours: string | null; approximate: boolean; category: string | null; reportedAt: Date | string;
  /** Someone (the authority or the blood bank's staff) can answer an online request. Otherwise people must call. */
  accepts: boolean; distanceKm: number; options: StockOption[];
};
export type SearchResult = {
  exact: BankResult[]; compatible: BankResult[];
  /** null means all of India. */
  radiusKm: number | null; firstRadiusKm: number; widened: boolean;
};
export type SearchInput = Point & {
  bloodGroup: BloodGroup; component: ComponentType; units: number;
  /** Skip circles of this size or smaller ("search a wider area"). */
  beyondKm?: number;
};

export type Candidate = Omit<BankResult, "distanceKm" | "options"> & StockOption;
const MAX_PER_LIST = 25;

/** Splits candidates into exact and compatible banks, each sorted nearest first. */
export function rankCandidates(rows: Candidate[], from: Point, groups: BloodGroup[], units: number, radiusKm: number | null) {
  const banks = new Map<number, BankResult>();
  for (const { stockId, bloodGroup, available, ...bank } of rows) {
    if (available < units || !groups.includes(bloodGroup)) continue;
    let entry = banks.get(bank.bankId);
    if (!entry) {
      const km = distanceKm(from, bank);
      if (radiusKm !== null && km > radiusKm) continue;
      banks.set(bank.bankId, (entry = { ...bank, distanceKm: km, options: [] }));
    }
    entry.options.push({ stockId, bloodGroup, available });
  }
  const sorted = [...banks.values()].sort((a, b) => a.distanceKm - b.distanceKm || a.bankId - b.bankId);
  const order = (o: StockOption) => groups.indexOf(o.bloodGroup);
  const exact: BankResult[] = [];
  const compatible: BankResult[] = [];
  for (const bank of sorted) {
    const same = bank.options.filter((o) => o.bloodGroup === groups[0]);
    if (same.length) exact.push({ ...bank, options: same });
    else compatible.push({ ...bank, options: bank.options.sort((a, b) => order(a) - order(b)) });
  }
  return { exact: exact.slice(0, MAX_PER_LIST), compatible: compatible.slice(0, MAX_PER_LIST) };
}

export async function findBlood(db: Db, input: SearchInput, now = new Date()): Promise<SearchResult> {
  const groups = donorGroups(input.bloodGroup, input.component);
  const oldest = new Date(now.getTime() - config.maxStockAgeDays * 86_400_000);
  const all: (number | null)[] = [...config.searchRadiiKm, null];
  const radii = all.filter((r) => r === null || r > (input.beyondKm ?? 0));
  for (const radiusKm of radii) {
    const box = radiusKm === null ? { minLat: -90, maxLat: 90, minLng: -180, maxLng: 180 } : boundingBox(input, radiusKm);
    const rows = await db.$queryRaw<Candidate[]>`
      SELECT * FROM (
        SELECT b.id AS "bankId", b.name, b.address, b.city, b.state, b.pincode, b.phone, b.helpline, b."openingHours",
          b.latitude, b.longitude, b."locationSource" <> 'DIRECTORY' AS approximate,
          b.category, b."stockReportedAt" AS "reportedAt", EXISTS (SELECT 1 FROM "StaffUser" u WHERE u."bloodBankId" = b.id OR u.role = 'AUTHORITY') AS accepts,
          s.id AS "stockId", s."bloodGroup", s."unitsOnHand" - COALESCE((
            SELECT sum(r.units)::int FROM "Reservation" r WHERE r."stockId" = s.id
              AND (r.status = 'CONFIRMED' OR (r.status = 'PENDING' AND r."expiresAt" > ${now}::timestamptz))), 0) AS available
        FROM "Stock" s JOIN "BloodBank" b ON b.id = s."bloodBankId"
        WHERE s.component = ${input.component}::"Component" AND s."bloodGroup" = ANY(${groups}::text[])
          AND s."unitsOnHand" >= ${input.units}::int
          AND b.live AND b."stockReportedAt" >= ${oldest}::timestamptz
          AND b.latitude BETWEEN ${box.minLat}::float8 AND ${box.maxLat}::float8
          AND b.longitude BETWEEN ${box.minLng}::float8 AND ${box.maxLng}::float8
      ) c WHERE available >= ${input.units}::int`;
    const ranked = rankCandidates(rows, input, groups, input.units, radiusKm);
    if (ranked.exact.length || ranked.compatible.length || radiusKm === null) {
      return { ...ranked, radiusKm, firstRadiusKm: config.searchRadiiKm[0], widened: radiusKm !== all[0] };
    }
  }
  throw new Error("unreachable");
}
