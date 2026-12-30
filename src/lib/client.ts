/** Small helpers for code that runs in the browser. */
export async function send<T>(url: string, body: unknown): Promise<T> {
  const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })
    .catch(() => { throw new Error("No connection. Check your internet, or call a blood bank directly."); });
  const data = await res.json().catch(() => ({ error: "Something went wrong. Please try again." }));
  if (res.status === 401) window.location.assign("/login"); // The login has ended.
  if (!res.ok) throw new Error(data.error);
  return data;
}
export const message = (e: unknown) => (e instanceof Error ? e.message : "Something went wrong.");

/** Request codes made on this device. Codes only: no patient details are stored in the browser. */
const KEY = "blood-requests";
export function savedCodes(): string[] {
  try {
    const codes: unknown = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(codes) ? codes.filter((c) => typeof c === "string" && /^[2-9A-Z]{5}-[2-9A-Z]{5}$/.test(c)).slice(0, 10) : [];
  } catch { return []; } // Storage can be blocked. The code still works without it.
}
export function saveCodes(codes: string[]) {
  try { localStorage.setItem(KEY, JSON.stringify([...new Set(codes)].slice(0, 10))); } catch { /* see above */ }
}
