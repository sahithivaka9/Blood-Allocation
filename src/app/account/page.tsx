import type { Metadata } from "next";
import Link from "next/link";
import { requireAccount } from "@/lib/auth";
import { COMPONENT_LABELS } from "@/lib/compatibility";
import { getDb } from "@/lib/db";
import { formatIndia } from "@/lib/format";
import { effectiveStatus } from "@/lib/reservations";
import { deleteAccount, logOut } from "./actions";

export const metadata: Metadata = { title: "My requests", robots: { index: false } };

const LABELS = { PENDING: "Waiting", CONFIRMED: "Confirmed", COMPLETED: "Completed", CANCELLED: "Cancelled", RELEASED: "Released", EXPIRED: "Expired" };

export default async function AccountPage() {
  const user = await requireAccount();
  const reservations = await getDb().reservation.findMany({
    where: { request: { userId: user.id } }, orderBy: { createdAt: "desc" }, take: 50,
    include: { stock: { include: { bloodBank: { select: { name: true, city: true } } } } },
  });
  return (
    <>
      <div className="card-top"><h1>My requests</h1><form action={logOut}><button className="link">Log out</button></form></div>
      <p className="muted">Logged in as {user.email}. Updates are sent to this address.</p>
      {!reservations.length && <div className="panel"><p>You have no requests yet.</p><Link className="button" href="/">Find blood</Link></div>}
      <ul className="cards">
        {reservations.map((r) => {
          const status = effectiveStatus(r);
          return (
            <li key={r.id}>
              <Link className="card card-link" href={`/r/${r.referenceCode}`}>
                <span className="card-top"><strong>{r.stock.bloodBank.name}</strong><span className={`pill ${status.toLowerCase()}`}>{LABELS[status]}</span></span>
                <span><b className="group">{r.stock.bloodGroup}</b> {COMPONENT_LABELS[r.stock.component]}, {r.units} unit{r.units === 1 ? "" : "s"}</span>
                <span className="muted">{r.referenceCode} · {formatIndia(r.createdAt)}</span>
              </Link>
            </li>
          );
        })}
      </ul>
      <details>
        <summary>Delete my account</summary>
        <p>This removes your email address and stops updates. Reservations stay active: use their codes to cancel them.</p>
        <form action={deleteAccount}><button className="secondary">Delete my account permanently</button></form>
      </details>
    </>
  );
}
