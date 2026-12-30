import { after } from "next/server";
import { post } from "@/lib/api";
import { cleanUp } from "@/lib/cleanup";
import { getDb } from "@/lib/db";
import { refreshNearby } from "@/lib/live-sync";
import { findBlood } from "@/lib/matching";
import { searchSchema } from "@/lib/validation";

export const maxDuration = 60;

export const POST = post("search", 30, searchSchema, async (input) => {
  after(cleanUp);
  const db = getDb();
  const { status, work } = await refreshNearby(db, input);
  after(() => work); // A slow refresh carries on after the reply, ready for the next search.
  return { ...(await findBlood(db, input)), source: status };
});
