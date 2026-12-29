import type { Metadata } from "next";
import { after } from "next/server";
import { AutoRefresh } from "@/components/AutoRefresh";
import { Countdown } from "@/components/Countdown";
import { RequestActions } from "@/components/StaffForms";
import { StaffNav } from "@/components/StaffNav";
import { requireStaff } from "@/lib/auth";
import { cleanUp } from "@/lib/cleanup";
import { COMPONENT_LABELS } from "@/lib/compatibility";
import { getDb } from "@/lib/db";
import { formatIndia } from "@/lib/format";
import { activeRequests } from "@/lib/staff-queries";

export const metadata: Metadata = { title: "Requests", robots: { index: false } };

export default async function StaffPage() {
  const staff = await requireStaff();
  after(cleanUp);
  const requests = await activeRequests(getDb(), staff.bloodBankId);
  return (
    <>
      <AutoRefresh seconds={30} />
      <StaffNav bank={`${staff.bloodBank.name}, ${staff.bloodBank.city}`} />
      <h1>Requests ({requests.length})</h1>
      {!requests.length && <p>No active requests.</p>}
      <ul className="cards">
        {requests.map(({ id, status, expiresAt, referenceCode, units, request, stock }) => (
          <li key={id} className={`card ${request.urgency === "EMERGENCY" ? "is-emergency" : ""}`}>
            <div className="card-top">
              <strong>{request.urgency === "EMERGENCY" ? "EMERGENCY" : "Normal"}</strong>
              <span>{status === "CONFIRMED" ? "Confirmed" : "Waiting"}</span>
            </div>
            <p><b className="group">{stock.bloodGroup}</b> {COMPONENT_LABELS[stock.component]}, {units} unit{units === 1 ? "" : "s"}</p>
            {stock.bloodGroup !== request.bloodGroup && <p className="tag amber">Patient is {request.bloodGroup}: check compatibility</p>}
            <p><strong>{request.patientName}</strong>, <a href={`tel:+91${request.contactPhone}`}>{request.contactPhone}</a></p>
            <p className="muted">Code {referenceCode} · Location: {request.locationLabel}</p>
            {status === "PENDING"
              ? <p>Expires {formatIndia(expiresAt)} <Countdown until={expiresAt.toISOString()} /></p>
              : <p>Held until you complete or release it.</p>}
            <RequestActions id={id} confirmed={status === "CONFIRMED"} />
          </li>
        ))}
      </ul>
    </>
  );
}
