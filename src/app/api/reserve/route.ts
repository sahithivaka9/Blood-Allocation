import { post } from "@/lib/api";
import { getDb } from "@/lib/db";
import { reserveUnits } from "@/lib/reservations";
import { reserveSchema } from "@/lib/validation";

export const POST = post("reserve", 6, reserveSchema, async (input) => ({
  code: (await reserveUnits(getDb(), input)).referenceCode,
}));
