import { after } from "next/server";
import { post } from "@/lib/api";
import { cleanUp } from "@/lib/cleanup";
import { getDb } from "@/lib/db";
import { findBlood } from "@/lib/matching";
import { searchSchema } from "@/lib/validation";

export const POST = post("search", 30, searchSchema, (input) => {
  after(cleanUp);
  return findBlood(getDb(), input);
});
