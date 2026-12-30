import { after } from "next/server";
import { post } from "@/lib/api";
import { cleanUp } from "@/lib/cleanup";
import { getDb } from "@/lib/db";
import { notify } from "@/lib/notifications";
import { allow, clientIp } from "@/lib/rate-limit";
import { ReservationError, reserveUnits } from "@/lib/reservations";
import { reserveSchema } from "@/lib/validation";

export const POST = post("reserve", 6, reserveSchema, async (input, user) => {
  // Search stays open, but one connection cannot tie up stock all day.
  if (!(await allow(`reserve-day:${await clientIp()}`, 20, 86_400_000))) {
    throw new ReservationError("Too many requests from this connection today. Please call the blood bank.");
  }
  const { id, referenceCode } = await reserveUnits(getDb(), { ...input, userId: user?.id });
  after(() => notify(getDb(), id));
  after(cleanUp);
  return { code: referenceCode };
});
