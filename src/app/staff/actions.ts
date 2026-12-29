"use server";
import { compare, hashSync } from "bcryptjs";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { endSession, requireStaff, startSession } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { notify } from "@/lib/notifications";
import { allow, clientIp } from "@/lib/rate-limit";
import { ReservationError, setStock, staffAction } from "@/lib/reservations";
import { loginSchema, staffActionSchema, stockSchema } from "@/lib/validation";

export type FormState = { error?: string; ok?: string };
let dummyHash: string | undefined;

export async function login(_: FormState, form: FormData): Promise<FormState> {
  const parsed = loginSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: "Enter your email and password." };
  const { email, password } = parsed.data;
  if (!(await allow(`login:${await clientIp()}`, 10, 15 * 60_000)) || !(await allow(`login:${email}`, 10, 15 * 60_000))) {
    return { error: "Too many attempts. Try again in 15 minutes." };
  }
  const staff = await getDb().staffUser.findUnique({ where: { email } });
  // Same work for unknown emails, so timing does not reveal who has an account.
  const matches = await compare(password, staff?.passwordHash ?? (dummyHash ??= hashSync("unused", 12)));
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
  if (!parsed.success) return { error: "That action is not valid." };
  return attempt(async () => {
    const id = await staffAction(getDb(), staff, parsed.data.id, parsed.data.action);
    after(() => notify(getDb(), id));
  }, "Saved");
}

export async function updateStock(_: FormState, form: FormData): Promise<FormState> {
  const staff = await requireStaff();
  const parsed = stockSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: "Enter a whole number from 0 to 99999." };
  return attempt(() => setStock(getDb(), staff, parsed.data), "Saved");
}
