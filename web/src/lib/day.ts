// Local calendar day helpers (YYYY-MM-DD in the user's time zone).

const pad = (n: number) => String(n).padStart(2, "0");

export const toISO = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const todayISO = () => toISO(new Date());
export const fromISO = (iso: string) => { const [y, m, d] = iso.split("-").map(Number); return new Date(y, m - 1, d); };
export const addDays = (iso: string, n: number) => { const d = fromISO(iso); d.setDate(d.getDate() + n); return toISO(d); };

/** "Aujourd'hui", "Hier", "Demain" or "samedi 24 octobre". */
export function dayLabel(iso: string) {
  const t = todayISO();
  if (iso === t) return "Aujourd'hui";
  if (iso === addDays(t, -1)) return "Hier";
  if (iso === addDays(t, 1)) return "Demain";
  return fromISO(iso).toLocaleDateString("fr-CA", { weekday: "long", day: "numeric", month: "long" });
}

export const longDate = (iso: string) => fromISO(iso).toLocaleDateString("fr-CA", { weekday: "long", day: "numeric", month: "long" });
/** The local day of an instant ("…Z"): an evening in Quebec is already tomorrow in UTC. */
export const dayOf = (instant: string) => new Date(instant).toLocaleDateString("en-CA");
export const shortDate = (iso: string) => fromISO(iso).toLocaleDateString("fr-CA", { day: "numeric", month: "short" });
