"use client";

/**
 * The 6 interactive screens of the "Tout ce qu'il faut, dans ta poche" section.
 * Simple demo (local state, nothing saved). Foods and values: food database
 * (aliments_dom.csv); calories burned: engine (exerciseCatalog). Example profile =
 * hero default profile (woman, 34 years, 140 lb, 5'6", active → 2 095 kcal).
 */
import { useMemo, useState, type Dispatch, type SetStateAction } from "react";
import { compute, exerciseCatalog, feetInchesToCm, lbToKg } from "@/lib/engine";
import { nf0, nf1, useTween } from "../hero/shared";
import { BrandPhone } from "./BrandPhone";

const PROFILE = { age: 34, sex: "F" as const, weightKg: lbToKg(140), heightCm: feetInchesToCm(5, 6), activityLevel: "Active" as const };
const TARGETS = compute(PROFILE);

const Tween = ({ v, d = 0 }: { v: number; d?: 0 | 1 }) => { const t = useTween(v, 450); return <>{(d ? nf1 : nf0).format(t)}</>; };

const Seg = <T extends string>({ items, value, onChange }: { items: { id: T; label: string }[]; value: T; onChange: (v: T) => void }) => (
  <div className="grid gap-1 rounded-full bg-white p-1 text-[10px] ring-1 ring-spruce/10" style={{ gridTemplateColumns: `repeat(${items.length},1fr)` }}>
    {items.map((it) => (
      <button key={it.id} type="button" onClick={() => onChange(it.id)} aria-pressed={value === it.id}
        className={`rounded-full py-1.5 font-semibold transition-colors ${value === it.id ? "bg-spruce text-white shadow" : "text-spruce/70 hover:text-spruce"}`}>{it.label}</button>
    ))}
  </div>
);

function Ring({ value, max, size = 62, stroke = 7, color = "#3e8e41", children }:
  { value: number; max: number; size?: number; stroke?: number; color?: string; children?: React.ReactNode }) {
  const r = (size - stroke) / 2, c = 2 * Math.PI * r;
  const k = useTween(Math.min(1, value / max), 500);
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} aria-hidden>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="currentColor" strokeOpacity=".12" strokeWidth={stroke} />
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeWidth={stroke} strokeLinecap="round"
          strokeDasharray={`${k * c} ${c}`} transform={`rotate(-90 ${size / 2} ${size / 2})`} />
      </svg>
      <div className="absolute inset-0 grid place-items-center text-center leading-none">{children}</div>
    </div>
  );
}

/* ---------- 1. Food log ---------- */
type Food = { n: string; s: string; k: number; p: number; c: number; f: number };
const BREAKFAST: Food[] = [
  { n: "Gruau, gros flocons", s: "175 ml", k: 99, p: 4, c: 17, f: 2 },
  { n: "Bleuets crus", s: "125 ml", k: 44, p: 1, c: 11, f: 0 },
  { n: "Yogourt grec, nature, 2 %", s: "175 ml", k: 115, p: 16, c: 5, f: 3.5 },
];
const SNACKS: Food[] = [
  { n: "Banane", s: "1 unité", k: 105, p: 1, c: 27, f: 0 },
  { n: "Amandes séchées", s: "60 ml", k: 208, p: 8, c: 7, f: 18 },
  { n: "Pomme avec pelure", s: "1 unité", k: 72, p: 0, c: 19, f: 0 },
];

