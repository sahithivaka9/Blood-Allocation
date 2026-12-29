import { config } from "./config";
import type { Db } from "./db";
import { boundingBox, distanceKm, inIndia, type Point } from "./geo";

export type Place = Point & { label: string };

/** Names a point after the nearest blood bank's city, using our own data only. */
export async function describePoint(db: Db, point: Point): Promise<string | null> {
  const box = boundingBox(point, 60);
  const banks = await db.bloodBank.findMany({
    where: { city: { not: "" }, latitude: { gte: box.minLat, lte: box.maxLat }, longitude: { gte: box.minLng, lte: box.maxLng } },
    select: { city: true, state: true, latitude: true, longitude: true },
  });
  const nearest = banks.sort((a, b) => distanceKm(point, a) - distanceKm(point, b))[0];
  return nearest ? `${nearest.city}, ${nearest.state}` : null;
}

const cache = new Map<string, Place[]>();
let nextOnlineLookup = 0;

/** Finds a city, district or PIN code: our directory first, then OpenStreetMap. */
export async function findPlaces(db: Db, query: string): Promise<Place[]> {
  const isPin = /^\d{6}$/.test(query);
  const local = isPin
    ? await db.$queryRaw<Place[]>`
        SELECT 'PIN ' || pincode || ', ' || min(state) AS label,
          percentile_cont(0.5) WITHIN GROUP (ORDER BY latitude) AS latitude,
          percentile_cont(0.5) WITHIN GROUP (ORDER BY longitude) AS longitude
        FROM "BloodBank" WHERE pincode = ${query} GROUP BY pincode`
    : await db.$queryRaw<Place[]>`
        SELECT initcap(place) || ', ' || state AS label,
          percentile_cont(0.5) WITHIN GROUP (ORDER BY latitude) AS latitude,
          percentile_cont(0.5) WITHIN GROUP (ORDER BY longitude) AS longitude
        FROM (SELECT lower(city) AS place, state, latitude, longitude FROM "BloodBank"
              UNION ALL SELECT lower(district), state, latitude, longitude FROM "BloodBank") p
        WHERE place = lower(${query.split(",")[0].trim()})
        GROUP BY place, state ORDER BY count(*) DESC LIMIT 5`;
  if (local.length || !config.placeLookupOnline) return local;

  const key = query.toLowerCase();
  const cached = cache.get(key);
  if (cached) return cached;
  // OpenStreetMap allows one lookup per second.
  const wait = Math.max(0, nextOnlineLookup - Date.now());
  if (wait > 5000) return [];
  nextOnlineLookup = Date.now() + wait + 1100;
  await new Promise((resolve) => setTimeout(resolve, wait));
  try {
    const params = new URLSearchParams({ format: "jsonv2", countrycodes: "in", limit: "5" });
    params.set(isPin ? "postalcode" : "q", query);
    const res = await fetch(`https://nominatim.openstreetmap.org/search?${params}`, {
      headers: { "User-Agent": "blood-finder-demo/1.0", "Accept-Language": "en" }, signal: AbortSignal.timeout(6000),
    });
    if (!res.ok) return [];
    const found = ((await res.json()) as { display_name: string; lat: string; lon: string }[])
      .map((p) => ({ label: p.display_name.slice(0, 110), latitude: Number(p.lat), longitude: Number(p.lon) }))
      .filter(inIndia);
    if (cache.size > 1000) cache.clear();
    cache.set(key, found);
    return found;
  } catch {
    return [];
  }
}
