"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import type { ReservationStatus } from "@/generated/prisma/enums";
import { message, saveCodes, savedCodes, send } from "@/lib/client";
import { COMPONENT_LABELS, type ComponentType } from "@/lib/compatibility";
import { plural } from "@/lib/format";
import { STATUS_LABELS } from "@/lib/status";

type Item = { code: string; status: ReservationStatus; units: number; bloodGroup: string; component: ComponentType; bank: string };

/** Requests made on this phone or computer, so nobody has to remember a code. */
export function MyRequests() {
  const [items, setItems] = useState<Item[] | null>(null);
  const [error, setError] = useState("");
  const load = useCallback(async () => {
    const codes = savedCodes();
    if (!codes.length) return setItems([]);
    try {
      setItems((await send<{ requests: Item[] }>("/api/status", { codes })).requests);
      setError("");
    } catch (e) { setError(message(e)); }
  }, []);
  useEffect(() => {
    const first = setTimeout(load, 0);
    const timer = setInterval(() => { if (!document.hidden) void load(); }, 30_000);
    return () => { clearTimeout(first); clearInterval(timer); };
  }, [load]);

  if (error) return <p className="error" role="alert">{error}</p>;
  if (!items) return <p className="muted">Loading your requests…</p>;
  if (!items.length) return <div className="panel empty"><p>No requests from this device yet.</p><Link className="button" href="/">Find blood</Link></div>;
  return (
    <>
      <ul className="cards">
        {items.map((r) => (
          <li key={r.code}>
            <Link className="card card-link" href={`/r/${r.code}`}>
              <span className="card-top"><strong>{r.bank}</strong><span className={`pill ${r.status.toLowerCase()}`}>{STATUS_LABELS[r.status]}</span></span>
              <span><b className="group">{r.bloodGroup}</b> {COMPONENT_LABELS[r.component]}, {plural(r.units)}</span>
              <span className="muted">Code {r.code}</span>
            </Link>
          </li>
        ))}
      </ul>
      <button type="button" className="link" onClick={() => { saveCodes([]); setItems([]); }}>Remove this list from this device</button>
      <p className="muted">Removing the list does not cancel your requests.</p>
    </>
  );
}
