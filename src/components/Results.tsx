"use client";
import dynamic from "next/dynamic";
import { useEffect, useMemo, useRef, useState } from "react";
import { type BloodGroup, COMPONENT_LABELS, type ComponentType } from "@/lib/compatibility";
import { ago, isOld, plural } from "@/lib/format";
import type { LiveStatus } from "@/lib/live-sync";
import type { BankResult, SearchResult, StockOption } from "@/lib/matching";
import { firstPhone } from "@/lib/phone";
import type { Place } from "@/lib/places";
import { BankLinks } from "./BankLinks";
import { SafetyNotice } from "./SafetyNotice";

const ResultsMap = dynamic(() => import("./ResultsMap"), { ssr: false, loading: () => <div className="map" /> });

export type LiveResult = SearchResult & { source: LiveStatus };
export type Search = { result: LiveResult; from: Place; bloodGroup: BloodGroup; component: ComponentType; units: number };
type Sort = "near" | "units" | "new";

const distance = (b: BankResult) => (b.approximate ? `About ${Math.max(1, Math.round(b.distanceKm))} km` : `${b.distanceKm.toFixed(1)} km`);
/** "Storage unit: may only supply its own hospital" is filtered as "Storage unit". */
const kind = (b: BankResult) => b.category?.split(":")[0].trim() ?? "";
const most = (b: BankResult) => Math.max(...b.options.map((o) => o.available));

