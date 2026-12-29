import type { Metadata } from "next";
import { StaffNav } from "@/components/StaffNav";
import { requireStaff } from "@/lib/auth";
import { COMPONENT_LABELS } from "@/lib/compatibility";
import { config } from "@/lib/config";
import { getDb } from "@/lib/db";
import { formatIndia } from "@/lib/format";
import { effectiveStatus } from "@/lib/reservations";
import { pastRequests } from "@/lib/staff-queries";

export const metadata: Metadata = { title: "History", robots: { index: false } };

const LABELS = { PENDING: "Waiting", CONFIRMED: "Confirmed", COMPLETED: "Completed", CANCELLED: "Cancelled by requester", RELEASED: "Released", EXPIRED: "Expired" };

export default async function HistoryPage() {
  const staff = await requireStaff();
  const past = await pastRequests(getDb(), staff.bloodBankId);
  return (
    <>
      <StaffNav bank={`${staff.bloodBank.name}, ${staff.bloodBank.city}`} />
      <h1>History</h1>
      <p className="muted">The latest 100 finished requests. Patient details are erased {config.patientRetentionDays} days after a request ends.</p>
      {!past.length && <p>No finished requests yet.</p>}
      <ul className="cards">
        {past.map((r) => (
          <li key={r.id} className="card">
            <div className="card-top"><strong>{LABELS[effectiveStatus(r)]}</strong><span>{r.request.urgency === "EMERGENCY" ? "Emergency" : "Normal"}</span></div>
            <p><b className="group">{r.stock.bloodGroup}</b> {COMPONENT_LABELS[r.stock.component]}, {r.units} unit{r.units === 1 ? "" : "s"}</p>
            <p>{r.request.patientName || "Patient details erased"}</p>
            <p className="muted">Code {r.referenceCode} · Requested {formatIndia(r.createdAt)}</p>
          </li>
        ))}
      </ul>
    </>
  );
}
