"use client";
import "leaflet/dist/leaflet.css";
import type { CircleMarker, Map as LeafletMap } from "leaflet";
import { useEffect, useRef, useState } from "react";
import type { Point } from "@/lib/geo";

/** A map where tapping sets the search location. Works without location permission or HTTPS. */
export default function LocationPicker({ point, onPick }: { point: Point | null; onPick: (point: Point) => void }) {
  const element = useRef<HTMLDivElement>(null);
  const pick = useRef(onPick);
  const pin = useRef<CircleMarker | null>(null);
  const [map, setMap] = useState<{ map: LeafletMap; L: typeof import("leaflet") } | null>(null);
  useEffect(() => { pick.current = onPick; }, [onPick]);

  useEffect(() => {
    let created: LeafletMap | undefined;
    let stopped = false;
    import("leaflet").then(({ default: L }) => {
      if (stopped || !element.current) return;
      created = L.map(element.current, { scrollWheelZoom: false }).setView([22.5, 80], 4);
      L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 19, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
      }).addTo(created);
      created.on("click", (e) => pick.current({ latitude: e.latlng.lat, longitude: e.latlng.lng }));
      setMap({ map: created, L });
    });
    return () => {
      stopped = true;
      created?.remove();
    };
  }, []);

  const latitude = point?.latitude;
  const longitude = point?.longitude;
  useEffect(() => {
    if (!map) return;
    pin.current?.remove();
    pin.current = null;
    if (latitude === undefined || longitude === undefined) return;
    pin.current = map.L.circleMarker([latitude, longitude], { radius: 11, color: "#fff", weight: 3, fillColor: "#1d4ed8", fillOpacity: 1, interactive: false }).addTo(map.map);
    if (!map.map.getBounds().contains([latitude, longitude]) || map.map.getZoom() < 9) map.map.setView([latitude, longitude], 12);
  }, [map, latitude, longitude]);

  return (
    <>
      <p className="muted">Tap the map to set or correct the place.</p>
      <div ref={element} className="map" role="application" aria-label="Map for choosing a location. You can type a city or PIN code instead." />
    </>
  );
}