export function Results({ search, emergency, holdHours, callAfter, userEmail, busy, error, onBack, onWiden, onRequest }: {
  search: Search; emergency: boolean; holdHours: number; callAfter: number; userEmail: string | null; busy: boolean; error: string;
  onBack: () => void; onWiden: () => void; onRequest: (option: StockOption) => Promise<void>;
}) {
  const [sort, setSort] = useState<Sort>("near");
  const [only, setOnly] = useState("");
  const [fresh, setFresh] = useState(false);
  const [chosen, setChosen] = useState<{ bank: BankResult; option: StockOption } | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const title = useRef<HTMLHeadingElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => { heading.current?.focus(); }, [search]);
  useEffect(() => { if (chosen) { dialog.current?.showModal(); title.current?.focus(); } else dialog.current?.close(); }, [chosen]);

  const { result, component, bloodGroup, units, from } = search;
  const { radiusKm, firstRadiusKm, widened, source } = result;
  const all = [...result.exact, ...result.compatible];
  const kinds = [...new Set(all.map(kind).filter(Boolean))].sort();
  const { exact, compatible } = useMemo(() => {
    const pick = (banks: BankResult[]) => banks
      .filter((b) => (!only || kind(b) === only) && (!fresh || !isOld(b.reportedAt)))
      .sort((a, b) => (sort === "units" ? most(b) - most(a) : sort === "new" ? +new Date(b.reportedAt) - +new Date(a.reportedAt) : 0) || a.distanceKm - b.distanceKm);
    return { exact: pick(result.exact), compatible: pick(result.compatible) };
  }, [result, only, fresh, sort]);
  const shown = exact.length + compatible.length;

  const card = (bank: BankResult, isExact: boolean) => {
    const tel = firstPhone(bank.phone);
    return (
      <li key={bank.bankId} id={`bank-${bank.bankId}`} className={`card bank ${isExact ? "" : "is-compatible"}`}>
        <div className="card-top"><h3>{bank.name}</h3><span className="distance">{distance(bank)}</span></div>
        <p className="muted">{[bank.address, bank.city, bank.state, bank.pincode].filter(Boolean).join(", ")}</p>
        <p className="tags">
          <span className={`tag ${isOld(bank.reportedAt) ? "amber" : "fresh"}`}>Stock reported {ago(bank.reportedAt)}{isOld(bank.reportedAt) && ": may have changed"}</span>
          {bank.category && <span className="tag plain">{bank.category}</span>}
          {bank.approximate && <span className="tag amber">Approximate location: may be much further away. Call for directions</span>}
        </p>
        {bank.options.map((option) => (
          <div key={option.stockId} className="option">
            <span className="stock"><b className="group">{option.bloodGroup}</b><span><b>{option.available}</b> {option.available === 1 ? "unit" : "units"} reported</span></span>
            {bank.accepts
              ? <button type="button" className={isExact ? "primary" : "secondary"} onClick={() => setChosen({ bank, option })}>Request {plural(units)}</button>
              : <span className="muted">Online requests are not open yet</span>}
          </div>
        ))}
        {bank.accepts || !tel
          ? <p className="muted">{bank.accepts && "Send a request first. If nobody answers, call "}{!bank.accepts && "Phone: "}{tel ? <a href={`tel:${tel}`}>{bank.phone}</a> : bank.phone}</p>
          : <a className="button call" href={`tel:${tel}`}>Call {bank.phone}</a>}
        <BankLinks bank={bank} share={`${bank.name}, ${bank.city}. Phone ${bank.phone}. Call to confirm blood is available.`} />
      </li>
    );
  };

  return (
    <>
      <button type="button" className="link" onClick={onBack}>← Change request</button>
      <h1 ref={heading} tabIndex={-1}>{bloodGroup} {COMPONENT_LABELS[component].toLowerCase()}, {plural(units)}</h1>
      <p className="muted">Near {from.label}. Distances are straight-line, not by road.</p>
      <SafetyNotice emergency={emergency} />
      <p className={source.current ? "info" : "warn"} role="status">
        {source.current
          ? `Stock from e-RaktKosh, checked ${ago(source.checkedAt!)}.`
          : source.checkedAt
            ? `e-RaktKosh is slow or not answering. Showing stock we last checked ${ago(source.checkedAt)}. Search again in a minute.`
            : "e-RaktKosh is slow or not answering, so nearby stock may be missing. Search again in a minute."}
      </p>
      {error && <p className="error" role="alert">{error}</p>}
      {widened && all.length > 0 && (
        <p className="info" role="status">
          {radiusKm === null
            ? "We searched all of India, because closer blood banks don't have enough stock."
            : `We widened the search from ${firstRadiusKm} km to ${radiusKm} km.`}
        </p>
      )}
      {!all.length ? (
        <p className="error" role="status">No blood bank has recently reported {plural(units)} in stock. Call your hospital or nearest blood bank, or try fewer units.</p>
      ) : (
        <>
          <section className="filters" aria-label="Filter results">
            <label>Sort by
              <select value={sort} onChange={(e) => setSort(e.target.value as Sort)}>
                <option value="near">Nearest</option><option value="units">Most units</option><option value="new">Latest report</option>
              </select>
            </label>
            <label>Type
              <select value={only} onChange={(e) => setOnly(e.target.value)}>
                <option value="">All types</option>{kinds.map((k) => <option key={k}>{k}</option>)}
              </select>
            </label>
            <label className="check"><input type="checkbox" checked={fresh} onChange={(e) => setFresh(e.target.checked)} /> Reported in the last 24 hours</label>
            <p className="muted" role="status">Showing {shown} of {all.length} blood banks</p>
          </section>
          <div className="results">
            <div className="results-map"><ResultsMap from={from} exact={exact} compatible={compatible} /></div>
            <div>
              <h2>Exact match: {bloodGroup}</h2>
              {exact.length ? <ul className="cards">{exact.map((b) => card(b, true))}</ul>
                : <p>{result.exact.length ? "None match your filters." : `No ${bloodGroup} stock ${radiusKm === null ? "was found" : `within ${radiusKm} km`}.`}</p>}
              {result.compatible.length > 0 && (
                <>
                  <h2>Compatible groups (not {bloodGroup})</h2>
                  <p className="info">
                    {component === "WHOLE_BLOOD"
                      ? "Many blood banks give only the exact group for whole blood. Use these only if the blood bank approves."
                      : "Usually compatible for red cells. The blood bank must approve them."}
                  </p>
                  {compatible.length ? <ul className="cards">{compatible.map((b) => card(b, false))}</ul> : <p>None match your filters.</p>}
                </>
              )}
              {radiusKm !== null && <button type="button" className="secondary wide" disabled={busy} onClick={onWiden}>{busy ? "Searching…" : "Search a wider area"}</button>}
            </div>
          </div>
        </>
      )}
      <dialog ref={dialog} onClose={() => setChosen(null)} aria-labelledby="confirm-title">
        {chosen && (
          <>
            <h2 id="confirm-title" ref={title} tabIndex={-1}>Request {plural(units)} of {chosen.option.bloodGroup}?</h2>
            <p><strong>{chosen.bank.name}</strong>, {distance(chosen.bank).toLowerCase()} away</p>
            {chosen.option.bloodGroup !== bloodGroup && <p className="tag amber">Different from the patient&apos;s group ({bloodGroup}). The blood bank must approve it.</p>}
            <ol className="plain-steps">
              <li>We keep these units from other requests on this website for {holdHours} hours.</li>
              <li>The reviewing authority or the blood bank accepts or declines your request.</li>
              <li>You see the answer on your request page. If nobody answers within {callAfter} minutes, call the blood bank from that page.</li>
            </ol>
            <p className="warn">{emergency && "This is an emergency: contact your hospital now as well. "}The units are not promised until your request is accepted.</p>
            <p className="muted">The patient&apos;s name, phone number and hospital are shared only with the reviewing authority and this blood bank.</p>
            {userEmail && <p>We&apos;ll email updates to <strong>{userEmail}</strong>.</p>}
            <button type="button" className="primary wide" disabled={busy} onClick={() => onRequest(chosen.option).finally(() => setChosen(null))}>{busy ? "Sending…" : "Send request"}</button>
            <button type="button" className="secondary wide" disabled={busy} onClick={() => setChosen(null)}>Go back</button>
          </>
        )}
      </dialog>
    </>
  );
}
