import { after } from "next/server";
import { post } from "@/lib/api";
import { cleanUp } from "@/lib/cleanup";
import { getDb } from "@/lib/db";
import { reserveUnits } from "@/lib/reservations";
import { reserveSchema } from "@/lib/validation";

export const POST = post("reserve", 6, reserveSchema, async (input) => {
  after(cleanUp);
  return { code: (await reserveUnits(getDb(), input)).referenceCode };
});
