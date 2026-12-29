"use client";
import "leaflet/dist/leaflet.css";
import type { Map as LeafletMap } from "leaflet";
import { useEffect, useRef } from "react";
import type { Point } from "@/lib/geo";
import type { BankResult } from "@/lib/matching";

export default function ResultsMap({ from, exact, compatible }: { from: Point; exact: BankResult[]; compatible: BankResult[] }) {
  const element = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let map: LeafletMap | undefined;
    let stopped = false;
    import("leaflet").then(({ default: L }) => {
      if (stopped || !element.current) return;
      map = L.map(element.current, { scrollWheelZoom: false });
      L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 19, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
      }).addTo(map);
      const here: [number, number] = [from.latitude, from.longitude];
      const points = [here];
      const add = (bank: BankResult, colour: string, kind: string) => {
        const at: [number, number] = [bank.latitude, bank.longitude];
        points.push(at);
        // Built as text, never HTML: names come from an outside file.
        const popup = document.createElement("div");
        const title = document.createElement("strong");
        title.textContent = bank.name;
        const detail = document.createElement("div");
        detail.textContent = `${kind}, ${bank.distanceKm.toFixed(1)} km${bank.approximate ? " (approximate location)" : ""}`;
        const link = document.createElement("a");
        link.href = `#bank-${bank.bankId}`;
        link.textContent = "See details";
        popup.append(title, detail, link);
        L.circleMarker(at, { radius: 10, color: "#fff", weight: 2, fillColor: colour, fillOpacity: 0.95 }).bindPopup(popup).addTo(map!);
      };
      compatible.forEach((b) => add(b, "#b45309", "Compatible group"));
      exact.forEach((b) => add(b, "#b91c1c", "Exact match"));
      L.circleMarker(here, { radius: 8, color: "#fff", weight: 3, fillColor: "#1d4ed8", fillOpacity: 1 }).bindPopup("Your search location").addTo(map);
      map.fitBounds(L.latLngBounds(points).pad(0.15), { maxZoom: 14 });
    });
    return () => {
      stopped = true;
      map?.remove();
    };
  }, [from, exact, compatible]);
  return (
    <section aria-label="Map of blood banks">
      <div ref={element} className="map" />
      <p className="legend"><i className="dot blue" /> You <i className="dot red" /> Exact match <i className="dot amber" /> Compatible group</p>
    </section>
  );
}
