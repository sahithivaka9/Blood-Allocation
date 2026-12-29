import { after } from "next/server";
import { post } from "@/lib/api";
import { currentUser } from "@/lib/auth";
import { cleanUp } from "@/lib/cleanup";
import { getDb } from "@/lib/db";
import { notify } from "@/lib/notifications";
import { reserveUnits } from "@/lib/reservations";
import { reserveSchema } from "@/lib/validation";

export const POST = post("reserve", 6, reserveSchema, async (input) => {
  const user = await currentUser();
  const { id, referenceCode } = await reserveUnits(getDb(), { ...input, userId: user?.id });
  after(() => notify(getDb(), id));
  after(cleanUp);
  return { code: referenceCode };
});
