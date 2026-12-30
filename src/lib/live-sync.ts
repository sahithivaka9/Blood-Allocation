import { config } from "./config";
import type { Db } from "./db";
import { fetchState } from "./eraktkosh";
import { boundingBox, type Point } from "./geo";

type StateData = Awaited<ReturnType<typeof fetchState>>;
export type LiveStatus = { current: boolean; checkedAt: Date | string | null };

/** Saves one state in a single transaction. The latest news wins, whether from e-RaktKosh or from staff here. */
export async function saveState(db: Db, stateCode: number, { banks, stock }: StateData, now = new Date()) {
  await db.$transaction(async (tx) => {
    await tx.$executeRaw`
      INSERT INTO "BloodBank" ("sourceId", name, address, city, district, state, pincode, phone, category,
        latitude, longitude, "locationSource", live, "stateCode", "stockReportedAt")
      SELECT "sourceId", name, address, city, district, state, pincode, phone, category,
        latitude, longitude, "locationSource"::"LocationSource", true, ${stateCode}::int, "reportedAt"
      FROM jsonb_to_recordset(${JSON.stringify(banks)}::jsonb) AS r("sourceId" text, name text, address text, city text,
        district text, state text, pincode text, phone text, category text, latitude float8, longitude float8,
        "locationSource" text, "reportedAt" timestamptz)
      ON CONFLICT ("sourceId") DO UPDATE SET name = EXCLUDED.name, address = EXCLUDED.address, city = EXCLUDED.city,
        district = EXCLUDED.district, state = EXCLUDED.state, pincode = EXCLUDED.pincode, phone = EXCLUDED.phone,
        category = EXCLUDED.category, latitude = EXCLUDED.latitude, longitude = EXCLUDED.longitude,
        "locationSource" = EXCLUDED."locationSource", live = true, "stateCode" = EXCLUDED."stateCode",
        "stockReportedAt" = EXCLUDED."stockReportedAt"`;
    // Blood banks that have left the list are no longer offered, but their reservations are kept.
    await tx.bloodBank.updateMany({ where: { stateCode, live: true, sourceId: { notIn: banks.map((b) => b.sourceId) } }, data: { live: false } });
    await tx.$executeRaw`
      INSERT INTO "Stock" AS s ("bloodBankId", "bloodGroup", component, "unitsOnHand", "updatedAt")
      SELECT b.id, r."bloodGroup", r.component::"Component", r.units, ${now}::timestamptz
      FROM jsonb_to_recordset(${JSON.stringify(stock)}::jsonb) AS r("sourceId" text, "bloodGroup" text, component text, units int)
      JOIN "BloodBank" b ON b."sourceId" = r."sourceId"
      ORDER BY b.id, r.component, r."bloodGroup"
      ON CONFLICT ("bloodBankId", component, "bloodGroup") DO UPDATE SET "unitsOnHand" = EXCLUDED."unitsOnHand", "updatedAt" = EXCLUDED."updatedAt"
      WHERE s."unitsOnHand" <> EXCLUDED."unitsOnHand" AND (s."staffUpdatedAt" IS NULL
        OR s."staffUpdatedAt" < (SELECT "stockReportedAt" FROM "BloodBank" WHERE id = s."bloodBankId"))`;
    // Anything the blood bank no longer lists counts as none.
    await tx.$executeRaw`
      UPDATE "Stock" s SET "unitsOnHand" = 0, "updatedAt" = ${now}::timestamptz FROM "BloodBank" b
      WHERE b.id = s."bloodBankId" AND b.live AND b."stateCode" = ${stateCode}::int AND s."unitsOnHand" > 0
        AND (s."staffUpdatedAt" IS NULL OR s."staffUpdatedAt" < b."stockReportedAt")
        AND NOT EXISTS (SELECT 1 FROM jsonb_to_recordset(${JSON.stringify(stock)}::jsonb) AS r("sourceId" text, "bloodGroup" text, component text)
          WHERE r."sourceId" = b."sourceId" AND r."bloodGroup" = s."bloodGroup" AND r.component::"Component" = s.component)`;
    await tx.stateSync.upsert({ where: { stateCode }, create: { stateCode, fetchedAt: now }, update: { fetchedAt: now, startedAt: null, failedAt: null } });
  }, { timeout: 60_000, maxWait: 10_000 });
}

/** Refreshes a state unless it is fresh, or being refreshed by someone else. Never throws. */
export async function refreshState(db: Db, stateCode: number, load = fetchState, now = new Date()): Promise<"done" | "skipped" | "failed"> {
  const minutesAgo = (n: number) => new Date(now.getTime() - n * 60_000);
  try {
    await db.stateSync.upsert({ where: { stateCode }, create: { stateCode }, update: {} });
    // Only one request can win this update, however many people search at once.
    const { count } = await db.stateSync.updateMany({
      where: { stateCode, AND: [
        { OR: [{ fetchedAt: null }, { fetchedAt: { lte: minutesAgo(config.liveRefreshMinutes) } }] },
        { OR: [{ startedAt: null }, { startedAt: { lte: minutesAgo(2) } }] },
        { OR: [{ failedAt: null }, { failedAt: { lte: minutesAgo(1) } }] },
      ] },
      data: { startedAt: now },
    });
    if (!count) return "skipped";
    await saveState(db, stateCode, await load(stateCode, now), now);
    return "done";
  } catch (e) {
    console.error(`e-RaktKosh state ${stateCode} failed:`, e instanceof Error ? e.message.slice(0, 200) : "unknown error");
    await db.stateSync.updateMany({ where: { stateCode }, data: { startedAt: null, failedAt: now } }).catch(() => {});
    return "failed";
  }
}

const WAIT_MS = 8000;

/** Refreshes the states around a point. Waits a few seconds at most: in an emergency, slightly old stock beats no answer. */
export async function refreshNearby(db: Db, point: Point): Promise<{ status: LiveStatus; work: Promise<unknown> }> {
  const box = boundingBox(point, 60);
  const near = await db.bloodBank.groupBy({
    by: ["stateCode"], where: { live: true, latitude: { gte: box.minLat, lte: box.maxLat }, longitude: { gte: box.minLng, lte: box.maxLng } },
  });
  const codes = near.flatMap((n) => n.stateCode ?? []);
  const work = Promise.all(codes.map((code) => refreshState(db, code)));
  let timer: NodeJS.Timeout | undefined;
  await Promise.race([work, new Promise((resolve) => { timer = setTimeout(resolve, WAIT_MS); })]);
  clearTimeout(timer);

  // The oldest nearby state decides, so we never claim to be fresher than we are.
  const states = await db.stateSync.findMany({ where: codes.length ? { stateCode: { in: codes } } : {} });
  const times = states.map((s) => s.fetchedAt?.getTime() ?? 0);
  const oldest = times.length ? Math.min(...times) : 0;
  return {
    status: { checkedAt: oldest ? new Date(oldest) : null, current: Date.now() - oldest <= (config.liveRefreshMinutes + 2) * 60_000 }, work,
  };
}
