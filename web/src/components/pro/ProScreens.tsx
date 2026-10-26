"use client";

/**
 * Conceptual previews of the pro portal (phase 2, not built yet), recreated in React.
 * Every name and value is FICTITIOUS and the screens are labeled "Aperçu conceptuel".
 * The calories/macros of the example client are computed by the real engine (lib/engine.ts).
 */
import { useState } from "react";
import { compute } from "@/lib/engine";
import { BrandMark } from "../BrandLogo";
import { MacroOrbit } from "../hero/MacroOrbit";
import { nf0 } from "../hero/shared";

/** Fictitious client: 28 years, 168 cm, 62 kg, moderately active, weight loss. */
const DEMO = { name: "Sophie M.", age: 28, cm: 168, kg: 62 };
export const DEMO_TARGETS = compute({ age: DEMO.age, sex: "F", weightKg: DEMO.kg, heightCm: DEMO.cm, activityLevel: "Active", goal: "Lose" });
const WEIGHTS = [62, 61.6, 61.1, 60.9, 60.3, 59.8]; // fictitious, illustration

const NAV = ["Tableau de bord", "Clients", "Évaluations", "Plans de repas", "Suivi", "Ressources"];

/** Laptop: screen + base, with the "Aperçu conceptuel" label. */
export function Laptop({ children, active = 1, className = "" }: { children: React.ReactNode; active?: number; className?: string }) {
  return (
    <figure className={`relative ${className}`} aria-label="Aperçu conceptuel du portail pro, données fictives">
      <div className="rounded-t-[18px] border border-[#1b3c30] bg-[#0f2a20] p-[7px] shadow-[0_40px_80px_-40px_rgba(6,24,17,.65)]">
        <div className="flex overflow-hidden rounded-[11px] bg-[#f7faf5] text-[11px] leading-snug text-spruce">
          <aside className="hidden w-[132px] shrink-0 flex-col gap-1 bg-spruce p-3 text-white/75 sm:flex">
            <div className="mb-3 flex items-center gap-2 text-white"><BrandMark size={20} /><span className="font-display text-[12px] font-bold">Portail pro</span></div>
            {NAV.map((n, i) => (
              <span key={n} className={`rounded-lg px-2 py-1.5 ${i === active ? "bg-white/12 font-semibold text-white" : ""}`}>{n}</span>
            ))}
          </aside>
          <div className="min-w-0 flex-1 p-3 sm:p-4">{children}</div>
        </div>
      </div>
      <div className="mx-auto h-3 w-[104%] -translate-x-[2%] rounded-b-[14px] bg-[linear-gradient(180deg,#d9ddd8,#b9bfb8)] shadow-[0_14px_20px_-12px_rgba(18,55,42,.5)]" />
      <figcaption className="mt-3 text-center text-xs text-spruce/70">Aperçu conceptuel · données fictives</figcaption>
    </figure>
  );
}

const Card = ({ children, className = "" }: { children: React.ReactNode; className?: string }) => (
  <div className={`rounded-xl bg-white p-3 shadow-[0_4px_12px_-8px_rgba(18,55,42,.35)] ring-1 ring-spruce/5 ${className}`}>{children}</div>
);

/* ---------------- Hero: client list + overview ---------------- */
const CLIENTS = [
  { n: "Sophie M.", s: "Perte de poids · suivi actif", t: "Aujourd'hui" },
  { n: "Alexandre D.", s: "Prise de masse", t: "Hier" },
  { n: "Camille L.", s: "Maintien", t: "Il y a 2 jours" },
  { n: "Marc-André R.", s: "Évaluation à compléter", t: "Il y a 3 jours" },
];

