"use client";
import { useRouter } from "next/navigation";
import { type FormEvent, useState } from "react";

export function FindReservation() {
  const router = useRouter();
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  function submit(event: FormEvent) {
    event.preventDefault();
    const plain = code.toUpperCase().replace(/[\s-]/g, "");
    if (!/^[2-9A-Z]{10}$/.test(plain)) return setError("The code has 10 letters and numbers, like ABCDE-23456.");
    router.push(`/r/${plain.slice(0, 5)}-${plain.slice(5)}`);
  }
  return (
    <form onSubmit={submit}>
      <label>Reference code
        <input required maxLength={16} autoComplete="off" autoCapitalize="characters" spellCheck={false} placeholder="ABCDE-23456" value={code} onChange={(e) => { setCode(e.target.value); setError(""); }} />
      </label>
      {error && <p className="error" role="alert">{error}</p>}
      <button className="primary wide">Show reservation</button>
    </form>
  );
}
