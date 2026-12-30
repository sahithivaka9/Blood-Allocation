import { after } from "next/server";
import { post } from "@/lib/api";
import { getDb } from "@/lib/db";
import { notify } from "@/lib/notifications";
import { cancelByCode } from "@/lib/reservations";
import { cancelSchema } from "@/lib/validation";

export const POST = post("cancel", 10, cancelSchema, async ({ code }, user) => {
  const id = await cancelByCode(getDb(), code, user?.id ?? null);
  after(() => notify(getDb(), id));
  return { ok: true };
});