export function HeroDashboard() {
  return (
    <div className="grid gap-3 md:grid-cols-[1fr_1.15fr]">
      <div>
        <div className="flex items-center justify-between">
          <span className="font-display text-[14px] font-bold">Clients</span>
          <span className="rounded-full bg-leaf-dark px-2 py-1 text-[10px] font-semibold text-white">+ Nouveau client</span>
        </div>
        <div className="mt-2 rounded-lg bg-white px-2.5 py-1.5 text-spruce/70 ring-1 ring-spruce/10">Rechercher un client…</div>
        <div className="mt-2 flex flex-col gap-1.5">
          {CLIENTS.map((c, i) => (
            <div key={c.n} className={`flex items-center gap-2 rounded-lg px-2 py-1.5 ${i === 0 ? "bg-sprout/60" : "bg-white ring-1 ring-spruce/5"}`}>
              <Avatar n={c.n} />
              <div className="min-w-0 flex-1"><div className="truncate font-semibold">{c.n}</div><div className="truncate text-[10px] text-spruce/70">{c.s}</div></div>
              <span className="hidden text-[9px] text-spruce/70 lg:block">{c.t}</span>
            </div>
          ))}
        </div>
      </div>
      <Card>
        <div className="flex items-center gap-2"><Avatar n={DEMO.name} big /><div><div className="font-semibold">{DEMO.name}</div><div className="text-[10px] text-spruce/70">{DEMO.age} ans · {DEMO.cm} cm · {DEMO.kg} kg</div></div></div>
        <Tabs items={["Aperçu", "Évaluation", "Plan", "Suivi", "Notes"]} active={0} />
        <WeightChart h={86} />
        <div className="mt-2 grid grid-cols-4 gap-1.5 text-center">
          {[[nf0.format(DEMO_TARGETS.targetKcal), "kcal", "#12372a"], [`${nf0.format(DEMO_TARGETS.proteinRefG)} g`, "Protéines", "#2f7232"], [`${nf0.format(DEMO_TARGETS.carbG.mid)} g`, "Glucides", "#9a5508"], [`${nf0.format(DEMO_TARGETS.fatG.mid)} g`, "Lipides", "#7d5a86"]].map(([v, l, c]) => (
            <div key={l} className="rounded-lg bg-paper px-1 py-1.5"><div className="font-bold tabular-nums" style={{ color: c }}>{v}</div><div className="text-[9px] text-spruce/70">{l}</div></div>
          ))}
        </div>
      </Card>
    </div>
  );
}

/* ---------------- Client file (interactive tabs) ---------------- */
const FILE_TABS = ["Aperçu", "Évaluation", "Plan de repas", "Suivi", "Notes"] as const;

