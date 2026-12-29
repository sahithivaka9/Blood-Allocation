import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getDb } from "./db";

const COOKIE = "staff_session";
const MAX_AGE_SECONDS = 8 * 3600;

function sign(payload: string): string {
  const secret = process.env.SESSION_SECRET;
  if (!secret || secret.length < 32) throw new Error('SESSION_SECRET is missing or too short. Run "npm run setup:env".');
  return createHmac("sha256", secret).update(payload).digest("base64url");
}

export function createToken(staffId: number, now = Date.now()): string {
  const payload = `${staffId}.${now + MAX_AGE_SECONDS * 1000}`;
  return `${payload}.${sign(payload)}`;
}

export function readToken(token: string | undefined, now = Date.now()): number | null {
  const match = /^(\d{1,9})\.(\d{1,15})\.([\w-]{43})$/.exec(token ?? "");
  if (!match) return null;
  const expected = Buffer.from(sign(`${match[1]}.${match[2]}`));
  return timingSafeEqual(expected, Buffer.from(match[3])) && Number(match[2]) > now ? Number(match[1]) : null;
}

export async function startSession(staffId: number) {
  (await cookies()).set(COOKIE, createToken(staffId), {
    httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: MAX_AGE_SECONDS,
  });
}

export async function endSession() {
  (await cookies()).delete(COOKIE);
}

/** Every staff page and action calls this. The blood bank always comes from here, never from the browser. */
export async function requireStaff() {
  const id = readToken((await cookies()).get(COOKIE)?.value);
  const staff = id && (await getDb().staffUser.findUnique({
    where: { id }, select: { id: true, email: true, bloodBankId: true, bloodBank: { select: { name: true, city: true } } },
  }));
  if (!staff) redirect("/staff/login");
  return staff;
}
