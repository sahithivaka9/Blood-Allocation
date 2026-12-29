"use client";
import { useState } from "react";
import type { Point } from "@/lib/geo";

type Bank = Point & { name: string; address: string; city: string; state: string; approximate: boolean };

export function BankLinks({ bank, share, sharePage = false }: { bank: Bank; share: string; sharePage?: boolean }) {
  const [note, setNote] = useState("");
  // An estimated pin could mislead, so search by name and address instead.
  const target = bank.approximate ? [bank.name, bank.address, bank.city, bank.state].filter(Boolean).join(", ") : `${bank.latitude},${bank.longitude}`;
  async function send() {
    setNote("");
    const text = sharePage ? `${share} ${location.href}` : share;
    if (navigator.share) {
      await navigator.share({ text }).catch((e: Error) => { if (e.name !== "AbortError") setNote("Could not share."); });
    } else {
      window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, "_blank", "noopener");
    }
  }
  return (
    <div className="row">
      <a className="button outline" target="_blank" rel="noopener noreferrer" href={`https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(target)}`}>Directions</a>
      <button type="button" className="secondary" onClick={send}>Share</button>
      {note && <p role="alert">{note}</p>}
    </div>
  );
}
