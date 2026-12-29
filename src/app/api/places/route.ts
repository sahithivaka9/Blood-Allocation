import { post } from "@/lib/api";
import { getDb } from "@/lib/db";
import { findPlaces } from "@/lib/places";
import { placeSchema } from "@/lib/validation";

export const POST = post("places", 20, placeSchema, async ({ query }) => ({ places: await findPlaces(getDb(), query) }));