export function LogScreen() {
  const [added, setAdded] = useState<Food[]>([]);
  const all = [...BREAKFAST, ...added];
  const tot = all.reduce((a, x) => ({ k: a.k + x.k, p: a.p + x.p, c: a.c + x.c, f: a.f + x.f }), { k: 0, p: 0, c: 0, f: 0 });
  const next = SNACKS[added.length % SNACKS.length];
  return (
    <BrandPhone title="Aujourd'hui" subtitle="Mercredi 21 octobre" tab="today">
      <div className="flex items-center gap-3 rounded-2xl bg-spruce p-3 text-white">
        <Ring value={tot.k} max={TARGETS.targetKcal} color="#9fdc76"><span className="text-[11px] font-bold"><Tween v={(tot.k / TARGETS.targetKcal) * 100} /> %</span></Ring>
        <div className="min-w-0 flex-1">
          <div className="font-display text-lg font-bold leading-none"><Tween v={tot.k} /> <span className="text-[11px] font-medium text-white/60">/ {nf0.format(TARGETS.targetKcal)} kcal</span></div>
          <div className="mt-2 grid grid-cols-3 gap-1.5 text-[9px] text-white/70">
            {[["P", tot.p, TARGETS.proteinRefG, "#9fdc76"], ["G", tot.c, TARGETS.carbG.mid, "#f6c25e"], ["L", tot.f, TARGETS.fatG.mid, "#c9a5d3"]].map(([l, v, m, col]) => (
              <div key={String(l)}>
                <div className="h-1.5 overflow-hidden rounded-full bg-white/15"><div className="h-full rounded-full transition-[width] duration-500" style={{ width: `${Math.min(100, (Number(v) / Number(m)) * 100)}%`, background: String(col) }} /></div>
                <div className="mt-0.5">{l} {nf0.format(Number(v))} g</div>
              </div>
            ))}
          </div>
        </div>
      </div>
      <div className="text-[10px] font-semibold uppercase tracking-wide text-leaf-dark">Déjeuner</div>
      {BREAKFAST.map((x) => <FoodRow key={x.n} x={x} />)}
      <div className="flex items-center justify-between text-[10px] font-semibold uppercase tracking-wide text-leaf-dark">
        <span>Collation</span>
        {added.length > 0 && <button type="button" onClick={() => setAdded([])} className="normal-case text-spruce/70 hover:text-spruce">Effacer</button>}
      </div>
      <div className="flex min-h-0 flex-col gap-1.5 overflow-hidden">
        {added.slice(-2).map((x, i) => <FoodRow key={`${x.n}-${added.length - 2 + i}`} x={x} fresh />)}
      </div>
      <button type="button" onClick={() => setAdded((a) => [...a, next])}
        className="mt-auto flex items-center justify-center gap-1.5 rounded-2xl border-2 border-dashed border-leaf/40 py-2 text-[11px] font-semibold text-leaf-dark transition hover:bg-leaf/5 active:scale-[.98]">
        + Ajouter : {next.n.toLowerCase()} ({next.k} kcal)
      </button>
    </BrandPhone>
  );
}

const FoodRow = ({ x, fresh = false }: { x: Food; fresh?: boolean }) => (
  <div className={`flex items-center justify-between rounded-xl bg-white px-3 py-1.5 shadow-[0_4px_10px_-8px_rgba(18,55,42,.4)] ring-1 ring-spruce/5 ${fresh ? "fx-rise" : ""}`}>
    <div className="min-w-0"><div className="truncate font-medium">{x.n}</div><div className="text-[9px] text-spruce/70">{x.s}</div></div>
    <span className="ml-2 shrink-0 font-semibold tabular-nums">{x.k} kcal</span>
  </div>
);

/* ---------- 2. Meal plan + grocery list ---------- */
const DAYS = ["Lu", "Ma", "Me", "Je", "Ve", "Sa", "Di"];
const MENUS = [
  [["Déjeuner", "Gruau, bleuets et yogourt grec"], ["Dîner", "Poulet rôti, riz brun et brocoli"], ["Collation", "Pomme et beurre d'arachide"], ["Souper", "Saumon, quinoa et salade"]],
  [["Déjeuner", "Oeufs brouillés et pain de blé entier"], ["Dîner", "Salade de quinoa et pois chiches"], ["Collation", "Yogourt grec et amandes"], ["Souper", "Poulet, patate douce et haricots verts"]],
  [["Déjeuner", "Rôtie, beurre d'arachide et banane"], ["Dîner", "Wrap au saumon et légumes"], ["Collation", "Bleuets et fromage cottage"], ["Souper", "Sauté de tofu, légumes et riz brun"]],
];
export const GROCERY = ["Gros flocons d'avoine", "Bleuets", "Yogourt grec 2 %", "Poitrines de poulet", "Riz brun", "Brocoli", "Saumon de l'Atlantique", "Quinoa"];