export function ClientFile({ initial = 0 }: { initial?: number }) {
  const [tab, setTab] = useState(initial);
  return (
    <div>
      <div className="flex items-center gap-2 text-[10px] text-spruce/70">Clients <span>›</span> <span className="font-semibold text-spruce">{DEMO.name}</span></div>
      <div className="mt-2 flex gap-1 overflow-x-auto border-b border-spruce/10" role="tablist" aria-label="Sections du dossier (démonstration)">
        {FILE_TABS.map((t, i) => (
          <button key={t} type="button" role="tab" aria-selected={tab === i} onClick={() => setTab(i)}
            className={`-mb-px whitespace-nowrap border-b-2 px-2.5 py-2 font-semibold transition-colors ${tab === i ? "border-leaf text-spruce" : "border-transparent text-spruce/70 hover:text-spruce"}`}>{t}</button>
        ))}
      </div>
      <div key={tab} className="fx-rise mt-3 min-h-[230px]">
        {tab === 0 && (
          <div className="grid gap-3 md:grid-cols-[0.9fr_1.1fr_1.1fr]">
            <Card>
              <div className="mb-2 font-semibold">Informations générales</div>
              {[["Âge", `${DEMO.age} ans`], ["Taille", `${DEMO.cm} cm`], ["Poids", `${DEMO.kg} kg`], ["Activité", "Active"], ["Objectif", "Perte de poids"]].map(([k, v]) => (
                <div key={k} className="flex justify-between border-b border-spruce/5 py-1 last:border-0"><span className="text-spruce/70">{k}</span><b>{v}</b></div>
              ))}
            </Card>
            <Card className="flex flex-col items-center">
              <div className="mb-1 self-start font-semibold">Résumé nutritionnel</div>
              <MacroOrbit kcal={DEMO_TARGETS.targetKcal} proteinG={DEMO_TARGETS.proteinRefG} carbG={DEMO_TARGETS.carbG.mid} fatG={DEMO_TARGETS.fatG.mid} size={118} caption="kcal par jour" />
              <div className="mt-1 text-[9px] text-spruce/70">Calculé par le moteur de l&apos;app</div>
            </Card>
            <Card><div className="font-semibold">Progression</div><WeightChart h={120} /></Card>
          </div>
        )}
        {tab === 1 && (
          <div className="grid gap-2 sm:grid-cols-3">
            {["Antécédents", "Habitudes alimentaires", "Sommeil et stress", "Activité physique", "Objectifs", "Préférences et allergies"].map((x, i) => (
              <Card key={x} className="flex items-center justify-between"><span className="font-medium">{x}</span><span className={`rounded-full px-2 py-0.5 text-[9px] font-semibold ${i < 4 ? "bg-sprout text-[#235c26]" : "bg-[#fcefd6] text-[#7a4c0c]"}`}>{i < 4 ? "Complété" : "À faire"}</span></Card>
            ))}
          </div>
        )}
        {tab === 2 && <MealPlanMini />}
        {tab === 3 && <Card><div className="font-semibold">Poids (exemple de suivi)</div><WeightChart h={170} /></Card>}
        {tab === 4 && (
          <div className="flex flex-col gap-2">
            {["Rencontre initiale : objectifs et horaire de travail discutés.", "Ajouter une collation en après-midi les jours d'entraînement.", "Prochaine révision dans 2 semaines."].map((n, i) => (
              <Card key={n}><div className="text-[9px] text-spruce/70">Note {3 - i}</div>{n}</Card>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

/* ---------------- Meal plan + grocery list ---------------- */
const MEALS = [
  ["Déjeuner", "Yogourt grec, petits fruits et granola"],
  ["Dîner", "Poulet grillé, quinoa et brocoli"],
  ["Collation", "Pomme et amandes"],
  ["Souper", "Saumon, patate douce et asperges"],
];

export function MealPlanMini() {
  return (
    <div className="grid gap-3 md:grid-cols-[1.3fr_1fr]">
      <Card>
        <div className="flex items-center justify-between"><span className="font-semibold">Plan de repas</span><span className="text-[9px] text-spruce/70">Méthode : semaine</span></div>
        <div className="mt-2 flex gap-1">{["Lun", "Mar", "Mer", "Jeu", "Ven", "Sam", "Dim"].map((d, i) => <span key={d} className={`flex-1 rounded-md py-1 text-center text-[9px] font-semibold ${i === 0 ? "bg-leaf text-white" : "bg-paper text-spruce/70"}`}>{d}</span>)}</div>
        <div className="mt-2 flex flex-col gap-1.5">
          {MEALS.map(([m, d]) => (
            <div key={m} className="rounded-lg bg-paper px-2.5 py-1.5"><div className="text-[9px] font-semibold uppercase tracking-wide text-leaf-dark">{m}</div><div className="font-medium">{d}</div></div>
          ))}
        </div>
      </Card>
      <Card>
        <div className="font-semibold">Liste d&apos;épicerie</div>
        {[["Fruits et légumes", ["Petits fruits", "Brocoli", "Patate douce", "Asperges"]], ["Protéines", ["Poulet", "Saumon", "Yogourt grec"]], ["Autres", ["Quinoa", "Amandes"]]].map(([g, items]) => (
          <div key={String(g)} className="mt-2">
            <div className="text-[9px] font-semibold uppercase tracking-wide text-spruce/70">{g}</div>
            {(items as string[]).map((x, i) => <div key={x} className="flex items-center gap-1.5 py-0.5"><span className={`h-3 w-3 rounded border ${i === 0 ? "border-leaf bg-leaf" : "border-spruce/25"}`} />{x}</div>)}
          </div>
        ))}
      </Card>
    </div>
  );
}

/* ---------------- Follow-up chart ---------------- */
export function FollowUp() {
  return (
    <div className="grid gap-3 md:grid-cols-[1.5fr_1fr]">
      <Card>
        <div className="flex items-center justify-between"><span className="font-semibold">Suivi · {DEMO.name}</span><span className="rounded-full bg-[#fcefd6] px-2 py-0.5 text-[9px] font-semibold text-[#7a4c0c]">Exemple de suivi</span></div>
        <Tabs items={["Poids", "Mensurations", "Notes"]} active={0} />
        <WeightChart h={170} weeks />
      </Card>
      <Card className="flex flex-col gap-2">
        <div className="font-semibold">Statistiques (exemple)</div>
        {[["Poids actuel", `${WEIGHTS[WEIGHTS.length - 1].toLocaleString("fr-CA")} kg`], ["Variation", `−${(WEIGHTS[0] - WEIGHTS[WEIGHTS.length - 1]).toLocaleString("fr-CA", { maximumFractionDigits: 1 })} kg`], ["Révisions", "3"], ["Prochaine révision", "Dans 2 sem."]].map(([k, v]) => (
          <div key={k} className="rounded-lg bg-paper px-2.5 py-2"><div className="text-[9px] text-spruce/70">{k}</div><div className="font-display text-[15px] font-bold">{v}</div></div>
        ))}
      </Card>
    </div>
  );
}

/* ---------------- Small pieces ---------------- */
function WeightChart({ h, weeks = false }: { h: number; weeks?: boolean }) {
  const W = 300, pad = 14;
  const lo = Math.min(...WEIGHTS) - 0.5, hi = Math.max(...WEIGHTS) + 0.5;
  const pts = WEIGHTS.map((v, i) => [pad + (i / (WEIGHTS.length - 1)) * (W - 2 * pad), 8 + (1 - (v - lo) / (hi - lo)) * (h - 26)] as const);
  const d = pts.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
  return (
    <svg viewBox={`0 0 ${W} ${h}`} className="mt-2 w-full" aria-hidden>
      <defs><linearGradient id={`wc-${h}`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#3e8e41" stopOpacity=".22" /><stop offset="1" stopColor="#3e8e41" stopOpacity="0" /></linearGradient></defs>
      {[0.25, 0.55, 0.85].map((k) => <line key={k} x1={pad} x2={W - pad} y1={h * k} y2={h * k} stroke="#12372a" strokeOpacity=".07" />)}
      <path d={`${d} L${W - pad},${h - 18} L${pad},${h - 18}Z`} fill={`url(#wc-${h})`} />
      <path d={d} fill="none" stroke="#3e8e41" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" pathLength={1} className="fx-draw" />
      {pts.map(([x, y], i) => <circle key={i} cx={x} cy={y} r="2.6" fill="#fff" stroke="#3e8e41" strokeWidth="1.6" />)}
      {weeks && WEIGHTS.map((_, i) => <text key={i} x={pts[i][0]} y={h - 4} fontSize="8" textAnchor="middle" fill="#12372a" fillOpacity=".5">Sem. {i + 1}</text>)}
    </svg>
  );
}

function Tabs({ items, active }: { items: string[]; active: number }) {
  return (
    <div className="mt-2 flex gap-2 border-b border-spruce/10 text-[10px]">
      {items.map((t, i) => <span key={t} className={`-mb-px border-b-2 pb-1 ${i === active ? "border-leaf font-semibold" : "border-transparent text-spruce/70"}`}>{t}</span>)}
    </div>
  );
}

function Avatar({ n, big = false }: { n: string; big?: boolean }) {
  const initials = n.split(/[\s-]/).map((x) => x[0]).join("").slice(0, 2);
  const hue = [...n].reduce((a, c) => a + c.charCodeAt(0), 0) % 3;
  const bg = ["bg-[#d6ebc4] text-[#235c26]", "bg-[#fcefd6] text-[#7a4c0c]", "bg-[#efe6f2] text-[#5a3b65]"][hue];
  return <span aria-hidden className={`grid shrink-0 place-items-center rounded-full font-bold ${bg} ${big ? "h-8 w-8 text-[11px]" : "h-6 w-6 text-[9px]"}`}>{initials}</span>;
}
