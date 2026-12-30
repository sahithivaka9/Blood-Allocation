function positive(name: string, fallback: number): number {
  const raw = process.env[name];
  if (!raw) return fallback;
  const value = Number(raw);
  if (!Number.isFinite(value) || value <= 0) throw new Error(`${name} must be a positive number`);
  return value;
}

export const config = {
  lockHours: {
    EMERGENCY: positive("LOCK_HOURS_EMERGENCY", 2),
    NORMAL: positive("LOCK_HOURS_NORMAL", 24),
  },
  /** After this long without an answer, the request page tells people to call the blood bank. */
  callAfterMinutes: {
    EMERGENCY: positive("CALL_AFTER_MINUTES_EMERGENCY", 5),
    NORMAL: positive("CALL_AFTER_MINUTES_NORMAL", 60),
  },
  maxUnits: Math.floor(positive("MAX_UNITS_PER_REQUEST", 10)),
  maxActiveLocksPerPhone: Math.floor(positive("MAX_ACTIVE_LOCKS_PER_PHONE", 3)),
  patientRetentionDays: positive("PATIENT_RETENTION_DAYS", 30),
  searchRadiiKm: (process.env.SEARCH_RADII_KM || "25,50,100,250")
    .split(",").map(Number).filter((n) => n > 0).sort((a, b) => a - b),
  /** Off while the site is being built. Staff always need to log in. */
  requireLogin: process.env.REQUIRE_LOGIN === "true",
  /** Ask e-RaktKosh again when our copy of a state is older than this. */
  liveRefreshMinutes: positive("LIVE_REFRESH_MINUTES", 15),
  /** Hide stock that a blood bank has not updated for this long. */
  maxStockAgeDays: positive("MAX_STOCK_AGE_DAYS", 3),
  placeLookupOnline: process.env.PLACE_LOOKUP_ONLINE !== "false",
};