export function PlanScreen({ demo }: { demo?: { day: number; setDay: Dispatch<SetStateAction<number>>; view: "week" | "grocery"; setView: Dispatch<SetStateAction<"week" | "grocery">>; done: Set<string>; setDone: Dispatch<SetStateAction<Set<string>>> } } = {}) {
  const localDay = useState(2);
  const [day, setDay] = demo ? [demo.day, demo.setDay] as const : localDay;
  const localView = useState<"week" | "grocery">("week");
  const [view, setView] = demo ? [demo.view, demo.setView] as const : localView;
  const localDone = useState<Set<string>>(new Set(["Bleuets", "Riz brun"]));
  const [done, setDone] = demo ? [demo.done, demo.setDone] as const : localDone;
  return (
    <BrandPhone title="Plan de repas" subtitle={demo ? "Semaine type" : "Semaine du 19 octobre"} tab="plan">
      <Seg items={[{ id: "week", label: "Semaine" }, { id: "grocery", label: "Épicerie" }]} value={view} onChange={setView} />
      {view === "week" ? (
        <>
          <div className="grid grid-cols-7 gap-1">
            {DAYS.map((d, i) => (
              <button key={d} type="button" onClick={() => setDay(i)} aria-pressed={day === i}
                className={`rounded-xl py-1.5 text-[10px] font-semibold transition-colors ${day === i ? "bg-leaf text-white shadow" : "bg-white text-spruce/70 ring-1 ring-spruce/10 hover:text-spruce"}`}>{d}</button>
            ))}
          </div>
          <div key={day} className="flex flex-col gap-1.5">
            {MENUS[day % MENUS.length].map(([m, d], i) => (
              <div key={m} className="fx-rise rounded-xl bg-white px-3 py-2 shadow-[0_4px_10px_-8px_rgba(18,55,42,.4)] ring-1 ring-spruce/5" style={{ animationDelay: `${i * 60}ms` }}>
                <div className="text-[9px] font-semibold uppercase tracking-wide text-leaf-dark">{m}</div>
                <div className="font-medium">{d}</div>
              </div>
            ))}
          </div>
        </>
      ) : (
        <div className="flex flex-col gap-1">
          <div className="text-[10px] text-spruce/70">{done.size} sur {GROCERY.length} dans le panier</div>
          {GROCERY.map((g) => {
            const on = done.has(g);
            return (
              <button key={g} type="button" aria-pressed={on}
                onClick={() => setDone((s) => { const n = new Set(s); if (on) n.delete(g); else n.add(g); return n; })}
                className="fx-rise flex items-center gap-2.5 rounded-xl bg-white px-3 py-1.5 text-left ring-1 ring-spruce/5">
                <span className={`grid h-4 w-4 place-items-center rounded-md border-2 transition-colors ${on ? "border-leaf bg-leaf text-white" : "border-spruce/25"}`}>
                  {on && <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="4" aria-hidden><path d="m5 12 5 5L20 7" /></svg>}
                </span>
                <span className={`transition-colors ${on ? "text-spruce/70 line-through" : ""}`}>{g}</span>
              </button>
            );
          })}
        </div>
      )}
    </BrandPhone>
  );
}

/* ---------- 3. Habits ---------- */
export const HABITS = [
  `Boire ${nf1.format(TARGETS.waterL)} L d'eau`,
  "8 000 pas",
  "Protéines à chaque repas",
  "Légumes au souper",
  "Coucher avant 23 h",
];

