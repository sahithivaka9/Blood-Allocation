import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { config } from "./config";
import { getDb } from "./db";

/** Staff and public sessions are signed differently, so one can never be used as the other. */
const SESSIONS = {
  staff: { cookie: "staff_session", seconds: 8 * 3600 },
  user: { cookie: "user_session", seconds: 30 * 86_400 },
} as const;
type Kind = keyof typeof SESSIONS;

export function sign(payload: string): string {
  const secret = process.env.SESSION_SECRET;
  if (!secret || secret.length < 32) throw new Error('SESSION_SECRET is missing or too short. Run "npm run setup:env".');
  return createHmac("sha256", secret).update(payload).digest("base64url");
}

export function createToken(kind: Kind, id: number, now = Date.now()): string {
  const payload = `${id}.${now + SESSIONS[kind].seconds * 1000}`;
  return `${payload}.${sign(`${kind}:${payload}`)}`;
}

export function readToken(kind: Kind, token: string | undefined, now = Date.now()): { id: number; issuedAt: number } | null {
  const match = /^(\d{1,9})\.(\d{1,15})\.([\w-]{43})$/.exec(token ?? "");
  if (!match) return null;
  const expected = Buffer.from(sign(`${kind}:${match[1]}.${match[2]}`));
  return timingSafeEqual(expected, Buffer.from(match[3])) && Number(match[2]) > now
    ? { id: Number(match[1]), issuedAt: Number(match[2]) - SESSIONS[kind].seconds * 1000 } : null;
}

export async function startSession(kind: Kind, id: number) {
  (await cookies()).set(SESSIONS[kind].cookie, createToken(kind, id), {
    httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: SESSIONS[kind].seconds,
  });
}

export async function endSession(kind: Kind) {
  (await cookies()).delete(SESSIONS[kind].cookie);
}

/** The logged-in member of the public, or null. */
export async function currentUser() {
  const session = readToken("user", (await cookies()).get(SESSIONS.user.cookie)?.value);
  if (!session) return null;
  const user = await getDb().user.findUnique({ where: { id: session.id }, select: { id: true, email: true, passwordChangedAt: true } });
  // A new password logs out every older session.
  if (!user?.passwordChangedAt || session.issuedAt < user.passwordChangedAt.getTime()) return null;
  return { id: user.id, email: user.email };
}

/** Every public page except the login pages calls this. Returns null for guests when login is switched off. */
export async function requireUser(next = "") {
  const user = await currentUser();
  return user || !config.requireLogin ? user : redirect(next ? `/login?next=${encodeURIComponent(next)}` : "/login");
}

/** For pages that only make sense with an account. */
export async function requireAccount() {
  return (await currentUser()) ?? redirect("/login");
}

/** Every staff page and action calls this. The blood bank always comes from here, never from the browser. */
export async function requireStaff() {
  const session = readToken("staff", (await cookies()).get(SESSIONS.staff.cookie)?.value);
  const staff = session && (await getDb().staffUser.findUnique({
    where: { id: session.id }, select: { id: true, email: true, role: true, bloodBankId: true, bloodBank: { select: { name: true, city: true } } },
  }));
  if (!staff) redirect("/staff/login");
  return staff;
}

/** Pages about one blood bank's own stock. The authority has none, so it goes back to the requests. */
export async function requireBankStaff() {
  const staff = await requireStaff();
  if (staff.bloodBankId === null) redirect("/staff");
  return { ...staff, bloodBankId: staff.bloodBankId };
}
