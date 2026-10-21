/** App screens drawn in code (no images): they show the real interface. */
import { exerciseCatalog } from "@/lib/engine";

/** Shrinks a screen while keeping its proportions (e.g. 0.6 for a row of 6 phones). */
export function Scaled({ scale, children }: { scale: number; children: React.ReactNode }) {
  return (
    <div style={{ width: 230 * scale, height: 456 * scale }} className="shrink-0">
      <div style={{ transform: `scale(${scale})`, transformOrigin: "top left", width: 230 }}>{children}</div>
    </div>
  );
}

export function Phone({ children, title, className = "" }: { children: React.ReactNode; title: string; className?: string }) {
  return (
    <div className={`w-[230px] shrink-0 rounded-[34px] bg-spruce p-2 shadow-[0_24px_50px_-24px_rgba(18,55,42,0.55)] ${className}`}>
      <div className="flex h-[440px] flex-col overflow-hidden rounded-[27px] bg-white text-[12px] leading-snug text-spruce">
        <div className="flex items-center justify-between px-5 pb-1 pt-3 text-[10px] font-semibold">
          <span>9:41</span><span className="h-4 w-16 rounded-full bg-spruce" aria-hidden /><span>100 %</span>
        </div>
        <div className="px-4 pb-2 pt-2 font-display text-[15px] font-bold">{title}</div>
        <div className="flex flex-1 flex-col gap-2 overflow-hidden px-4 pb-4">{children}</div>
      </div>
    </div>
  );
}

const Row = ({ left, right, sub }: { left: string; right: string; sub?: string }) => (
  <div className="flex items-center justify-between rounded-xl bg-paper px-3 py-2">
    <div><div className="font-medium">{left}</div>{sub && <div className="text-[10px] text-muted">{sub}</div>}</div>
    <div className="font-semibold tabular-nums">{right}</div>
  </div>
);

const Tabs = ({ items, active = 0 }: { items: string[]; active?: number }) => (
  <div className="flex gap-1 rounded-full bg-paper p-1 text-[10px]">
    {items.map((t, i) => <span key={t} className={`flex-1 rounded-full py-1 text-center ${i === active ? "bg-white font-semibold shadow-sm" : "text-muted"}`}>{t}</span>)}
  </div>
);

export function LogScreen() {
  return (
    <Phone title="Déjeuner">
      <div className="rounded-xl border border-line px-3 py-2 text-muted">Rechercher un aliment</div>
      <Row left="Gruau, cuit" sub="250 ml" right="166 kcal" />
      <Row left="Petits fruits" sub="125 ml" right="42 kcal" />
      <Row left="Yogourt grec 2 %" sub="175 g" right="137 kcal" />
      <Row left="Amandes" sub="15 g" right="87 kcal" />
      <div className="mt-auto flex items-center justify-between border-t border-line pt-2 font-semibold"><span>Total</span><span>432 kcal</span></div>
    </Phone>
  );
}

export function PlanScreen() {
  const days = ["Lu", "Ma", "Me", "Je", "Ve", "Sa", "Di"];
  return (
    <Phone title="Plan de repas">
      <Tabs items={["Semaine", "Épicerie"]} />
      <div className="flex justify-between text-[10px]">
        {days.map((d, i) => <span key={d} className={`grid h-6 w-6 place-items-center rounded-full ${i === 2 ? "bg-leaf text-white" : "text-muted"}`}>{d}</span>)}
      </div>
      {[["Déjeuner", "Omelette aux légumes, rôtie"], ["Dîner", "Poulet, riz brun et brocoli"], ["Collation", "Pomme et beurre d'arachide"], ["Souper", "Saumon, quinoa et salade"]].map(([m, d]) => (
        <div key={m} className="rounded-xl bg-paper px-3 py-2">
          <div className="text-[10px] text-muted">{m}</div><div className="font-medium">{d}</div>
        </div>
      ))}
    </Phone>
  );
}

export function HabitsScreen() {
  const items: [string, boolean][] = [["Boire 2,5 L d'eau", true], ["8 000 pas", true], ["Protéines à chaque repas", true], ["Coucher avant 23 h", false], ["Légumes au souper", false]];
  return (
    <Phone title="Mes habitudes">
      {items.map(([t, done]) => (
        <div key={t} className="flex items-center justify-between rounded-xl bg-paper px-3 py-2">
          <span className={done ? "" : "text-muted"}>{t}</span>
          <span className={`grid h-5 w-5 place-items-center rounded-full ${done ? "bg-leaf text-white" : "border border-line"}`} aria-hidden>
            {done && <svg width="10" height="10" viewBox="0 0 10 10"><path d="M2 5.2 4.2 7.4 8 3" stroke="currentColor" strokeWidth="1.6" fill="none" strokeLinecap="round" /></svg>}
          </span>
        </div>
      ))}
      <div className="mt-auto rounded-xl bg-sprout-2 px-3 py-2 text-[11px]">3 sur 5 aujourd&apos;hui. Ta série : 6 jours.</div>
    </Phone>
  );
}

