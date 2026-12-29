"use server";
import { redirect } from "next/navigation";
import { currentUser, endSession, requireUser, startSession } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { emailEnabled, sendEmail } from "@/lib/email";
import { createLoginCode, redeemLoginCode } from "@/lib/login-codes";
import { allow, clientIp } from "@/lib/rate-limit";
import { cancelSchema, codeSchema, emailSchema } from "@/lib/validation";

export type SignInState = { email?: string; error?: string };
const HOUR = 3_600_000;

export async function requestCode(_: SignInState, form: FormData): Promise<SignInState> {
  const parsed = emailSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: "Enter a valid email address." };
  const { email } = parsed.data;
  if (!emailEnabled()) return { error: "Email is not set up on this site yet. You can still reserve without signing in." };
  if (!(await allow(`code-ip:${await clientIp()}`, 15, HOUR)) || !(await allow(`code:${email}`, 5, HOUR))) {
    return { error: "Too many codes requested. Try again in an hour. You can still reserve without signing in." };
  }
  try {
    const code = await createLoginCode(getDb(), email);
    await sendEmail(email, `${code} is your Blood Finder code`,
      `Your sign-in code is ${code}\n\nIt works once, for 10 minutes. Do not share it with anyone.\nIf you did not ask for this code, ignore this email.`);
  } catch (e) {
    console.error("sign-in email failed:", e instanceof Error ? e.name : "unknown error");
    return { error: "We couldn't send the email. Try again, or reserve without signing in." };
  }
  return { email };
}

export async function verifyCode(_: SignInState, form: FormData): Promise<SignInState> {
  const email = String(form.get("email") ?? "");
  const parsed = codeSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { email, error: "Enter the 6-digit code from the email." };
  if (!(await allow(`verify:${await clientIp()}`, 30, HOUR))) return { email, error: "Too many attempts. Try again in an hour." };
  const id = await redeemLoginCode(getDb(), parsed.data.email, parsed.data.code);
  if (!id) return { email, error: "That code is wrong or has expired. Check it, or ask for a new one." };
  await startSession("user", id);
  // Only our own reservation pages are allowed here, never another website.
  const next = String(form.get("next") ?? "");
  redirect(/^\/r\/[2-9A-Z]{5}-[2-9A-Z]{5}$/.test(next) ? next : "/account");
}

export async function signOut() {
  await endSession("user");
  redirect("/");
}

export async function deleteAccount() {
  const user = await requireUser();
  await getDb().user.deleteMany({ where: { id: user.id } });
  await endSession("user");
  redirect("/");
}

/** Links a reservation made without signing in. Whoever has the code can do this, but only once. */
export async function followReservation(_: { error?: string; ok?: boolean }, form: FormData) {
  const user = await currentUser();
  const parsed = cancelSchema.safeParse(Object.fromEntries(form));
  if (!user || !parsed.success) return { error: "Please sign in again." };
  const { count } = await getDb().request.updateMany({
    where: { userId: null, reservation: { referenceCode: parsed.data.code } }, data: { userId: user.id },
  });
  return count ? { ok: true } : { error: "This reservation is already linked to an account." };
}