export function HabitsScreen({ demo }: { demo?: { on: boolean[]; setOn: Dispatch<SetStateAction<boolean[]>> } } = {}) {
  const localOn = useState<boolean[]>([true, true, false, false, false]);
  const [on, setOn] = demo ? [demo.on, demo.setOn] as const : localOn;
  const n = on.filter(Boolean).length;
  const perfect = n === HABITS.length;
  return (
    <BrandPhone title="Mes habitudes" subtitle="Touche pour cocher" tab="today">
      <div className="flex items-center gap-3 rounded-2xl bg-white p-3 ring-1 ring-spruce/5">
        <Ring value={n} max={HABITS.length}><span className="font-display text-base font-bold">{n}/{HABITS.length}</span></Ring>
        <div>
          <div className="font-display text-[15px] font-bold">{perfect ? "Journée parfaite!" : n ? "Continue comme ça" : "À toi de jouer"}</div>
          <div className="text-[10px] text-spruce/70">Série : <b className="text-spruce">{perfect ? 7 : 6} jours</b></div>
        </div>
      </div>
      {HABITS.map((h, i) => (
        <button key={h} type="button" aria-pressed={on[i]} onClick={() => setOn((a) => a.map((x, j) => (j === i ? !x : x)))}
          className={`flex items-center justify-between rounded-xl px-3 py-2.5 text-left font-medium ring-1 transition-colors ${on[i] ? "bg-sprout/60 ring-leaf/20" : "bg-white ring-spruce/5 hover:ring-leaf/30"}`}>
          {h}
          <span className={`grid h-5 w-5 place-items-center rounded-full transition-all ${on[i] ? "scale-100 bg-leaf text-white" : "scale-90 border-2 border-spruce/20"}`}>
            {on[i] && <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="4" aria-hidden><path d="m5 12 5 5L20 7" /></svg>}
          </span>
        </button>
      ))}
      {perfect && <div className="fx-pop mt-auto rounded-2xl bg-leaf py-2 text-center text-[11px] font-semibold text-white">🌿 5 sur 5 aujourd&apos;hui</div>}
    </BrandPhone>
  );
}

/* ---------- 4. Progress ---------- */
const WEIGHT = [158, 157.2, 156.8, 155.6, 155.1, 154.2, 153.9, 152.8, 152.3, 151.4, 151, 150.2];
const KCAL = [2050, 2120, 1980, 2090, 2010, 2140, 2060, 1990, 2080, 2030, 2100, 2070];