export function ProgressScreen() {
  const pts = [82.4, 82.1, 81.9, 81.2, 81.4, 80.6, 80.2, 79.9, 79.4, 79.2];
  const min = 78.8, max = 82.8, w = 190, h = 90;
  const d = pts.map((p, i) => `${i === 0 ? "M" : "L"}${(i / (pts.length - 1)) * w},${h - ((p - min) / (max - min)) * h}`).join(" ");
  return (
    <Phone title="Progrès">
      <Tabs items={["Poids", "Composition", "Calories"]} />
      <div><div className="font-display text-2xl font-bold">−3,2 kg</div><div className="text-[10px] text-muted">en 10 semaines</div></div>
      <svg viewBox={`0 0 ${w} ${h}`} className="h-24 w-full" aria-hidden>
        <path d={`${d} L${w},${h} L0,${h} Z`} fill="var(--sprout-2)" />
        <path d={d} fill="none" stroke="var(--leaf)" strokeWidth="2.2" strokeLinejoin="round" />
      </svg>
      <div className="grid grid-cols-2 gap-2">
        <div className="rounded-xl bg-paper px-3 py-2"><div className="text-[10px] text-muted">Poids</div><div className="font-semibold">79,2 kg</div></div>
        <div className="rounded-xl bg-paper px-3 py-2"><div className="text-[10px] text-muted">Masse grasse</div><div className="font-semibold">18,1 %</div></div>
      </div>
    </Phone>
  );
}

/** Calories from the engine's exercise catalog (Dom's METs), for a 180 lb profile. */
const SAMPLE_WORKOUTS: { code: string; label: string; min: number; time: string }[] = [
  { code: "run_10_12kmh", label: "Course", min: 30, time: "7 h 10" },
  { code: "weights", label: "Musculation", min: 45, time: "12 h 15" },
  { code: "walk_5kmh", label: "Marche", min: 20, time: "18 h 30" },
];

export function ExerciseScreen() {
  const perHour = Object.fromEntries(exerciseCatalog(180).map((e) => [e.code, e.kcalPerHour]));
  const rows = SAMPLE_WORKOUTS.map((w) => ({ ...w, kcal: Math.round((perHour[w.code] * w.min) / 60) }));
  const total = rows.reduce((s, r) => s + r.kcal, 0);
  const minutes = rows.reduce((s, r) => s + r.min, 0);
  return (
    <Phone title="Exercice">
      <Tabs items={["Aujourd'hui", "Semaine"]} />
      <div className="flex items-center gap-3 rounded-xl bg-spruce p-3 text-white">
        <svg width="44" height="44" viewBox="0 0 44 44" aria-hidden>
          <circle cx="22" cy="22" r="18" fill="none" stroke="currentColor" strokeOpacity=".15" strokeWidth="5" />
          <circle cx="22" cy="22" r="18" fill="none" stroke="#9fdc76" strokeWidth="5" strokeLinecap="round" strokeDasharray={`${0.72 * 113} 113`} transform="rotate(-90 22 22)" />
        </svg>
        <div>
          <div className="font-display text-lg font-bold leading-none">{total} kcal</div>
          <div className="mt-1 text-[10px] text-sprout/80">dépensées · {minutes} min d&apos;activité</div>
        </div>
      </div>
      {rows.map((r) => (
        <div key={r.code} className="flex items-center justify-between rounded-xl bg-paper px-3 py-2.5">
          <div>
            <div className="font-semibold">{r.label}</div>
            <div className="text-[10px] text-muted">{r.time} · {r.min} min</div>
          </div>
          <span className="font-semibold text-leaf">{r.kcal} kcal</span>
        </div>
      ))}
    </Phone>
  );
}

export function CommunityScreen() {
  return (
    <Phone title="Communauté">
      <Tabs items={["Pour toi", "Suivis", "Défis"]} />
      <div className="rounded-xl bg-paper p-3">
        <div className="flex items-center gap-2"><span className="h-6 w-6 rounded-full bg-citrus" aria-hidden /><span className="font-semibold">Julie</span><span className="text-[10px] text-muted">il y a 2 h</span></div>
        <p className="mt-2">Bol de quinoa, saumon et avocat. 38 g de protéines!</p>
        <div className="mt-2 h-20 rounded-lg bg-[linear-gradient(135deg,var(--sprout),var(--citrus))] opacity-70" aria-hidden />
      </div>
      <div className="rounded-xl bg-paper p-3">
        <div className="flex items-center gap-2"><span className="h-6 w-6 rounded-full bg-plum" aria-hidden /><span className="font-semibold">Marc-Antoine</span></div>
        <p className="mt-2">Défi 30 jours sans sucre ajouté : jour 12.</p>
      </div>
    </Phone>
  );
}

export function IntegrationsScreen() {
  const apps: [string, boolean][] = [["Garmin", true], ["Fitbit", true], ["Strava", false], ["Oura", false]];
  return (
    <Phone title="Intégrations">
      {apps.map(([a, on]) => (
        <div key={a} className="flex items-center justify-between rounded-xl bg-paper px-3 py-2.5">
          <span className="font-medium">{a}</span>
          <span className={`flex h-5 w-9 items-center rounded-full p-0.5 ${on ? "justify-end bg-leaf" : "bg-line"}`} aria-hidden><span className="h-4 w-4 rounded-full bg-white" /></span>
        </div>
      ))}
      <p className="mt-auto text-[10px] text-muted">Tes pas, ton sommeil et tes entraînements se synchronisent automatiquement.</p>
    </Phone>
  );
}
