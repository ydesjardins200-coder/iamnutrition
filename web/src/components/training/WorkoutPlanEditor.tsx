"use client";

import { useState } from "react";
import { ErrorNote, ICONS, Ico, Sheet, nf0 } from "@/components/app/ui";
import { ApiError, type UnitSystem } from "@/lib/api";
import {
  DAY_LONG, DAY_SHORT, doseText, loadKg, loadText, type ExerciseInfo, type WorkoutItem, type WorkoutPlan, type WorkoutPlanApi,
} from "@/lib/training";
import { ExerciseDetails, ExercisePicker, KIND_TONE, DUMBBELL } from "./ExercisePicker";

const unitOf = (e: ExerciseInfo) => (e.measure === "Seconds" ? "s" : e.measure === "Minutes" ? "min" : "rép.");

/**
 * A training week, day by day (Monday first). Editable (my plans, admin programs) or read-only (a program's preview).
 * Changes are saved as you go; the API answers with the whole plan. loads = also ask for a load, in this unit (a pro's plan).
 */
export function WorkoutPlanEditor({ plan, setPlan, rows, readOnly = false, initialDay, loads, unit = "Imperial" }: {
  plan: WorkoutPlan; setPlan?: (p: WorkoutPlan) => void; rows?: WorkoutPlanApi; readOnly?: boolean; initialDay?: number; loads?: UnitSystem; unit?: UnitSystem;
}) {
  const firstDay = plan.days.find((d) => d.items.length)?.dayIndex ?? 0;
  const [day, setDay] = useState(initialDay ?? firstDay);
  const [picking, setPicking] = useState(false);
  const [copying, setCopying] = useState(false);
  const [detail, setDetail] = useState<ExerciseInfo | null>(null);
  const [error, setError] = useState<string | null>(null);
  const current = plan.days[day];

  async function run(p: Promise<WorkoutPlan>) {
    setError(null);
    try { setPlan?.(await p); } catch (e) { setError(e instanceof ApiError ? e.message : "Impossible d'enregistrer. Réessaie."); }
  }

  return (
    <div>
      <div role="tablist" aria-label="Jours de la semaine" className="grid grid-cols-7 gap-1.5">
        {plan.days.map((d) => {
          const on = d.dayIndex === day;
          return (
            <button key={d.dayIndex} type="button" role="tab" aria-selected={on} aria-label={`${DAY_LONG[d.dayIndex]}, ${d.items.length} exercice${d.items.length > 1 ? "s" : ""}`}
              onClick={() => setDay(d.dayIndex)}
              className={`app-press flex min-h-[58px] flex-col items-center justify-center rounded-2xl text-sm font-bold transition-colors ${on ? "bg-[#1d4f7a] text-white" : d.items.length ? "bg-[#e3f0fa] text-[#1d4f7a]" : "bg-white text-spruce/60 ring-1 ring-spruce/[0.07]"}`}>
              {DAY_SHORT[d.dayIndex]}
              <span className={`mt-0.5 text-[11px] font-semibold ${on ? "text-white/75" : "text-current opacity-70"}`}>{d.items.length ? d.items.length : "—"}</span>
            </button>
          );
        })}
      </div>

      <div className="mt-4 flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="font-display text-xl font-bold">{DAY_LONG[day]}</h2>
        {current.items.length > 0 && (
          <p className="text-sm text-spruce/65">≈ {nf0.format(current.minutes)} min{current.kcal != null ? ` · ≈ ${nf0.format(current.kcal)} kcal` : ""}</p>
        )}
      </div>
      {error && <div className="mt-3"><ErrorNote>{error}</ErrorNote></div>}

      {current.items.length === 0 ? (
        <p className="mt-3 rounded-2xl bg-white/70 px-4 py-5 text-center text-sm text-spruce/60 ring-1 ring-spruce/[0.06]">
          {readOnly ? "Jour de repos." : "Jour de repos. Ajoute un exercice pour en faire une journée d'entraînement."}
        </p>
      ) : (
        <ol className="mt-3 flex flex-col gap-2">
          {current.items.map((i, idx) => (
            <li key={i.id} className="rounded-2xl bg-white p-3 ring-1 ring-spruce/[0.06]">
              <div className="flex items-start gap-3">
                <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ${KIND_TONE[i.exercise.kind]}`}><Ico d={i.exercise.kind === "Cardio" ? ICONS.activity : DUMBBELL} size={18} /></span>
                <div className="min-w-0 flex-1">
                  <button type="button" onClick={() => setDetail(i.exercise)} className="text-left font-semibold leading-tight underline-offset-2 hover:underline">{i.exercise.name}</button>
                  <p className="text-[13px] text-spruce/60">
                    {doseText(i.exercise.measure, i.sets, i.amount)}{i.weightKg ? ` à ${loadText(i.weightKg, loads ?? unit)}` : ""}{i.restSeconds ? ` · repos ${i.restSeconds} s` : ""}{i.kcal != null ? ` · ≈ ${nf0.format(i.kcal)} kcal` : ""}
                  </p>
                  {i.note && readOnly && <p className="mt-1 text-[13px] italic text-spruce/70">{i.note}</p>}
                </div>
                {!readOnly && rows && (
                  <div className="flex shrink-0 items-center">
                    <button type="button" aria-label={`Monter ${i.exercise.name}`} disabled={idx === 0} onClick={() => run(rows.updateItem(plan.id, i.id, { position: idx - 1 }))}
                      className="grid h-10 w-9 place-items-center rounded-full text-spruce/60 hover:bg-spruce/5 disabled:opacity-25"><Ico d={ICONS.up} size={16} /></button>
                    <button type="button" aria-label={`Descendre ${i.exercise.name}`} disabled={idx === current.items.length - 1} onClick={() => run(rows.updateItem(plan.id, i.id, { position: idx + 1 }))}
                      className="grid h-10 w-9 place-items-center rounded-full text-spruce/60 hover:bg-spruce/5 disabled:opacity-25"><Ico d={ICONS.down} size={16} /></button>
                    <button type="button" aria-label={`Retirer ${i.exercise.name}`} onClick={() => run(rows.removeItem(plan.id, i.id))}
                      className="grid h-10 w-9 place-items-center rounded-full text-[#a3321f] hover:bg-[#fbeceb]"><Ico d={ICONS.trash} size={16} /></button>
                  </div>
                )}
              </div>
              {!readOnly && rows && <ItemFields key={`${i.id}-${i.sets}-${i.amount}-${i.restSeconds}-${i.weightKg}-${i.note}`} item={i} loads={loads} onSave={(u) => run(rows.updateItem(plan.id, i.id, u))} />}
            </li>
          ))}
        </ol>
      )}

      {!readOnly && rows && (
        <div className="mt-3 flex flex-wrap gap-2">
          <button type="button" onClick={() => setPicking(true)} className="btn-primary min-h-11"><Ico d={ICONS.plus} size={18} />Ajouter un exercice</button>
          {current.items.length > 0 && <button type="button" onClick={() => setCopying(true)} className="btn-ghost min-h-11"><Ico d={ICONS.copy} size={18} />Copier ce jour</button>}
        </div>
      )}

      {rows && (
        <ExercisePicker open={picking} onClose={() => setPicking(false)} title={`Ajouter au ${DAY_LONG[day].toLowerCase()}`}
          onPick={(e) => { setPicking(false); run(rows.addItem(plan.id, { dayIndex: day, exerciseId: e.id })); }} />
      )}
      {rows && <CopyDay open={copying} from={day} onClose={() => setCopying(false)} onCopy={(to) => { setCopying(false); run(rows.copyDay(plan.id, day, to)); }} />}
      <Sheet open={!!detail} onClose={() => setDetail(null)} title={detail?.name ?? ""}>{detail && <ExerciseDetails exercise={detail} />}</Sheet>
    </div>
  );
}

/** Sets, amount per set, rest, a load if asked, and a note; saved when a field is left. */
function ItemFields({ item, loads, onSave }: { item: WorkoutItem; loads?: UnitSystem; onSave: (u: { sets?: number; amount?: number; restSeconds?: number; note?: string; weightKg?: number }) => void }) {
  const [sets, setSets] = useState(String(item.sets));
  const [amount, setAmount] = useState(String(item.amount));
  const [rest, setRest] = useState(item.restSeconds == null ? "" : String(item.restSeconds));
  const [note, setNote] = useState(item.note ?? "");
  const shownLoad = loads && item.weightKg ? loadText(item.weightKg, loads).split(" ")[0] : "";
  const [load, setLoad] = useState(shownLoad);
  const num = (s: string) => (s.trim() === "" ? undefined : Number(s));
  const commit = () => {
    // An empty load means none (0). Untouched, it is not sent: the rounding shown must not become the value.
    const w = !loads || load === shownLoad ? undefined : load.trim() ? loadKg(Number(load.replace(",", ".")), loads) : 0;
    const u = { sets: num(sets), amount: num(amount), restSeconds: num(rest) ?? 0, note, ...(w === undefined || Number.isNaN(w) ? {} : { weightKg: w }) };
    if (u.weightKg === undefined && u.sets === item.sets && u.amount === item.amount && (u.restSeconds ?? 0) === (item.restSeconds ?? 0) && note === (item.note ?? "")) return;
    onSave(u);
  };
  const minutes = item.exercise.measure === "Minutes";
  const withLoad = !!loads && !minutes;
  return (
    <div className={`mt-3 grid gap-2 ${withLoad ? "grid-cols-2 sm:grid-cols-4" : "grid-cols-3"} [&_input]:min-w-0 [&_input]:px-2.5 [&_input]:py-2 [&_input]:text-center`}>
      <label className="field"><span className="text-[12px]">Séries</span>
        <input inputMode="numeric" value={sets} onChange={(e) => setSets(e.target.value.replace(/\D/g, ""))} onBlur={commit} className="input" />
      </label>
      <label className="field"><span className="text-[12px]">{minutes ? "Minutes" : item.exercise.measure === "Seconds" ? "Secondes" : "Répétitions"}</span>
        <input inputMode="numeric" value={amount} onChange={(e) => setAmount(e.target.value.replace(/\D/g, ""))} onBlur={commit} className="input" />
      </label>
      {withLoad && (
        <label className="field"><span className="text-[12px]">Charge ({loads === "Metric" ? "kg" : "lb"})</span>
          <input inputMode="decimal" value={load} placeholder="—" onChange={(e) => setLoad(e.target.value.replace(/[^\d.,]/g, ""))} onBlur={commit} className="input" />
        </label>
      )}
      <label className="field"><span className="text-[12px]">Repos (s)</span>
        <input inputMode="numeric" value={rest} placeholder={minutes ? "—" : "60"} onChange={(e) => setRest(e.target.value.replace(/\D/g, ""))} onBlur={commit} className="input" />
      </label>
      <label className="field col-span-full"><span className="sr-only">Note pour {item.exercise.name}</span>
        <input value={note} maxLength={200} placeholder={`Note (ex. ${unitOf(item.exercise) === "rép." ? "tempo lent" : "rythme confortable"})`} onChange={(e) => setNote(e.target.value)} onBlur={commit} className="input !text-left" />
      </label>
    </div>
  );
}

function CopyDay({ open, from, onClose, onCopy }: { open: boolean; from: number; onClose: () => void; onCopy: (to: number[]) => void }) {
  const [to, setTo] = useState<number[]>([]);
  const toggle = (d: number) => setTo((t) => (t.includes(d) ? t.filter((x) => x !== d) : [...t, d]));
  return (
    <Sheet open={open} onClose={() => { setTo([]); onClose(); }} title={`Copier le ${DAY_LONG[from].toLowerCase()}`}>
      <p className="text-sm text-spruce/70">Les exercices des jours choisis seront remplacés.</p>
      <ul className="mt-3 flex flex-col gap-1.5">
        {DAY_LONG.map((name, d) => d === from ? null : (
          <li key={d}>
            <label className="flex min-h-11 items-center gap-3 rounded-xl bg-white px-3 ring-1 ring-spruce/[0.06]">
              <input type="checkbox" checked={to.includes(d)} onChange={() => toggle(d)} className="h-5 w-5 accent-[#2f7232]" />{name}
            </label>
          </li>
        ))}
      </ul>
      <button type="button" disabled={to.length === 0} onClick={() => { onCopy(to); setTo([]); }} className="btn-primary mt-4 min-h-12 w-full">Copier</button>
    </Sheet>
  );
}
