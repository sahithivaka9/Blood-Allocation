import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { after } from "next/server";
import { AutoRefresh } from "@/components/AutoRefresh";
import { BankLinks } from "@/components/BankLinks";
import { CancelButton } from "@/components/CancelButton";
import { Countdown } from "@/components/Countdown";
import { FollowButton } from "@/components/AccountForms";
import { SafetyNotice } from "@/components/SafetyNotice";
import { requireUser } from "@/lib/auth";
import { cleanUp } from "@/lib/cleanup";
import { COMPONENT_LABELS } from "@/lib/compatibility";
import { getDb } from "@/lib/db";
import { formatIndia } from "@/lib/format";
import { firstPhone } from "@/lib/phone";
import { allow, clientIp } from "@/lib/rate-limit";
import { effectiveStatus } from "@/lib/reservations";
import { STATUS_LABELS } from "@/lib/status";
import { cancelSchema } from "@/lib/validation";

export const metadata: Metadata = { title: "Your request", robots: { index: false, follow: false } };

const DETAIL = {
  PENDING: "The units are kept from other requests on this website, but they are not promised until your request is accepted.",
  CONFIRMED: "Your units are being kept for you. Call the blood bank before you travel, and take this code.",
  COMPLETED: "The blood has been handed over.",
  CANCELLED: "The units are available to others again.",
  DECLINED: "Please call the blood bank, or search again.",
  RELEASED: "The units are no longer kept for you. Please call the blood bank, or search again.",
  EXPIRED: "Nobody accepted it in time, so the units are available to others again. Search again if you still need blood.",
};
const STEP = { PENDING: 1, CONFIRMED: 2, COMPLETED: 3, CANCELLED: 1, DECLINED: 1, RELEASED: 1, EXPIRED: 1 };

export default async function ReservationPage({ params }: { params: Promise<{ code: string }> }) {
  const parsed = cancelSchema.safeParse(await params);
  if (!parsed.success) notFound();
  const user = await requireUser(`/r/${parsed.data.code}`);
  if (!(await allow(`view:${await clientIp()}`, 60, 60_000))) return <p className="error">Too many requests. Wait a minute and try again.</p>;
  // Patient name and phone are deliberately not loaded.
  const r = await getDb().reservation.findUnique({
    where: { referenceCode: parsed.data.code },
    select: {
      status: true, expiresAt: true, declineReason: true, units: true, referenceCode: true, request: { select: { urgency: true, userId: true } },
      stock: { select: { bloodGroup: true, component: true, bloodBank: true } },
    },
  });
  if (!r) notFound();
  after(cleanUp);
  const canCancel = r.request.userId === null || r.request.userId === user?.id;
  const status = effectiveStatus(r);
  const bank = r.stock.bloodBank;
  const tel = firstPhone(bank.phone);
  const active = status === "PENDING" || status === "CONFIRMED";
  return (
    <>
      {active && <AutoRefresh seconds={20} />}
      <h1>Your request</h1>
      <section className={`ticket ${status.toLowerCase()}`}>
        <p>Reference code</p>
        <p className="code">{r.referenceCode}</p>
        <p role="status"><span className={`pill big-pill ${status.toLowerCase()}`}>{STATUS_LABELS[status]}</span></p>
        {status === "DECLINED" && r.declineReason && <p><strong>{r.declineReason}.</strong></p>}
        <p>{DETAIL[status]}</p>
        <ol className="steps">
          {["Sent", active || status === "COMPLETED" ? "Accepted" : STATUS_LABELS[status], "Handed over"].map((label, i) => (
            <li key={label} className={i < STEP[status] ? "done" : ""}>{label}</li>
          ))}
        </ol>
        {status === "PENDING" && <p>An answer is due by <strong>{formatIndia(r.expiresAt)}</strong><br /><Countdown until={r.expiresAt.toISOString()} /></p>}
      </section>
      <SafetyNotice emergency={active && r.request.urgency === "EMERGENCY"} />
      <section className="card">
        <p><b className="group">{r.stock.bloodGroup}</b> {COMPONENT_LABELS[r.stock.component]}, {r.units} unit{r.units === 1 ? "" : "s"}</p>
        <h2>{bank.name}</h2>
        <p>{[bank.address, bank.city, bank.state, bank.pincode].filter(Boolean).join(", ")}</p>
        {bank.locationSource !== "DIRECTORY" && <p className="tag amber">Approximate location: may be much further away. Call for directions</p>}
        <p>Phone: {bank.phone}</p>
        {tel && <a className="button call big" href={`tel:${tel}`}>Call blood bank now</a>}
        <BankLinks bank={{ ...bank, approximate: bank.locationSource !== "DIRECTORY" }}
          share={`Blood request ${r.referenceCode}: ${r.units} unit(s) of ${r.stock.bloodGroup} ${COMPONENT_LABELS[r.stock.component].toLowerCase()} at ${bank.name}, phone ${bank.phone}. Call to confirm.`} sharePage />
      </section>
      {active && (r.request.userId === null
        ? user && <FollowButton code={r.referenceCode} email={user.email} />
        : r.request.userId === user?.id && <p className="info">We email updates to <strong>{user.email}</strong>.</p>)}
      {active && canCancel && <CancelButton code={r.referenceCode} />}
      <p className="muted">Save the code. Anyone with the code can see this page, but {r.request.userId === null ? "anyone with it can also cancel" : "only the person who made the request can cancel"}. It never shows the patient&apos;s name or phone number.</p>
      {!active && <Link className="button" href="/">Search again</Link>}
    </>
  );
}
