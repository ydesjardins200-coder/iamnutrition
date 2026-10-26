"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useState } from "react";
import { FoodPicker, QuantityStep } from "@/components/app/FoodPicker";
import { Card, ErrorNote, ICONS, Ico, MacroBar, MEAL_LABEL, MEALS, PageHead, Sheet, Spinner, nf0, nf1 } from "@/components/app/ui";
import { Welcome } from "@/components/app/Welcome";
import { useMe } from "@/components/MeProvider";
import { api, type JournalDay, type JournalEntry, type MealType, type NutritionTargets } from "@/lib/api";
import { addDays, dayLabel, todayISO } from "@/lib/day";
import { unitOf } from "@/lib/format";

function Journal() {
  const { me } = useMe();
  const router = useRouter();
  const params = useSearchParams();
  const [date, setDate] = useState(params.get("date") ?? todayISO());
  const [day, setDay] = useState<JournalDay | null>(null);
  const [targets, setTargets] = useState<NutritionTargets | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [adding, setAdding] = useState<MealType | null>(null);
  const [editing, setEditing] = useState<JournalEntry | null>(null);
  const [editMeal, setEditMeal] = useState<MealType>("Breakfast");
  const [prev, setPrev] = useState<JournalDay | null>(null);
  const [copying, setCopying] = useState<MealType | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const load = useCallback((d: string) => {
    api.journal(addDays(d, -1)).then(setPrev).catch(() => setPrev(null));
    return api.journal(d).then(setDay).catch(() => setError("Impossible de charger ton journal."));
  }, []);
  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(null), 3000); return () => clearTimeout(t); }, [toast]);
  async function copy(c: Parameters<typeof api.copyJournal>[0], message: string) {
    try { const r = await api.copyJournal(c); setToast(`${message} (${r.added} aliment${r.added > 1 ? "s" : ""})`); await load(date); }
    catch (e) { setToast(e instanceof Error ? e.message : "La copie n'a pas fonctionné."); }
  }
  useEffect(() => { if (me.hasProfile) { load(date); api.targets().then(setTargets).catch(() => {}); } }, [me.hasProfile, date, load]);

  // Deep links: ?ajouter=1&repas=Lunch opens the add sheet.
  useEffect(() => {
    if (params.get("ajouter") === "1") {
      const m = params.get("repas") as MealType | null;
      setAdding(m && MEALS.includes(m) ? m : defaultMeal());
      router.replace("/app/journal", { scroll: false });
    }
  }, [params, router]);

  if (!me.hasProfile) return <Welcome />;

  const today = todayISO();
  const go = (n: number) => { setDay(null); setDate(addDays(date, n)); };

  return (
    <>
      <PageHead title="Journal" action={<Link href="/app/aliments" className="btn-ghost min-h-11 border-spruce/15 bg-white !px-4">Mes aliments</Link>} />

      <div className="mb-4 flex items-center justify-between gap-2 rounded-2xl bg-white/80 p-1.5 shadow-[0_10px_24px_-20px_rgba(18,55,42,.6)]">
        <button type="button" onClick={() => go(-1)} aria-label="Jour précédent" className="grid h-11 w-11 place-items-center rounded-xl hover:bg-spruce/5"><Ico d={ICONS.chevL} /></button>
        <div className="text-center">
          <div className="font-display text-lg font-bold first-letter:uppercase" aria-live="polite">{dayLabel(date)}</div>
          {date !== today && <button type="button" onClick={() => { setDay(null); setDate(today); }} className="text-xs font-semibold text-leaf">Revenir à aujourd&apos;hui</button>}
        </div>
        <button type="button" onClick={() => go(1)} disabled={date >= addDays(today, 1)} aria-label="Jour suivant" className="grid h-11 w-11 place-items-center rounded-xl hover:bg-spruce/5 disabled:opacity-30"><Ico d={ICONS.chevR} /></button>
      </div>

      {error && <ErrorNote>{error}</ErrorNote>}
      {toast && <p role="status" className="mb-3 rounded-xl bg-sprout px-4 py-2.5 text-sm font-semibold text-[#235c26]">{toast}</p>}
      {day && prev && day.meals.every((m) => m.entries.length === 0) && prev.meals.some((m) => m.entries.length > 0) && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-leaf/30 bg-white/90 px-4 py-3">
          <span className="text-sm text-spruce/80">Journée vide. Tu as mangé pareil qu&apos;hier?</span>
          <button type="button" onClick={() => copy({ fromDate: addDays(date, -1), toDate: date }, "Journée d'hier copiée")} className="btn-ghost min-h-11 border-spruce/15 bg-white !px-4"><Ico d={ICONS.copy} size={18} />Copier la journée d&apos;hier</button>
        </div>
      )}
      {!day ? <Spinner /> : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_320px] lg:items-start">
          <div className="space-y-4">
            {day.meals.map((m) => (
              <Card key={m.meal} className="!p-0">
                <div className="flex items-center justify-between gap-3 px-5 pb-2 pt-4">
                  <h2 className="font-display text-lg font-bold">{MEAL_LABEL[m.meal]}</h2>
                  <span className="flex items-center gap-1">
                    <span className="text-sm font-semibold tabular-nums text-spruce/70">{nf0.format(m.totals.kcal)} kcal</span>
                    {m.entries.length > 0 && <button type="button" onClick={() => setCopying(m.meal)} aria-label={`Copier le ${MEAL_LABEL[m.meal].toLowerCase()}`} className="grid h-10 w-10 place-items-center rounded-full text-spruce/55 hover:bg-sprout/40 hover:text-leaf"><Ico d={ICONS.copy} size={18} /></button>}
                  </span>
                </div>
                {m.entries.length > 0 && (
                  <ul className="divide-y divide-spruce/[0.06] border-t border-spruce/[0.06]">
                    {m.entries.map((e) => (
                      <li key={e.id}>
                        <button type="button" onClick={() => { setEditing(e); setEditMeal(e.meal); }} className="flex min-h-14 w-full items-center gap-3 px-5 py-2 text-left hover:bg-sprout/25">
                          <div className="min-w-0 flex-1">
                            <div className="truncate font-medium">{e.food.name}</div>
                            <div className="text-xs text-spruce/55">{nf1.format(e.quantity)} {unitOf(e.food)} · P {nf0.format(e.nutrients.proteinG)} · G {nf0.format(e.nutrients.carbG)} · L {nf0.format(e.nutrients.fatG)}</div>
                          </div>
                          <span className="text-sm font-semibold tabular-nums">{nf0.format(e.nutrients.kcal)}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
                <div className="flex border-t border-spruce/[0.06]">
                  <button type="button" onClick={() => setAdding(m.meal)} className="flex min-h-12 flex-1 items-center gap-2 px-5 text-sm font-semibold text-leaf hover:bg-sprout/25">
                    <Ico d={ICONS.plus} size={18} />Ajouter un aliment
                  </button>
                  {m.entries.length === 0 && (prev?.meals.find((x) => x.meal === m.meal)?.entries.length ?? 0) > 0 && (
                    <button type="button" onClick={() => copy({ fromDate: addDays(date, -1), fromMeal: m.meal, toDate: date }, `${MEAL_LABEL[m.meal]} d'hier copié`)}
                      className="flex min-h-12 items-center gap-1.5 px-4 text-sm font-semibold text-spruce/70 hover:bg-sprout/25 hover:text-leaf"><Ico d={ICONS.copy} size={16} />Comme hier</button>
                  )}
                </div>
              </Card>
            ))}
          </div>

          <Card className="lg:sticky lg:top-8">
            <h2 className="font-display text-lg font-bold">Total de la journée</h2>
            <div className="mt-2 flex items-baseline gap-1.5">
              <span className="font-display text-4xl font-bold tabular-nums" aria-live="polite">{nf0.format(day.totals.kcal)}</span>
              <span className="text-spruce/60">{targets ? `/ ${nf0.format(targets.targetKcal)} kcal` : "kcal"}</span>
            </div>
            {targets && (
              <div className="mt-4 space-y-3">
                <MacroBar label="Protéines" value={day.totals.proteinG} target={targets.proteinRefG} color="#3e8e41" />
                <MacroBar label="Glucides" value={day.totals.carbG} target={targets.carbG.mid} color="#e9a23b" />
                <MacroBar label="Lipides" value={day.totals.fatG} target={targets.fatG.mid} color="#7d5a86" />
                <div className="flex justify-between pt-1 text-sm text-spruce/70"><span>Fibres</span><span className="tabular-nums"><b className="text-spruce">{nf0.format(day.totals.fibreG)}</b> / {nf0.format(targets.fibreG)} g</span></div>
              </div>
            )}
          </Card>
        </div>
      )}

      <Sheet open={adding !== null} onClose={() => setAdding(null)} title="Ajouter un aliment">
        {adding && (
          <FoodPicker meal={adding} onAdd={async (food, quantity, meal) => {
            await api.addEntry({ date, meal, foodId: food.id, quantity });
            setAdding(null);
            await load(date);
          }} onAddMany={async (items, meal) => {
            for (const it of items) await api.addEntry({ date, meal, foodId: it.food.id, quantity: it.quantity });
            setAdding(null);
            await load(date);
          }} />
        )}
      </Sheet>

      <Sheet open={copying !== null} onClose={() => setCopying(null)} title={copying ? `Copier le ${MEAL_LABEL[copying].toLowerCase()}` : ""}>
        {copying && <CopySheet date={date} meal={copying} onCopy={async (toDate, toMeal) => { const from = copying; setCopying(null); await copy({ fromDate: date, fromMeal: from, toDate, toMeal }, "Repas copié"); }} />}
      </Sheet>

      <Sheet open={editing !== null} onClose={() => setEditing(null)} title="Modifier">
        {editing && (
          <QuantityStep food={editing.food} initial={editing.quantity} meal={editMeal} onMeal={setEditMeal} submitLabel="Enregistrer"
            onAdd={async (_f, quantity, meal) => { await api.updateEntry(editing.id, { quantity, meal }); setEditing(null); await load(date); }}
            onDelete={async () => { await api.deleteEntry(editing.id); setEditing(null); await load(date); }} />
        )}
      </Sheet>
    </>
  );
}

/** Meal suggested by the time of day. */
function defaultMeal(): MealType {
  const h = new Date().getHours();
  return h < 10 ? "Breakfast" : h < 14 ? "Lunch" : h < 17 ? "Snack" : h < 21 ? "Dinner" : "Snack";
}

function CopySheet({ date, meal, onCopy }: { date: string; meal: MealType; onCopy: (toDate: string, toMeal: MealType) => Promise<void> }) {
  const today = todayISO();
  const options = [[today, "Aujourd'hui"], [addDays(today, 1), "Demain"], [addDays(today, -1), "Hier"]].filter(([d]) => d !== date) as [string, string][];
  const [to, setTo] = useState(options[0][0]);
  const [toMeal, setToMeal] = useState<MealType>(meal);
  const [busy, setBusy] = useState(false);
  return (
    <div>
      <p className="text-sm font-bold">Vers quel jour?</p>
      <div className="mt-2 flex flex-wrap gap-2">
        {options.map(([d, l]) => (
          <button key={d} type="button" aria-pressed={to === d} onClick={() => setTo(d)}
            className={`min-h-11 rounded-full border px-4 text-sm font-semibold ${to === d ? "border-spruce bg-spruce text-white" : "border-spruce/15 bg-white"}`}>{l}</button>
        ))}
      </div>
      <p className="mt-4 text-sm font-bold">Dans quel repas?</p>
      <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
        {MEALS.map((m) => (
          <button key={m} type="button" aria-pressed={toMeal === m} onClick={() => setToMeal(m)}
            className={`min-h-11 rounded-xl border text-sm font-semibold ${toMeal === m ? "border-spruce bg-spruce text-white" : "border-spruce/15 bg-white"}`}>{MEAL_LABEL[m]}</button>
        ))}
      </div>
      <button type="button" disabled={busy} onClick={async () => { setBusy(true); await onCopy(to, toMeal); }} className="btn-primary mt-5 min-h-12 w-full justify-center">{busy ? "…" : "Copier"}</button>
    </div>
  );
}

export default function JournalPage() {
  return <Suspense fallback={<Spinner />}><Journal /></Suspense>;
}
