"use server";
import { redirect } from "next/navigation";
import { logIn, setPassword } from "@/lib/accounts";
import { currentUser, endSession, requireAccount, startSession } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { emailEnabled, sendEmail, usesTestInbox } from "@/lib/email";
import { createLoginCode } from "@/lib/login-codes";
import { allow, clientIp } from "@/lib/rate-limit";
import { cancelSchema, emailSchema, loginSchema, newPasswordSchema } from "@/lib/validation";

export type AccountState = { email?: string; error?: string; testInbox?: boolean };
const HOUR = 3_600_000;

/** Only our own reservation pages are allowed here, never another website. */
function afterLogin(form: FormData): string {
  const next = String(form.get("next") ?? "");
  return /^\/r\/[2-9A-Z]{5}-[2-9A-Z]{5}$/.test(next) ? next : "/";
}

export async function userLogin(_: AccountState, form: FormData): Promise<AccountState> {
  const typed = String(form.get("email") ?? "").slice(0, 200);
  const parsed = loginSchema.safeParse({ email: typed.trim(), password: form.get("password") });
  if (!parsed.success) return { email: typed, error: "Enter your email and password." };
  const { email, password } = parsed.data;
  if (!(await allow(`user-login:${await clientIp()}`, 20, HOUR / 4)) || !(await allow(`user-login:${email}`, 10, HOUR / 4))) {
    return { email, error: "Too many attempts. Try again in 15 minutes." };
  }
  const id = await logIn(getDb(), email, password);
  if (!id) return { email, error: "Wrong email or password." };
  await startSession("user", id);
  redirect(afterLogin(form));
}

export async function requestCode(_: AccountState, form: FormData): Promise<AccountState> {
  const parsed = emailSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: "Enter a valid email address." };
  const { email } = parsed.data;
  if (!emailEnabled()) return { error: "Email is not set up on this site yet, so new accounts can't be created." };
  if (!(await allow(`code-ip:${await clientIp()}`, 15, HOUR)) || !(await allow(`code:${email}`, 5, HOUR))) {
    return { error: "Too many codes requested. Try again in an hour." };
  }
  try {
    const code = await createLoginCode(getDb(), email);
    await sendEmail(email, `${code} is your Blood Finder code`,
      `Your code is ${code}\n\nUse it to set your password. It works once, for 10 minutes. Do not share it with anyone.\nIf you did not ask for this code, ignore this email.`);
  } catch (e) {
    console.error("code email failed:", e instanceof Error ? e.name : "unknown error");
    return { error: "We couldn't send the email. Please try again." };
  }
  return { email, testInbox: usesTestInbox() };
}

export async function savePassword(_: AccountState, form: FormData): Promise<AccountState> {
  const parsed = newPasswordSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    return { error: issue.path[0] === "password" ? issue.message : "Enter the 6-digit code from the email." };
  }
  if (!(await allow(`verify:${await clientIp()}`, 30, HOUR))) return { error: "Too many attempts. Try again in an hour." };
  const { email, code, password } = parsed.data;
  const id = await setPassword(getDb(), email, code, password);
  if (!id) return { error: "That code is wrong or has expired. Check it, or ask for a new one." };
  await startSession("user", id);
  redirect("/");
}

export async function logOut() {
  await endSession("user");
  redirect("/login");
}

export async function deleteAccount() {
  const user = await requireAccount();
  await getDb().user.deleteMany({ where: { id: user.id } });
  await endSession("user");
  redirect("/login");
}

/** Links a reservation that has no account. Whoever has the code can do this, but only once. */
export async function followReservation(_: { error?: string; ok?: boolean }, form: FormData) {
  const user = await currentUser();
  const parsed = cancelSchema.safeParse(Object.fromEntries(form));
  if (!user || !parsed.success) return { error: "Please log in again." };
  const { count } = await getDb().request.updateMany({
    where: { userId: null, reservation: { referenceCode: parsed.data.code } }, data: { userId: user.id },
  });
  return count ? { ok: true } : { error: "This reservation is already linked to an account." };
}
