"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";

export function CancelButton({ code }: { code: string }) {
  const router = useRouter();
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function cancel() {
    setBusy(true);
    setError("");
    const res = await fetch("/api/cancel", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ code }) }).catch(() => null);
    if (!res?.ok) setError((await res?.json().catch(() => null))?.error ?? "Could not cancel. Please try again.");
    setBusy(false);
    router.refresh();
  }
  return (
    <div>
      {error && <p className="error" role="alert">{error}</p>}
      {asking ? (
        <div className="row">
          <button type="button" className="primary" disabled={busy} onClick={cancel}>Yes, cancel it</button>
          <button type="button" className="secondary" disabled={busy} onClick={() => setAsking(false)}>Keep it</button>
        </div>
      ) : <button type="button" className="secondary wide" onClick={() => setAsking(true)}>Cancel reservation</button>}
    </div>
  );
}
