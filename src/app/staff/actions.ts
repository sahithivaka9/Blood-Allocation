"use server";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { endSession, requireBankStaff, requireStaff, startSession } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { notify } from "@/lib/notifications";
import { passwordMatches } from "@/lib/accounts";
import { allow, clientIp } from "@/lib/rate-limit";
import { ReservationError, setStock, staffAction } from "@/lib/reservations";
import { loginSchema, staffActionSchema, stockSchema } from "@/lib/validation";

export type FormState = { error?: string; ok?: string };

export async function login(_: FormState, form: FormData): Promise<FormState> {
  const parsed = loginSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: "Enter your email and password." };
  const { email, password } = parsed.data;
  if (!(await allow(`login:${await clientIp()}`, 10, 15 * 60_000)) || !(await allow(`login:${email}`, 10, 15 * 60_000))) {
    return { error: "Too many attempts. Try again in 15 minutes." };
  }
  const staff = await getDb().staffUser.findUnique({ where: { email } });
  const matches = await passwordMatches(password, staff?.passwordHash);
  if (!staff || !matches) return { error: "Wrong email or password." };
  await startSession("staff", staff.id);
  redirect("/staff");
}

export async function logout() {
  await endSession("staff");
  redirect("/staff/login");
}

async function attempt(run: () => Promise<void>, ok: string): Promise<FormState> {
  try {
    await run();
    return { ok };
  } catch (e) {
    if (e instanceof ReservationError) return { error: e.message };
    console.error("staff action failed:", e instanceof Error ? e.name : "unknown error");
    return { error: "Something went wrong. Please try again." };
  }
}

export async function updateRequest(_: FormState, form: FormData): Promise<FormState> {
  const staff = await requireStaff();
  const parsed = staffActionSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const { id: requestId, action, reason, agreed } = parsed.data;
  // e-RaktKosh cannot hold units, so the authority must check with the blood bank before promising them.
  if (action === "confirm" && staff.role === "AUTHORITY" && !agreed) return { error: "Call the blood bank first, then tick the box." };
  return attempt(async () => {
    const id = await staffAction(getDb(), staff, requestId, action, new Date(), action === "decline" ? reason : undefined);
    after(() => notify(getDb(), id));
  }, "Saved");
}

export async function updateStock(_: FormState, form: FormData): Promise<FormState> {
  const staff = await requireBankStaff();
  const parsed = stockSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: "Enter a whole number from 0 to 99999." };
  return attempt(() => setStock(getDb(), staff, parsed.data), "Saved");
}
