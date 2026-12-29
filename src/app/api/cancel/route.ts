import { post } from "@/lib/api";
import { getDb } from "@/lib/db";
import { cancelByCode } from "@/lib/reservations";
import { cancelSchema } from "@/lib/validation";

export const POST = post("cancel", 10, cancelSchema, async ({ code }) => {
  await cancelByCode(getDb(), code);
  return { ok: true };
});
