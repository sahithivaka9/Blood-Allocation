import { post } from "@/lib/api";
import { getDb } from "@/lib/db";
import { describePoint } from "@/lib/places";
import { pointSchema } from "@/lib/validation";

export const POST = post("near", 40, pointSchema, async (point) => ({ label: await describePoint(getDb(), point) }));
