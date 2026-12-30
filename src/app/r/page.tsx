import type { Metadata } from "next";
import { FindReservation } from "@/components/FindReservation";
import { MyRequests } from "@/components/MyRequests";
import { requireUser } from "@/lib/auth";

export const metadata: Metadata = { title: "My requests" };

export default async function RequestsPage() {
  await requireUser();
  return (
    <>
      <h1>My requests</h1>
      <p className="muted">Requests made on this device. The status updates by itself.</p>
      <MyRequests />
      <section className="panel"><h2>Find a request by its code</h2><FindReservation /></section>
    </>
  );
}
