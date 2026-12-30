"use client";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { type FormEvent, useEffect, useRef, useState } from "react";
import { BLOOD_GROUPS, type BloodGroup, COMPONENT_LABELS, COMPONENTS, type ComponentType } from "@/lib/compatibility";
import { inIndia, type Point } from "@/lib/geo";
import { currentPosition } from "@/lib/locate";
import type { LiveStatus } from "@/lib/live-sync";
import type { BankResult, SearchResult, StockOption } from "@/lib/matching";
import { firstPhone, indianMobile } from "@/lib/phone";
import type { Place } from "@/lib/places";
import { BankLinks } from "./BankLinks";
import { SafetyNotice } from "./SafetyNotice";

const LocationPicker = dynamic(() => import("./LocationPicker"), { ssr: false, loading: () => <div className="map" /> });
const ResultsMap = dynamic(() => import("./ResultsMap"), { ssr: false, loading: () => <div className="map" /> });

async function send<T>(url: string, body: unknown): Promise<T> {
  const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })
    .catch(() => { throw new Error("No connection. Check your internet, or call a blood bank directly."); });
  const data = await res.json().catch(() => ({ error: "Something went wrong. Please try again." }));
  if (res.status === 401) window.location.assign("/login"); // The login has ended.
  if (!res.ok) throw new Error(data.error);
  return data;
}
const message = (e: unknown) => (e instanceof Error ? e.message : "Something went wrong.");
const ago = (date: Date | string) => {
  const minutes = Math.max(0, Math.round((Date.now() - new Date(date).getTime()) / 60_000));
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  return hours < 48 ? `${hours} hour${hours === 1 ? "" : "s"} ago` : `${Math.round(hours / 24)} days ago`;
};
const isOld = (date: Date | string) => Date.now() - new Date(date).getTime() > 86_400_000;
const plural = (n: number) => `${n} unit${n === 1 ? "" : "s"}`;

type LiveResult = SearchResult & { source: LiveStatus };
type Search = { result: LiveResult; from: Place; bloodGroup: BloodGroup; component: ComponentType; units: number };

