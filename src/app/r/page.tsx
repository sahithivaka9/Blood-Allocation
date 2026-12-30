import type { Metadata } from "next";
import { FindReservation } from "@/components/FindReservation";
import { requireUser } from "@/lib/auth";

export const metadata: Metadata = { title: "Find your reservation" };

export default async function FindReservationPage() {
  await requireUser();
  return <><h1>Find your reservation</h1><p>Enter the reference code you were given when you reserved.</p><FindReservation /></>;
}
