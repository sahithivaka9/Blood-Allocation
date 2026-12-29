import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { BankLinks } from "@/components/BankLinks";
import { CancelButton } from "@/components/CancelButton";
import { Countdown } from "@/components/Countdown";
import { SafetyNotice } from "@/components/SafetyNotice";
import { COMPONENT_LABELS } from "@/lib/compatibility";
import { getDb } from "@/lib/db";
import { formatIndia } from "@/lib/format";
import { firstPhone } from "@/lib/phone";
import { allow, clientIp } from "@/lib/rate-limit";
import { effectiveStatus } from "@/lib/reservations";
import { cancelSchema } from "@/lib/validation";

export const metadata: Metadata = { title: "Your reservation", robots: { index: false, follow: false } };

const STATUS = {
  PENDING: "Units held. Waiting for the blood bank to confirm.",
  CONFIRMED: "Confirmed by the blood bank.",
  COMPLETED: "Completed.",
  CANCELLED: "Cancelled. The units are back in stock.",
  RELEASED: "Released by the blood bank. Please call them or search again.",
  EXPIRED: "Expired. The units are back in stock.",
};

export default async function ReservationPage({ params }: { params: Promise<{ code: string }> }) {
  const parsed = cancelSchema.safeParse(await params);
  if (!parsed.success) notFound();
  if (!(await allow(`view:${await clientIp()}`, 60, 60_000))) return <p className="error">Too many requests. Wait a minute and try again.</p>;
  // Patient name and phone are deliberately not loaded.
  const r = await getDb().reservation.findUnique({
    where: { referenceCode: parsed.data.code },
    select: {
      status: true, expiresAt: true, units: true, referenceCode: true, request: { select: { urgency: true } },
      stock: { select: { bloodGroup: true, component: true, bloodBank: true } },
    },
  });
  if (!r) notFound();
  const status = effectiveStatus(r);
  const bank = r.stock.bloodBank;
  const tel = firstPhone(bank.phone);
  const active = status === "PENDING" || status === "CONFIRMED";
  return (
    <>
      <h1>Your reservation</h1>
      <section className="ticket">
        <p>Reference code</p>
        <p className="code">{r.referenceCode}</p>
        <p role="status"><strong>{STATUS[status]}</strong></p>
        {status === "PENDING" && <p>Held until <strong>{formatIndia(r.expiresAt)}</strong><br /><Countdown until={r.expiresAt.toISOString()} /></p>}
      </section>
      <SafetyNotice emergency={active && r.request.urgency === "EMERGENCY"} />
      <section className="card">
        <p><b className="group">{r.stock.bloodGroup}</b> {COMPONENT_LABELS[r.stock.component]}, {r.units} unit{r.units === 1 ? "" : "s"}</p>
        <h2>{bank.name}</h2>
        <p>{[bank.address, bank.city, bank.state, bank.pincode].filter(Boolean).join(", ")}</p>
        {bank.locationSource !== "DIRECTORY" && <p className="tag amber">Approximate location: call for directions</p>}
        <p>Phone: {bank.phone}</p>
        {tel && <a className="button call big" href={`tel:${tel}`}>Call blood bank now</a>}
        <BankLinks bank={{ ...bank, approximate: bank.locationSource !== "DIRECTORY" }}
          share={`Blood reservation ${r.referenceCode}: ${r.units} unit(s) of ${r.stock.bloodGroup} ${COMPONENT_LABELS[r.stock.component].toLowerCase()} at ${bank.name}, phone ${bank.phone}. Call to confirm.`} sharePage />
      </section>
      {active && <CancelButton code={r.referenceCode} />}
      <p className="muted">Save this page or write down the code. Anyone with the code can cancel this reservation.</p>
    </>
  );
}
