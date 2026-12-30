"use client";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { type FormEvent, useRef, useState } from "react";
import { message, saveCodes, savedCodes, send } from "@/lib/client";
import { BLOOD_GROUPS, type BloodGroup, COMPONENT_LABELS, COMPONENTS, type ComponentType, donorGroups } from "@/lib/compatibility";
import { inIndia, type Point } from "@/lib/geo";
import { currentPosition } from "@/lib/locate";
import type { StockOption } from "@/lib/matching";
import { indianMobile } from "@/lib/phone";
import type { Place } from "@/lib/places";
import { type LiveResult, Results, type Search } from "./Results";

const LocationPicker = dynamic(() => import("./LocationPicker"), { ssr: false, loading: () => <div className="map" /> });

export function BloodFinder({ userEmail, maxUnits, lockHours, callAfterMinutes, stats }: { stats: { banks: number; today: number }; userEmail: string | null; maxUnits: number; lockHours: { EMERGENCY: number; NORMAL: number }; callAfterMinutes: { EMERGENCY: number; NORMAL: number } }) {
  const router = useRouter();
  const [urgency, setUrgency] = useState<"EMERGENCY" | "NORMAL">("EMERGENCY");
  const [patientName, setPatientName] = useState("");
  const [contactPhone, setContactPhone] = useState("");
  const [hospital, setHospital] = useState("");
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
    // Patient details are not sent until a blood bank is chosen.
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

  async function request(option: StockOption) {
    if (!search) return;
    setBusy(true);
    setError("");
    try {
      const { code } = await send<{ code: string }>("/api/reserve", {
        patientName, contactPhone, hospital, urgency, locationLabel: search.from.label, stockId: option.stockId,
        bloodGroup: search.bloodGroup, component: search.component, units: search.units,
      });
      saveCodes([code, ...savedCodes()]);
      router.push(`/r/${code}`);
    } catch (e) {
      setError(message(e));
      setBusy(false);
      run(search.from).catch(() => {});
    }
  }

  const emergency = urgency === "EMERGENCY";
  if (search) {
    return <Results search={search} emergency={emergency} holdHours={lockHours[urgency]} callAfter={callAfterMinutes[urgency]} userEmail={userEmail} busy={busy} error={error}
      onBack={() => { setSearch(null); setError(""); }} onWiden={widen} onRequest={request} />;
  }

  return (
    <>
      <section className="hero">
        <div>
          <h1>Find blood near you</h1>
          <p>See the stock blood banks across India have reported, and send a request for the units you need.</p>
          <a className="button hero-call" href="tel:112">Emergency? Call 112</a>
        </div>
        {stats.banks > 0 && (
          <dl className="stats">
            <div><dt>blood banks listed</dt><dd>{stats.banks.toLocaleString("en-IN")}</dd></div>
            <div><dt>reported stock in the last 24 hours</dt><dd>{stats.today.toLocaleString("en-IN")}</dd></div>
          </dl>
        )}
      </section>
      <ol className="how" aria-label="How it works">
        <li><b>Search</b><span>Choose the blood group and place.</span></li>
        <li><b>Request</b><span>Ask a blood bank for the units.</span></li>
        <li><b>Get an answer</b><span>The authority accepts or declines. No answer? Then call.</span></li>
      </ol>
      <p className="notice"><strong>Demo website:</strong> stock comes from the government&apos;s e-RaktKosh portal and can be out of date. In an emergency, contact your hospital first.</p>
      <form onSubmit={submit}>
        <section className="panel" aria-labelledby="need-title">
        <h2 id="need-title">What do you need?</h2>
        <fieldset className="urgency">
          <legend>How urgent is it?</legend>
          {(["EMERGENCY", "NORMAL"] as const).map((u) => (
            <label key={u} className={u.toLowerCase()}>
              <input type="radio" name="urgency" checked={urgency === u} onChange={() => setUrgency(u)} />
              <span><b>{u === "EMERGENCY" ? "Emergency" : "Normal"}</b><small>Answer due in {lockHours[u]} hours</small></span>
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
        <label>Hospital <span className="muted">(optional, helps the authority check)</span>
          <input maxLength={120} autoComplete="off" value={hospital} onChange={(e) => setHospital(e.target.value)} />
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
        <p className="muted">Patient details are never shown publicly. They are sent only when you make a request, and only the reviewing authority and that blood bank can see them.</p>
      </form>
      <details className="panel">
        <summary>Which blood groups can be used?</summary>
        <p className="muted">For red cells only. Platelets and plasma follow different rules, so we show the exact group for them. The blood bank always decides, after testing and cross-matching.</p>
        <table>
          <thead><tr><th scope="col">Patient</th><th scope="col">Can usually receive red cells from</th></tr></thead>
          <tbody>{BLOOD_GROUPS.map((g) => <tr key={g}><th scope="row">{g}</th><td>{donorGroups(g, "RED_CELLS").join(", ")}</td></tr>)}</tbody>
        </table>
      </details>
    </>
  );
}
