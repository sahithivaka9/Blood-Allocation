export type Point = { latitude: number; longitude: number };

export const INDIA = { minLat: 6, maxLat: 37.5, minLng: 68, maxLng: 97.5 };

export function inIndia(p: Point): boolean {
  return p.latitude >= INDIA.minLat && p.latitude <= INDIA.maxLat &&
    p.longitude >= INDIA.minLng && p.longitude <= INDIA.maxLng;
}

/** Straight-line (great-circle) distance in kilometres. */
export function distanceKm(a: Point, b: Point): number {
  const rad = Math.PI / 180;
  const h = Math.sin(((b.latitude - a.latitude) * rad) / 2) ** 2 +
    Math.cos(a.latitude * rad) * Math.cos(b.latitude * rad) *
    Math.sin(((b.longitude - a.longitude) * rad) / 2) ** 2;
  return 12742 * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** A box that fully contains the circle, used to narrow the database query. */
export function boundingBox(p: Point, km: number) {
  const lat = km / 110;
  const lng = km / (110 * Math.max(0.1, Math.cos(((Math.abs(p.latitude) + lat) * Math.PI) / 180)));
  return { minLat: p.latitude - lat, maxLat: p.latitude + lat, minLng: p.longitude - lng, maxLng: p.longitude + lng };
}

export function median(values: number[]): number {
  const s = [...values].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}