export function BloodFinder({ userEmail, maxUnits, lockHours }: { userEmail: string | null; maxUnits: number; lockHours: { EMERGENCY: number; NORMAL: number } }) {
  const router = useRouter();
  const [urgency, setUrgency] = useState<"EMERGENCY" | "NORMAL">("EMERGENCY");
  const [patientName, setPatientName] = useState("");
  const [contactPhone, setContactPhone] = useState("");
  const [bloodGroup, setBloodGroup] = useState<BloodGroup | "">("");
  const [component, setComponent] = useState<ComponentType>("WHOLE_BLOOD");
  const [units, setUnits] = useState("1");
  const [place, setPlace] = useState<Place | null>(null);
  const [placeText, setPlaceText] = useState("");
  const [choices, setChoices] = useState<Place[]>([]);
  const [locationNote, setLocationNote] = useState("");
  const [locating, setLocating] = useState(false);
  const [showMap, setShowMap] = useState(false);
  const attempt = useRef(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [search, setSearch] = useState<Search | null>(null);
  const [chosen, setChosen] = useState<{ bank: BankResult; option: StockOption } | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => { if (search) heading.current?.focus(); }, [search]);
  useEffect(() => { if (chosen) dialog.current?.showModal(); else dialog.current?.close(); }, [chosen]);

  function choose(next: Place) {
    attempt.current++; // Ignore any location lookup still running.
    setLocating(false);
    setLocationNote("");
    setChoices([]);
    setPlaceText("");
    setPlace(next);
  }

  async function namePoint(point: Point, how: string) {
    const mine = attempt.current;
    const near = await send<{ label: string | null }>("/api/places/near", point).catch(() => null);
    if (near?.label && mine === attempt.current) setPlace({ ...point, label: `${near.label} (${how})` });
  }

  function pickOnMap(point: Point) {
    if (!inIndia(point)) return setLocationNote("Choose a place inside India.");
    choose({ ...point, label: "the point on the map" });
    void namePoint(point, "point on the map");
  }

  async function findMe() {
    const mine = ++attempt.current;
    setPlace(null);
    setLocating(true);
    setLocationNote("");
    try {
      const { point, accuracyKm } = await currentPosition();
      if (mine !== attempt.current) return;
      if (!inIndia(point)) throw new Error("Your device reports a location outside India. Tap the map or type a city instead.");
      choose({ ...point, label: "your location" });
      setShowMap(true);
      if (accuracyKm > 3) setLocationNote(`Your device only knows your location to within about ${Math.round(accuracyKm)} km. If the pin is wrong, tap the right place on the map.`);
      void namePoint(point, "your location");
    } catch (e) {
      if (mine !== attempt.current) return;
      setLocating(false);
      setLocationNote(message(e));
      setShowMap(true);
    }
  }

  async function run(from: Place, beyondKm?: number) {
    if (!bloodGroup) return;
    // Patient name and phone are not sent until a blood bank is chosen.
    const need = { bloodGroup, component, units: Number(units) };
    const result = await send<LiveResult>("/api/search", { ...need, latitude: from.latitude, longitude: from.longitude, beyondKm });
    setSearch({ result, from, ...need });
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError("");
    if (!indianMobile(contactPhone)) return setError("Enter a 10-digit Indian mobile number.");
    setBusy(true);
    try {
      let from = place;
      if (!from) {
        if (!placeText.trim()) throw new Error("Use your location, or type a city or PIN code.");
        const { places } = await send<{ places: Place[] }>("/api/places", { query: placeText });
        if (!places.length) throw new Error("We couldn't find that place. Try a nearby city or a 6-digit PIN code.");
        if (places.length > 1) return setChoices(places);
        from = places[0];
        choose(from);
      }
      await run(from);
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  }

  async function widen() {
    if (!search) return;
    setBusy(true);
    setError("");
    try { await run(search.from, search.result.radiusKm ?? undefined); } catch (e) { setError(message(e)); } finally { setBusy(false); }
  }

  async function reserve() {
    if (!chosen || !search) return;
    setBusy(true);
    setError("");
    try {
      const { code } = await send<{ code: string }>("/api/reserve", {
        patientName, contactPhone, urgency, locationLabel: search.from.label, stockId: chosen.option.stockId,
        bloodGroup: search.bloodGroup, component: search.component, units: search.units,
      });
      router.push(`/r/${code}`);
    } catch (e) {
      setError(message(e));
      setChosen(null);
      setBusy(false);
      run(search.from).catch(() => {});
    }
  }

  const emergency = urgency === "EMERGENCY";

  if (search) {
    const { exact, compatible, radiusKm, firstRadiusKm, widened } = search.result;
    const none = !exact.length && !compatible.length;
    const card = (bank: BankResult, isExact: boolean) => {
      const tel = firstPhone(bank.phone);
      return (
        <li key={bank.bankId} id={`bank-${bank.bankId}`} className="card">
          <div className="card-top">
            <h3>{bank.name}</h3>
            <span className="distance">{bank.approximate ? `About ${Math.max(1, Math.round(bank.distanceKm))}` : bank.distanceKm.toFixed(1)} km</span>
          </div>
          <p>{[bank.address, bank.city, bank.state, bank.pincode].filter(Boolean).join(", ")}</p>
          {bank.approximate && <p className="tag amber">Approximate location: may be much further away. Call for directions</p>}
          {bank.category && <p className="muted">{bank.category}</p>}
          {isOld(bank.reportedAt)
            ? <p className="tag amber">Stock reported {ago(bank.reportedAt)}: may have changed</p>
            : <p className="tag fresh">Stock reported {ago(bank.reportedAt)}</p>}
          <p>Phone: {bank.phone}{bank.helpline && bank.helpline !== bank.phone && ` · Helpline: ${bank.helpline}`}</p>
          {tel && <a className="button call" href={`tel:${tel}`}>Call blood bank</a>}
          <BankLinks bank={bank} share={`${bank.name}, ${bank.city}. Phone ${bank.phone}. Call to confirm blood is available.`} />
          {bank.options.map((option) => (
            <div key={option.stockId} className="option">
              <span><b className="group">{option.bloodGroup}</b> {plural(option.available)} reported</span>
              {bank.accepts
                ? <button type="button" className={isExact ? "primary" : "secondary"} onClick={() => setChosen({ bank, option })}>Reserve {plural(search.units)}</button>
                : <span className="muted">Call to reserve</span>}
            </div>
          ))}
        </li>
      );
    };
    return (
      <>
        <button type="button" className="link" onClick={() => { setSearch(null); setError(""); }}>← Change request</button>
        <h1 ref={heading} tabIndex={-1}>{search.bloodGroup} {COMPONENT_LABELS[search.component].toLowerCase()}, {plural(search.units)}</h1>
        <p className="muted">Near {search.from.label}. Distances are straight-line, not by road.</p>
        <SafetyNotice emergency={emergency} />
        <p className={search.result.source.current ? "info" : "warn"} role="status">
          {search.result.source.current
            ? `Stock from e-RaktKosh, checked ${ago(search.result.source.checkedAt!)}.`
            : search.result.source.checkedAt
              ? `e-RaktKosh is slow or not answering. Showing stock we last checked ${ago(search.result.source.checkedAt)}. Search again in a minute.`
              : "e-RaktKosh is slow or not answering, so nearby stock may be missing. Search again in a minute."}
        </p>
        {error && <p className="error" role="alert">{error}</p>}
        {widened && !none && (
          <p className="info" role="status">
            {radiusKm === null
              ? "We searched all of India, because closer blood banks don't have enough stock."
              : `We widened the search from ${firstRadiusKm} km to ${radiusKm} km.`}
          </p>
        )}
        {none ? (
          <p className="error" role="status">No blood bank has recently reported {plural(search.units)} in stock. Call your hospital or nearest blood bank, or try fewer units.</p>
        ) : (
          <>
            <div className="results">
            <div className="results-map"><ResultsMap from={search.from} exact={exact} compatible={compatible} /></div>
            <div>
            <h2>Exact match: {search.bloodGroup}</h2>
            {exact.length ? <ul className="cards">{exact.map((b) => card(b, true))}</ul>
              : <p>No {search.bloodGroup} stock {radiusKm === null ? "was found" : `within ${radiusKm} km`}.</p>}
            {compatible.length > 0 && (
              <>
                <h2>Compatible groups (not {search.bloodGroup})</h2>
                <p className="info">
                  {search.component === "WHOLE_BLOOD"
                    ? "Many blood banks give only the exact group for whole blood. Use these only if the blood bank approves."
                    : "Usually compatible for red cells. The blood bank must approve them."}
                </p>
                <ul className="cards">{compatible.map((b) => card(b, false))}</ul>
              </>
            )}
            {radiusKm !== null && <button type="button" className="secondary wide" disabled={busy} onClick={widen}>Search a wider area</button>}
            </div>
            </div>
          </>
        )}
        <dialog ref={dialog} onClose={() => setChosen(null)} aria-labelledby="confirm-title">
          {chosen && (
            <>
              <h2 id="confirm-title">Reserve {plural(search.units)} of {chosen.option.bloodGroup}?</h2>
              <p><strong>{chosen.bank.name}</strong>, {chosen.bank.distanceKm.toFixed(1)} km away</p>
              {chosen.option.bloodGroup !== search.bloodGroup && <p className="tag amber">Different from the patient&apos;s group ({search.bloodGroup}). The blood bank must approve it.</p>}
              <p>Units are held for {lockHours[urgency]} hours. The patient&apos;s name and phone number are shared only with this blood bank.</p>
              {userEmail && <p>We&apos;ll email updates to <strong>{userEmail}</strong>.</p>}
              <p><strong>You must still call the blood bank to confirm.</strong></p>
              <button type="button" className="primary wide" disabled={busy} onClick={reserve}>{busy ? "Reserving…" : "Reserve now"}</button>
              <button type="button" className="secondary wide" disabled={busy} onClick={() => setChosen(null)}>Go back</button>
            </>
          )}
        </dialog>
      </>
    );
  }

  return (
    <>
      <section className="hero">
        <h1>Find blood near you</h1>
        <p>See the stock blood banks across India have reported, then call to confirm.</p>
        <a className="button hero-call" href="tel:112">Emergency? Call 112</a>
      </section>
      <p className="notice"><strong>Demo website:</strong> stock comes from the government&apos;s e-RaktKosh portal and can be out of date. In an emergency, contact your hospital first.</p>
      <form onSubmit={submit}>
        <section className="panel" aria-labelledby="need-title">
        <h2 id="need-title">What do you need?</h2>
        <fieldset className="urgency">
          <legend>How urgent is it?</legend>
          {(["EMERGENCY", "NORMAL"] as const).map((u) => (
            <label key={u} className={u.toLowerCase()}>
              <input type="radio" name="urgency" checked={urgency === u} onChange={() => setUrgency(u)} />
              <span><b>{u === "EMERGENCY" ? "Emergency" : "Normal"}</b><small>Reservations last {lockHours[u]} hours</small></span>
            </label>
          ))}
        </fieldset>
        <fieldset className="groups">
          <legend>Patient&apos;s blood group</legend>
          {BLOOD_GROUPS.map((g) => (
            <label key={g}><input type="radio" name="group" required checked={bloodGroup === g} onChange={() => setBloodGroup(g)} /><span>{g}</span></label>
          ))}
        </fieldset>
        <div className="row">
          <label>What is needed
            <select value={component} onChange={(e) => setComponent(e.target.value as ComponentType)}>
              {COMPONENTS.map((c) => <option key={c} value={c}>{COMPONENT_LABELS[c]}</option>)}
            </select>
          </label>
          <label>Units needed
            <input type="number" inputMode="numeric" min={1} max={maxUnits} step={1} required value={units} onChange={(e) => setUnits(e.target.value)} />
          </label>
        </div>
        </section>
        <section className="panel" aria-labelledby="who-title">
        <h2 id="who-title">Who is it for?</h2>
        <label>Patient name
          <input required minLength={2} maxLength={80} autoComplete="off" value={patientName} onChange={(e) => setPatientName(e.target.value)} />
        </label>
        <label>Contact mobile number
          <input type="tel" required maxLength={20} autoComplete="tel" placeholder="10-digit number" value={contactPhone} onChange={(e) => setContactPhone(e.target.value)} />
        </label>
        </section>
        <section className="panel" aria-labelledby="where-title">
          <h2 id="where-title">Where is the blood needed?</h2>
          <button type="button" className="secondary wide" onClick={findMe}>{locating ? "Finding you… (tap to try again)" : "Use my location"}</button>
          {locating && <p className="info" role="status">If your browser asks to use your location, choose <strong>Allow</strong>. You can also type a city below.</p>}
          {place && <p className="info" role="status">Searching near: <strong>{place.label}</strong></p>}
          {locationNote && <p className="warn" role="alert">{locationNote}</p>}
          {showMap ? <LocationPicker point={place} onPick={pickOnMap} />
            : <button type="button" className="link" onClick={() => setShowMap(true)}>Choose on a map</button>}
          <label>Or type a city or PIN code
            <input maxLength={80} value={placeText} onChange={(e) => { attempt.current++; setLocating(false); setLocationNote(""); setPlaceText(e.target.value); setPlace(null); setChoices([]); }} />
          </label>
          {choices.length > 0 && !place && (
            <div role="group" aria-label="Choose a place">
              <p><strong>Which one do you mean?</strong></p>
              {choices.map((c) => <button key={c.label + c.latitude} type="button" className="secondary wide" onClick={() => choose(c)}>{c.label}</button>)}
            </div>
          )}
        </section>
        {error && <p className="error" role="alert">{error}</p>}
        <button type="submit" className={`primary wide big ${emergency ? "urgent" : ""}`} disabled={busy}>
          {busy ? "Searching…" : emergency ? "Find blood now" : "Find blood"}
        </button>
        <p className="muted">Patient details are never shown publicly. They are sent only when you reserve, and only that blood bank can see them.</p>
      </form>
    </>
  );
}