export function ProgressScreen() {
  const [tab, setTab] = useState<"weight" | "kcal">("weight");
  const [range, setRange] = useState<4 | 12>(12);
  const data = (tab === "weight" ? WEIGHT : KCAL).slice(-range);
  const lo = Math.min(...data), hi = Math.max(...data);
  const W = 210, H = 110;
  const pts = data.map((v, i) => [6 + (i / (data.length - 1)) * (W - 12), 8 + (1 - (v - lo) / (hi - lo || 1)) * (H - 16)] as const);
  const d = pts.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
  const delta = data[data.length - 1] - data[0];
  return (
    <BrandPhone title="Progrès" subtitle="Exemple de suivi" tab="progress">
      <Seg items={[{ id: "weight", label: "Poids" }, { id: "kcal", label: "Calories" }]} value={tab} onChange={setTab} />
      <div className="rounded-2xl bg-white p-3 ring-1 ring-spruce/5">
        <div className="flex items-baseline justify-between">
          <span className="font-display text-xl font-bold">
            {tab === "weight" ? <>{delta > 0 ? "+" : "−"}<Tween v={Math.abs(delta)} d={1} /> lb</> : <><Tween v={data.reduce((a, b) => a + b, 0) / data.length} /> kcal</>}
          </span>
          <span className="text-[10px] text-spruce/70">{tab === "weight" ? `en ${range} semaines` : "moyenne / jour"}</span>
        </div>
        <svg key={`${tab}-${range}`} viewBox={`0 0 ${W} ${H}`} className="mt-2 w-full" aria-hidden>
          <defs><linearGradient id="pk-fill" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#3e8e41" stopOpacity=".25" /><stop offset="1" stopColor="#3e8e41" stopOpacity="0" /></linearGradient></defs>
          <path d={`${d} L${W - 6},${H} L6,${H} Z`} fill="url(#pk-fill)" className="fx-fade" />
          <path d={d} fill="none" stroke={tab === "weight" ? "#3e8e41" : "#e9a23b"} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" pathLength={1} className="fx-draw" />
          <circle cx={pts[pts.length - 1][0]} cy={pts[pts.length - 1][1]} r="4.5" fill={tab === "weight" ? "#3e8e41" : "#e9a23b"} className="fx-fade" style={{ animationDelay: "1s" }} />
        </svg>
      </div>
      <div className="grid grid-cols-2 gap-1.5">
        {([4, 12] as const).map((r) => (
          <button key={r} type="button" onClick={() => setRange(r)} aria-pressed={range === r}
            className={`rounded-xl py-1.5 text-[10px] font-semibold ring-1 transition-colors ${range === r ? "bg-spruce text-white ring-spruce" : "bg-white text-spruce/70 ring-spruce/10"}`}>{r} semaines</button>
        ))}
      </div>
      <div className="grid grid-cols-2 gap-1.5">
        <div className="rounded-xl bg-white px-3 py-2 ring-1 ring-spruce/5"><div className="text-[9px] text-spruce/70">Poids actuel</div><div className="font-semibold">{nf1.format(WEIGHT[WEIGHT.length - 1])} lb</div></div>
        <div className="rounded-xl bg-white px-3 py-2 ring-1 ring-spruce/5"><div className="text-[9px] text-spruce/70">Cible</div><div className="font-semibold">{nf0.format(TARGETS.targetKcal)} kcal</div></div>
      </div>
    </BrandPhone>
  );
}

/* ---------- 5. Exercise ---------- */
export const ACTS = [
  { code: "run_10_12kmh", label: "Course", color: "#3e8e41" },
  { code: "walk_5kmh", label: "Marche", color: "#6fc06f" },
  { code: "bike_moderate", label: "Vélo", color: "#e9a23b" },
  { code: "weights", label: "Musculation", color: "#7d5a86" },
];

