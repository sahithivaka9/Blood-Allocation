import type { Metadata } from "next";
import Link from "next/link";
import { after } from "next/server";
import { AutoRefresh } from "@/components/AutoRefresh";
import { Countdown } from "@/components/Countdown";
import { RequestActions } from "@/components/StaffForms";
import { StaffNav } from "@/components/StaffNav";
import { requireStaff } from "@/lib/auth";
import { cleanUp } from "@/lib/cleanup";
import { COMPONENT_LABELS } from "@/lib/compatibility";
import { getDb } from "@/lib/db";
import { ago, formatIndia, plural } from "@/lib/format";
import { firstPhone } from "@/lib/phone";
import { activeRequests } from "@/lib/staff-queries";

export const metadata: Metadata = { title: "Requests", robots: { index: false } };

const VIEWS = { waiting: "Waiting", accepted: "Accepted" } as const;

export default async function StaffPage({ searchParams }: { searchParams: Promise<{ view?: string | string[] }> }) {
  const staff = await requireStaff();
  after(cleanUp);
  const view = (await searchParams).view === "accepted" ? "accepted" : "waiting";
  const all = await activeRequests(getDb(), staff);
  const lists = { waiting: all.filter((r) => r.status === "PENDING"), accepted: all.filter((r) => r.status === "CONFIRMED") };
  const requests = lists[view];
  const emergencies = lists.waiting.filter((r) => r.request.urgency === "EMERGENCY").length;
  const authority = staff.role === "AUTHORITY";
  return (
    <>
      <AutoRefresh seconds={30} />
      <StaffNav bank={staff.bloodBank} />
      <h1>Requests</h1>
      {emergencies > 0 && <p className="error" role="status">{emergencies} emergency request{emergencies === 1 ? " is" : "s are"} waiting for an answer.</p>}
      <nav className="tabs" aria-label="Request lists">
        {(Object.keys(VIEWS) as (keyof typeof VIEWS)[]).map((v) => (
          <Link key={v} href={v === "waiting" ? "/staff" : `/staff?view=${v}`} aria-current={v === view ? "page" : undefined}>{VIEWS[v]} <b>{lists[v].length}</b></Link>
        ))}
      </nav>
      {!requests.length && <p className="panel empty">{view === "waiting" ? "No requests are waiting. New ones appear here by themselves." : "No accepted requests to hand over."}</p>}
      <ul className="cards">
        {requests.map(({ id, status, expiresAt, referenceCode, units, request, stock }) => {
          const tel = firstPhone(stock.bloodBank.phone);
          return (
            <li key={id} className={`card ${request.urgency === "EMERGENCY" ? "is-emergency" : ""}`}>
              <div className="card-top">
                <strong>{request.urgency === "EMERGENCY" ? "EMERGENCY" : "Normal"}</strong>
                {status === "PENDING" ? <Countdown until={expiresAt.toISOString()} /> : <span className="pill">Accepted</span>}
              </div>
              <p className="stock"><b className="group">{stock.bloodGroup}</b><span>{COMPONENT_LABELS[stock.component]}, <b>{plural(units)}</b></span></p>
              {stock.bloodGroup !== request.bloodGroup && <p className="tag amber">Patient is {request.bloodGroup}: check compatibility</p>}
              <dl>
                <dt>Patient</dt><dd><strong>{request.patientName}</strong>, <a href={`tel:+91${request.contactPhone}`}>{request.contactPhone}</a></dd>
                <dt>Needed at</dt><dd>{[request.hospital, request.locationLabel].filter(Boolean).join(", ")}</dd>
                {authority && <><dt>Blood bank</dt><dd>{[stock.bloodBank.name, stock.bloodBank.city, stock.bloodBank.state].filter(Boolean).join(", ")}</dd></>}
                <dt>Latest stock</dt><dd>{plural(stock.unitsOnHand)}{stock.bloodBank.stockReportedAt && `, reported ${ago(stock.bloodBank.stockReportedAt)}`}</dd>
                <dt>Code</dt><dd>{referenceCode}</dd>
                {status === "PENDING" && <><dt>Answer by</dt><dd>{formatIndia(expiresAt)}</dd></>}
              </dl>
              {authority && (tel ? <a className="button call" href={`tel:${tel}`}>Call blood bank: {stock.bloodBank.phone}</a> : <p>Blood bank phone: {stock.bloodBank.phone}</p>)}
              <RequestActions id={id} accepted={status === "CONFIRMED"} authority={authority} />
            </li>
          );
        })}
      </ul>
    </>
  );
}
