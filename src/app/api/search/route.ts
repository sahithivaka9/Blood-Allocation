import { post } from "@/lib/api";
import { getDb } from "@/lib/db";
import { findBlood } from "@/lib/matching";
import { searchSchema } from "@/lib/validation";

export const POST = post("search", 30, searchSchema, (input) => findBlood(getDb(), input));