export function ExerciseScreen({ demo }: { demo?: { mins: Record<string, number>; setMins: Dispatch<SetStateAction<Record<string, number>>> } } = {}) {
  const perHour = useMemo(() => Object.fromEntries(exerciseCatalog(140).map((e) => [e.code, e.kcalPerHour])), []);
  const localMins = useState<Record<string, number>>({ run_10_12kmh: 30, weights: 45 });
  const [mins, setMins] = demo ? [demo.mins, demo.setMins] as const : localMins;
  const rows = ACTS.filter((a) => (mins[a.code] ?? 0) > 0).map((a) => ({ ...a, min: mins[a.code], kcal: (perHour[a.code] * mins[a.code]) / 60 }));
  const total = rows.reduce((s, r) => s + r.kcal, 0);
  const totalMin = rows.reduce((s, r) => s + r.min, 0);
  return (
    <BrandPhone title="Exercice" subtitle="Calculé pour 140 lb" tab="today">
      <div className="flex items-center gap-3 rounded-2xl bg-spruce p-3 text-white">
        <Ring value={totalMin} max={90} color="#9fdc76"><span className="text-[10px] font-bold">{totalMin}<br />min</span></Ring>
        <div>
          <div className="font-display text-xl font-bold leading-none"><Tween v={total} /> kcal</div>
          <div className="mt-1 text-[10px] text-white/65">dépensées aujourd&apos;hui</div>
        </div>
      </div>
      <div className="text-[10px] text-spruce/70">Touche une activité pour ajouter 15 min</div>
      <div className="grid grid-cols-2 gap-1.5">
        {ACTS.map((a) => (
          <button key={a.code} type="button" disabled={(mins[a.code] ?? 0) >= (demo && a.code === "run_10_12kmh" ? 90 : 120)} onClick={() => setMins((m) => ({ ...m, [a.code]: Math.min(demo && a.code === "run_10_12kmh" ? 90 : 120, (m[a.code] ?? 0) + 15) }))}
            className="rounded-xl bg-white px-2.5 py-2 text-left ring-1 ring-spruce/10 transition hover:ring-leaf/40 active:scale-[.97]">
            <div className="flex items-center gap-1.5 font-semibold"><span className="h-2 w-2 rounded-full" style={{ background: a.color }} />{a.label}</div>
            <div className="text-[9px] text-spruce/70">≈ {nf0.format(Math.round(perHour[a.code] / 10) * 10)} kcal/h</div>
          </button>
        ))}
      </div>
      <div className="flex min-h-0 flex-col gap-1.5">
        {rows.map((r) => (
          <div key={r.code} className="flex items-center justify-between rounded-xl bg-white px-3 py-1.5 ring-1 ring-spruce/5">
            <span className="flex items-center gap-2"><span className="h-2 w-2 rounded-full" style={{ background: r.color }} /><b className="font-semibold">{r.label}</b> <span className="text-[10px] text-spruce/70">{r.min} min</span></span>
            <span className="font-semibold tabular-nums text-leaf"><Tween v={r.kcal} /> kcal</span>
          </div>
        ))}
      </div>
      {rows.length > 0 && <button type="button" onClick={() => setMins({})} className="-mb-2 mt-auto py-3.5 text-center text-[11px] font-semibold text-spruce/70 hover:text-spruce">Réinitialiser</button>}
    </BrandPhone>
  );
}

/* ---------- 6. Integrations (planned) ---------- */
const APPS = [
  { n: "Garmin", d: "Pas, entraînements, sommeil", c: "#12372a" },
  { n: "Fitbit", d: "Pas, fréquence cardiaque, sommeil", c: "#00b0b9" },
  { n: "Strava", d: "Course et vélo", c: "#fc4c02" },
  { n: "Oura", d: "Sommeil et récupération", c: "#5a3b65" },
];

export function IntegrationsScreen() {
  const [asked, setAsked] = useState<string | null>(null);
  return (
    <BrandPhone title="Intégrations" subtitle="Connexions prévues" tab="profile">
      {APPS.map((a) => (
        <button key={a.n} type="button" onClick={() => setAsked(a.n)}
          className={`flex items-center gap-2.5 rounded-xl bg-white px-3 py-2.5 text-left ring-1 transition ${asked === a.n ? "ring-leaf/50" : "ring-spruce/5 hover:ring-leaf/30"}`}>
          <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-[11px] font-extrabold text-white" style={{ background: a.c }}>{a.n[0]}</span>
          <span className="min-w-0 flex-1"><span className="block font-semibold">{a.n}</span><span className="block truncate text-[9px] text-spruce/70">{a.d}</span></span>
          <span className="rounded-full bg-[#fcefd6] px-2 py-0.5 text-[9px] font-semibold text-[#7a4c0c]">Bientôt</span>
        </button>
      ))}
      {asked && (
        <div key={asked} className="fx-rise rounded-2xl bg-spruce p-3 text-[11px] text-white">
          <b>{asked}</b> arrive bientôt. Tes pas, ton sommeil et tes entraînements se synchroniseront automatiquement.
        </div>
      )}
      <div className="mt-auto text-center text-[9px] text-spruce/70">Apple Santé n&apos;est pas accessible à partir d&apos;une application web.</div>
    </BrandPhone>
  );
}
