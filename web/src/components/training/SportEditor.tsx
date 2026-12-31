"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Dumbbell, House, Trees, Building2, ChevronRight, type LucideIcon } from "lucide-react";
import { ErrorNote, Sheet } from "@/components/app/ui";
import { EQUIPMENT_LABEL, EQUIPMENTS, GOAL_LABEL, LEVEL_LABEL, LEVELS, PLACE_LABEL, trainingApi, type TrainingPlace } from "@/lib/training";
import { available, keys, sports, styles, type Movement } from "@/lib/topics";
import { DAYS, GOALS, PLACES, TIMES, type Sport } from "@/lib/sport";

const icons: Record<TrainingPlace, LucideIcon> = { Home: House, Gym: Building2, Outdoor: Trees };
const titles = ["Où bouges-tu?", "Quel est ton objectif?", "Ta semaine idéale", "Ce que tu aimes"];
function toggle<T>(values: T[], value: T) {
  return values.includes(value) ? values.filter(v => v !== value) : [...values, value];
}

function Choice({ label, active, pick, icon: Icon }: { label: string; active: boolean; pick: () => void; icon?: LucideIcon }) {
  return <button type="button" aria-pressed={active} onClick={pick}
    className="app-press inline-flex min-h-12 items-center justify-center gap-2 rounded-2xl border px-3 py-2 text-sm font-semibold"
    style={active ? { background: "#d2fc8f", borderColor: "#84aa52", color: "#12372a" } : { borderColor: "currentColor" }}>
    {Icon && <Icon size={18} aria-hidden />}{label}{active && <Check size={16} aria-hidden />}
  </button>;
}

export function SportEditor({ initial, save, close, remove, error, busy }: {
  initial: Sport; save: (p: Sport) => void; close: () => void; remove?: () => void; error: string; busy: boolean;
}) {
  const [p, set] = useState(initial);
  const [step, go] = useState(0);
  // Only the interests an exercise answers to. All of them when the library does not load.
  const [offered, setOffered] = useState<Movement[] | null>(null);
  useEffect(() => { trainingApi.exercises().then(list => setOffered(available(list))).catch(() => {}); }, []);
  const shown = (id: Movement) => !offered || offered.includes(id) || initial.interests.includes(id);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (heading.current?.parentElement) heading.current.parentElement.scrollTop = 0;
    heading.current?.focus({ preventScroll: true });
  }, [step]);
  const group = "mt-3 flex flex-wrap gap-2";
  const sub = "mt-6 font-bold";
  return <Sheet open onClose={close} title="Ton profil sportif">
    <h3 ref={heading} tabIndex={-1} className="font-display text-2xl font-bold outline-none">
      <span className="mb-2 block text-xs font-bold uppercase tracking-widest text-leaf-dark">Étape {step + 1} sur 4</span>
      {titles[step]}
    </h3>
    <div aria-hidden className="my-4 flex gap-1">{titles.map((t,i) => <span key={t} className={"h-1.5 flex-1 rounded-full " + (i <= step ? "bg-leaf" : "bg-spruce/15")} />)}</div>
    {step === 0 && <>
      <p className="text-sm">Choisis un ou plusieurs lieux. Tu débutes? Choisis où tu aimerais commencer.</p>
      <div className={group}>{PLACES.map(place => <Choice key={place} icon={icons[place]} label={PLACE_LABEL[place]} active={p.places.includes(place)}
        pick={() => {
          const gear = { ...p.gear };
          if (p.places.includes(place)) delete gear[place];
          else gear[place] = [];
          set({ ...p, places: toggle(p.places, place), gear });
        }} />)}</div>
      {p.places.map(place => <fieldset key={place} className="mt-5 min-w-0 rounded-3xl bg-white p-4 ring-1 ring-spruce/10">
        <legend className="px-2 font-bold">{PLACE_LABEL[place]}</legend>
        <p className="text-sm">Quel matériel as-tu à ta disposition?</p>
        <div className={group}>{EQUIPMENTS.map(item => {
          const gear = p.gear[place] ?? [];
          return <Choice key={item} icon={item === "Dumbbells" ? Dumbbell : undefined} label={EQUIPMENT_LABEL[item]}
            active={item === "None" ? !gear.length : gear.includes(item)}
            pick={() => set({ ...p, gear: { ...p.gear, [place]: item === "None" ? [] : toggle(gear, item) } })} />;
        })}</div>
      </fieldset>)}
    </>}
    {step === 1 && <>
      <p className="text-sm">Choisis ta priorité du moment.</p>
      <div className={group}>{GOALS.map(goal => <Choice key={goal} label={GOAL_LABEL[goal]} active={p.goal === goal} pick={() => set({ ...p, goal })} />)}</div>
      <p className={sub}>Ton niveau actuel</p>
      <div className={group}>{LEVELS.map(level => <Choice key={level} label={LEVEL_LABEL[level]} active={p.level === level} pick={() => set({ ...p, level })} />)}</div>
    </>}
    {step === 2 && <>
      <p>Combien de temps as-tu par séance?</p>
      <div className={group}>{TIMES.map(minutes => <Choice key={minutes} label={minutes + (minutes === 60 ? " min et +" : " min")} active={p.minutes === minutes} pick={() => set({ ...p, minutes })} />)}</div>
      <p className={sub}>Quand es-tu disponible?</p>
      <p className="text-sm">Laisse les jours vides si ton horaire varie.</p>
      <div className={group}>{DAYS.map((label, day) => <Choice key={day} label={label} active={p.days.includes(day)} pick={() => set({ ...p, days: toggle(p.days, day) })} />)}</div>
    </>}
    {step === 3 && <>
      <p className="font-bold">Quels types d’entraînement aimes-tu?</p>
      <p className="mt-1 text-sm">Choisis autant de styles que tu veux. Les exercices qui correspondent remontent dans tes suggestions, selon tes lieux et ton niveau.</p>
      <div className={group}>{keys(styles).filter(shown).map(a => <Choice key={a} label={styles[a]} active={p.interests.includes(a)} pick={() => set({ ...p, interests: toggle(p.interests, a) })} />)}</div>
      <p className={sub}>Sports et activités</p>
      <div className={group}>{keys(sports).filter(shown).map(a => <Choice key={a} label={sports[a]} active={p.interests.includes(a)} pick={() => set({ ...p, interests: toggle(p.interests, a) })} />)}</div>
      <p className="mt-5 rounded-2xl bg-sprout-2 p-4 text-sm">Ces préférences sont gardées avec ton compte pour personnaliser tes idées d’exercices. Toi seul les vois. Tu peux les effacer dans Profil. Elles ne changent ni tes cibles ni ton programme.</p>
    </>}
    {error && <div className="mt-4"><ErrorNote>{error}</ErrorNote></div>}
    <div className="mt-6 flex flex-wrap items-center justify-between gap-2">
      <button type="button" className="min-h-12 px-2 font-semibold" onClick={() => step ? go(step-1) : close()}>{step ? "Retour" : "Plus tard"}</button>
      <button type="button" disabled={!p.places.length || busy} className="btn-primary inline-flex min-h-12 items-center gap-1 disabled:opacity-50"
        onClick={() => step < 3 ? go(step+1) : save(p)}>{step < 3 ? "Suivant" : "Enregistrer"}<ChevronRight aria-hidden size={17}/></button>
    </div>
    {remove && step === 0 && <button type="button" disabled={busy} className="mt-3 min-h-11 text-sm underline" onClick={remove}>Effacer mon profil sportif</button>}
  </Sheet>;
}
