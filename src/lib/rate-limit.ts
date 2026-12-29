import { createHash } from "node:crypto";
import { headers } from "next/headers";
import { type Db, getDb } from "./db";

/** Counts in the database, so limits hold when a host runs several copies of the site. */
export async function allow(name: string, limit: number, windowMs: number, db: Db = getDb(), now = new Date()): Promise<boolean> {
  const key = createHash("sha256").update(`${process.env.SESSION_SECRET}:${name}`).digest("base64url");
  const resetAt = new Date(now.getTime() + windowMs);
  const [row] = await db.$queryRaw<{ count: number }[]>`
    INSERT INTO "RateLimit" AS r (key, count, "resetAt") VALUES (${key}, 1, ${resetAt}::timestamptz)
    ON CONFLICT (key) DO UPDATE SET
      count = CASE WHEN r."resetAt" <= ${now}::timestamptz THEN 1 ELSE r.count + 1 END,
      "resetAt" = CASE WHEN r."resetAt" <= ${now}::timestamptz THEN ${resetAt}::timestamptz ELSE r."resetAt" END
    RETURNING count`;
  return row.count <= limit;
}

export async function clientIp(): Promise<string> {
  return (await headers()).get("x-forwarded-for")?.split(",")[0].trim() || "local";
}
