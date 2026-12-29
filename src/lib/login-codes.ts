import { randomInt, timingSafeEqual } from "node:crypto";
import { sign } from "./auth";
import type { Db } from "./db";

const MINUTES = 10;
const MAX_ATTEMPTS = 5;
const hashCode = (email: string, code: string) => sign(`code:${email}:${code}`);

/** Replaces any earlier code for this email. */
export async function createLoginCode(db: Db, email: string, now = new Date()): Promise<string> {
  const code = String(randomInt(1_000_000)).padStart(6, "0");
  const data = { codeHash: hashCode(email, code), attempts: 0, expiresAt: new Date(now.getTime() + MINUTES * 60_000) };
  await db.loginCode.upsert({ where: { email }, create: { email, ...data }, update: data });
  return code;
}

/** Returns the user id if the code is right. Codes work once, for 10 minutes, with 5 tries. */
export async function redeemLoginCode(db: Db, email: string, code: string, now = new Date()): Promise<number | null> {
  // Count the try before checking, so simultaneous guesses cannot get extra tries.
  const [row] = await db.loginCode.updateManyAndReturn({
    where: { email, attempts: { lt: MAX_ATTEMPTS }, expiresAt: { gt: now } }, data: { attempts: { increment: 1 } },
  });
  if (!row || !timingSafeEqual(Buffer.from(row.codeHash), Buffer.from(hashCode(email, code)))) return null;
  const { count } = await db.loginCode.deleteMany({ where: { email, codeHash: row.codeHash } });
  if (!count) return null; // Someone else has just used it.
  return (await db.user.upsert({ where: { email }, create: { email }, update: {} })).id;
}
