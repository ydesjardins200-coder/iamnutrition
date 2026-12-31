"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { AdSpace } from "@/components/app/AdSpace";
import { FoodPicker, QuantityStep } from "@/components/app/FoodPicker";
import { ErrorNote, ICONS, Ico, MacroBar, MEAL_LABEL, MEALS, PageHead, Sheet, Skeleton, Spinner, Toast, nf0, nf1 } from "@/components/app/ui";
import { FoodTile, splitFoodName } from "@/components/app/FoodVisual";
import { useSynced } from "@/components/app/Offline";
import { Welcome } from "@/components/app/Welcome";
import { useMe } from "@/components/MeProvider";
import { SwapList } from "@/components/app/SwapList";
import { api, assistApi, fridgeApi, type FillSuggestion, type PlannedDay, type PlannedItem, type FridgeUse, type JournalDay, type JournalEntry, type MealType, type NutritionTargets } from "@/lib/api";
import { addDays, dayLabel, fromISO, todayISO } from "@/lib/day";
import { unitOf } from "@/lib/format";

function Journal() {
  const { me } = useMe();
  const params = useSearchParams();
  const [date, setDate] = useState(params.get("date") ?? todayISO());
  const [day, setDay] = useState<JournalDay | null>(null);
  const [targets, setTargets] = useState<NutritionTargets | null>(null);
  const [error, setError] = useState<string | null>(null);
  const plateStatus = useRef<"empty" | "draft" | "saving" | "partial">("empty");
  const [adding, setAdding] = useState<MealType | null>(null);
  const [editing, setEditing] = useState<JournalEntry | null>(null);
  const [editMeal, setEditMeal] = useState<MealType>("Breakfast");
  const [prev, setPrev] = useState<JournalDay | null>(null);
  const [copying, setCopying] = useState<MealType | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [start, setStart] = useState<"scan" | "photo" | "phrase" | "etiquette" | undefined>(undefined);
  const [used, setUsed] = useState<FridgeUse[]>([]);
  const [planned, setPlanned] = useState<PlannedDay | null>(null);
  const [fill, setFill] = useState<FillSuggestion | null>(null);
  const [swapping, setSwapping] = useState<PlannedItem | null>(null);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  useEffect(() => { if (used.length === 0) return; const t = setTimeout(() => setUsed([]), 7000); return () => clearTimeout(t); }, [used]);
  // "Mon frigo" was removed from the app: nothing to report after an add.
  const noteFridge = (_entries: JournalEntry[]) => { void _entries; };

  const currentDate = useRef(date);
  const revision = useRef(0);
  const load = useCallback(async (d: string) => {
    if (currentDate.current !== d) return;
    const version = ++revision.current;
    const current = () => version === revision.current && currentDate.current === d;
    setError(null);
    api.journal(addDays(d, -1)).then(value => { if(current()) setPrev(value); }).catch(() => { if(current()) setPrev(null); });
    assistApi.planned(d).then(value => { if(current()) setPlanned(value); }).catch(() => { if(current()) setPlanned(null); });
    assistApi.fill(d).then(value => { if(current()) setFill(value); }).catch(() => { if(current()) setFill(null); });
    try {
      const value = await api.journal(d);
      if (current()) setDay(value);
    } catch {
      if (current()) setError("Impossible de charger ton journal.");
    }
  }, []);
  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(null), 3000); return () => clearTimeout(t); }, [toast]);
  // Adds made without network were sent: show the day as the server has it now.
  const resync = useCallback(() => { load(date); }, [load, date]);
  useSynced(resync);
  async function copy(c: Parameters<typeof api.copyJournal>[0], message: string) {
    try { const r = await api.copyJournal(c); setToast(`${message} (${r.added} aliment${r.added > 1 ? "s" : ""})`); await load(date); }
    catch (e) { setToast(e instanceof Error ? e.message : "La copie n'a pas fonctionné."); }
  }
  const key = (i: PlannedItem) => `${i.meal}-${i.isSnack}-${i.slot}`;
  /** Logs planned foods (or their replacement) as eaten. */
  async function eat(list: { meal: MealType; foodId: number; quantity: number }[], message: string, k: string) {
    setBusyKey(k);
    try {
      const added: JournalEntry[] = [];
      for (const x of list) added.push(await api.addEntry({ date, ...x }));
      noteFridge(added);
      setToast(message);
      await load(date);
    } catch (e) { setToast(e instanceof Error ? e.message : "L'ajout n'a pas fonctionné."); }
    finally { setBusyKey(null); }
  }
  const plannedFor = (m: MealType) => (planned?.items ?? []).filter((i) => i.meal === m && !i.logged);
  useEffect(() => { if (me.hasProfile) { load(date); api.targets().then(setTargets).catch(() => {}); } }, [me.hasProfile, date, load]);

  // Deep links: ?ajouter=1&repas=Lunch opens the add sheet.
  useEffect(() => {
    if (params.get("ajouter") === "1") {
      const m = params.get("repas") as MealType | null;
      setAdding(m && MEALS.includes(m) ? m : defaultMeal());
      const mode = params.get("mode");
      setStart(mode === "scan" || mode === "photo" || mode === "phrase" || mode === "etiquette" ? mode : undefined);
      // Not router.replace: without network it would reload the page (and close the sheet just opened).
      window.history.replaceState(null, "", "/app/journal");
    }
  }, [params]);

  if (!me.hasProfile) return <Welcome />;


  return (
    <>
      <PageHead title="Journal" action={<Link href="/app/aliments" className="app-press btn-ghost min-h-11 border-spruce/15 bg-white !px-4"><Ico d={ICONS.book} size={17} />Mes aliments</Link>} />

      <WeekStrip date={date} onPick={(d) => { if (d !== date) { currentDate.current = d; setDay(null); setPrev(null); setPlanned(null); setFill(null); setDate(d); } }} refresh={day} />

      {error && <ErrorNote>{error}</ErrorNote>}
      {toast && <Toast>{toast}</Toast>}
      {!toast && used.length > 0 && <FridgeToast uses={used} onClose={() => setUsed([])} />}
      {day && prev && day.meals.every((m) => m.entries.length === 0) && prev.meals.some((m) => m.entries.length > 0) && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-leaf/30 bg-white/90 px-4 py-3">
          <span className="text-sm text-spruce/80">Journée vide. Tu as mangé pareil qu&apos;hier?</span>
          <button type="button" onClick={() => copy({ fromDate: addDays(date, -1), toDate: date }, "Journée d'hier copiée")} className="btn-ghost min-h-11 border-spruce/15 bg-white !px-4"><Ico d={ICONS.copy} size={18} />Copier la journée d&apos;hier</button>
        </div>
      )}
      {!day ? (error ? <button className="btn-primary" onClick={() => load(date)}>Réessayer</button> : <JournalSkeleton />) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_320px] lg:items-start">
          <div className="space-y-4">
            {targets && <DayStrip kcal={day.totals.kcal} target={targets.targetKcal} p={[day.totals.proteinG, targets.proteinRefG]} c={[day.totals.carbG, targets.carbG.mid]} f={[day.totals.fatG, targets.fatG.mid]} />}
            {planned && planned.items.length > 0 && <PlanBanner planned={planned} />}
            {fill && fill.items.length > 0 && day.meals.some((m) => m.entries.length > 0) && date <= todayISO() && (
              <Remainder fill={fill} eaten={day.totals.proteinG} busy={busyKey}
                onAdd={(it) => { const meal = date === todayISO() ? defaultMeal() : "Snack"; eat([{ meal, foodId: it.food.id, quantity: it.quantity }], `${splitFoodName(it.food.name).title} ajouté ${meal === "Snack" ? "aux collations" : `au ${MEAL_LABEL[meal].toLowerCase()}`}`, `fill-${it.food.id}`); }} />
            )}
            {day.meals.map((m, i) => {
              const fromYesterday = m.entries.length === 0 && (prev?.meals.find((x) => x.meal === m.meal)?.entries.length ?? 0) > 0;
              const k = m.totals, kcalP = k.proteinG * 4, kcalC = k.carbG * 4, kcalF = k.fatG * 9, sum = kcalP + kcalC + kcalF || 1;
              return (
                <section key={m.meal} aria-labelledby={`meal-${m.meal}`} style={{ animationDelay: `${i * 0.04}s` }}
                  className="app-rise overflow-hidden rounded-[28px] border border-spruce/[0.05] bg-white shadow-[0_1px_2px_rgba(18,55,42,.04),0_24px_48px_-32px_rgba(18,55,42,.32)]">
                  <div className="flex items-center gap-2 py-3.5 pl-5 pr-2.5">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-baseline gap-2">
                        <h2 id={`meal-${m.meal}`} className="font-display text-[1.2rem] font-bold">{MEAL_LABEL[m.meal]}</h2>
                        {m.entries.length > 0 && <span className="text-sm tabular-nums text-spruce/65">{nf0.format(k.kcal)} kcal</span>}
                      </div>
                      {m.entries.length > 0 && (
                        <div className="mt-2 flex h-1.5 gap-0.5 overflow-hidden rounded-full bg-spruce/[0.06]" aria-hidden>
                          <span className="bg-leaf" style={{ width: `${(kcalP / sum) * 100}%` }} />
                          <span className="bg-citrus" style={{ width: `${(kcalC / sum) * 100}%` }} />
                          <span className="bg-plum" style={{ width: `${(kcalF / sum) * 100}%` }} />
                        </div>
                      )}
                    </div>
                    {m.entries.length > 0 && <button type="button" onClick={() => setCopying(m.meal)} aria-label={`Copier le ${MEAL_LABEL[m.meal].toLowerCase()}`} className="app-press grid h-11 w-11 shrink-0 place-items-center rounded-full text-spruce/55 hover:bg-sprout/40 hover:text-leaf"><Ico d={ICONS.copy} size={18} /></button>}
                  </div>
                  {m.entries.length > 0 ? (
                    <>
                      <ul className="border-t border-spruce/[0.06]">
                        {m.entries.map((e) => {
                          const n = splitFoodName(e.food.name);
                          return (
                            <li key={e.id} className="border-b border-spruce/[0.05] last:border-0">
                              <button type="button" onClick={() => { setEditing(e); setEditMeal(e.meal); }} aria-label={`${e.food.name}, ${nf1.format(e.quantity)} ${unitOf(e.food)}, ${nf0.format(e.nutrients.kcal)} kcal`} className="flex min-h-[72px] w-full items-center gap-3 px-4 py-2.5 text-left transition-colors hover:bg-sprout/25">
                                <FoodTile group={e.food.group} image={e.food.imageUrl} size={52} />
                                <div className="min-w-0 flex-1">
                                  <div className="line-clamp-2 font-bold">{n.title}</div>
                                  <div className="line-clamp-2 text-[13px] text-spruce/70">
                                    {e.pending && <span className="mr-1.5 rounded-full bg-[#fdf1dc] px-1.5 py-0.5 text-[11px] font-bold text-[#6b4a10]">En attente</span>}
                                    {nf1.format(e.quantity)} {unitOf(e.food)}{n.detail && ` · ${n.detail}`}
                                  </div>
                                </div>
                                <div className="shrink-0 text-right"><div className="font-bold tabular-nums">{nf0.format(e.nutrients.kcal)}</div><div className="text-xs text-spruce/55">kcal</div></div>
                              </button>
                            </li>
                          );
                        })}
                      </ul>
                      {plannedFor(m.meal).length > 0 && <PlannedRows items={plannedFor(m.meal)} busy={busyKey} k={key} onEat={(list, msg, k) => eat(list, msg, k)} onSwap={setSwapping} />}
                      <button type="button" onClick={() => setAdding(m.meal)} className="flex min-h-[52px] w-full items-center gap-2 border-t border-spruce/[0.06] px-5 text-[15px] font-bold text-leaf-dark hover:bg-sprout/25">
                        <Ico d={ICONS.plus} size={18} />Ajouter un aliment
                      </button>
                    </>
                  ) : plannedFor(m.meal).length > 0 ? (
                    <>
                      <PlannedRows items={plannedFor(m.meal)} busy={busyKey} k={key} onEat={(list, msg, k) => eat(list, msg, k)} onSwap={setSwapping} />
                      <button type="button" onClick={() => setAdding(m.meal)} className="flex min-h-[52px] w-full items-center gap-2 border-t border-spruce/[0.06] px-5 text-[15px] font-bold text-leaf-dark hover:bg-sprout/25">
                        <Ico d={ICONS.plus} size={18} />Autre chose
                      </button>
                    </>
                  ) : (
                    <div className="mx-3 mb-3 rounded-[18px] border-[1.5px] border-dashed border-[#c5d9b9] bg-[#f8fbf5] px-4 py-4 text-center">
                      <p className="text-sm text-spruce/60">Rien de noté pour {m.meal === "Snack" ? "les collations" : `le ${MEAL_LABEL[m.meal].toLowerCase()}`}.</p>
                      <div className="mt-3 flex flex-wrap justify-center gap-2">
                        <button type="button" onClick={() => setAdding(m.meal)} className="app-press btn-primary min-h-11 !px-4"><Ico d={ICONS.plus} size={17} />Ajouter un aliment</button>
                        {fromYesterday && (
                          <button type="button" onClick={() => copy({ fromDate: addDays(date, -1), fromMeal: m.meal, toDate: date }, `${MEAL_LABEL[m.meal]} d'hier copié`)}
                            className="app-press btn-ghost min-h-11 border-[#c5d9b9] bg-white !px-4 text-leaf-dark"><Ico d={ICONS.redo} size={16} />Comme hier</button>
                        )}
                      </div>
                    </div>
                  )}
                </section>
              );
            })}
            <AdSpace slot="Journal" />
          </div>

          <section aria-label="Total de la journée" className="app-rise rounded-[24px] bg-spruce p-5 text-white lg:sticky lg:top-8 sm:p-6">
            <div className="flex items-baseline justify-between gap-2">
              <h2 className="font-display text-lg font-bold">Total de la journée</h2>
              {targets && <span className="text-sm text-[#c9e3b8]">{day.totals.kcal <= targets.targetKcal ? <>Reste <b className="text-white">{nf0.format(targets.targetKcal - day.totals.kcal)} kcal</b></> : <>Dépassé de <b className="text-white">{nf0.format(day.totals.kcal - targets.targetKcal)} kcal</b></>}</span>}
            </div>
            <div className="mt-1 flex items-baseline gap-1.5">
              <span className="font-display text-[2.4rem] font-extrabold tabular-nums" aria-live="polite">{nf0.format(day.totals.kcal)}</span>
              <span className="text-[#c9e3b8]">{targets ? `/ ${nf0.format(targets.targetKcal)} kcal` : "kcal"}</span>
            </div>
            {targets && (
              <div className="mt-4 space-y-3">
                <MacroBar dark label="Protéines" value={day.totals.proteinG} target={targets.proteinRefG} color="#9ad48f" />
                <MacroBar dark label="Glucides" value={day.totals.carbG} target={targets.carbG.mid} color="#f2b75a" />
                <MacroBar dark label="Lipides" value={day.totals.fatG} target={targets.fatG.mid} color="#cfa8da" />
                <div className="flex justify-between border-t border-white/10 pt-3 text-sm text-white/75"><span>Fibres</span><span className="tabular-nums"><b className="text-white">{nf0.format(day.totals.fibreG)}</b> / {nf0.format(targets.fibreG)} g</span></div>
              </div>
            )}
          </section>
        </div>
      )}

      <Sheet open={adding !== null} onClose={() => {
        const status = plateStatus.current;
        if (status === "saving") return;
        if (status === "draft" && !window.confirm("Fermer sans ajouter cette assiette au journal?")) return;
        if (status === "partial" && !window.confirm("Quitter la reprise? Vérifie le journal avant de rajouter des aliments.")) return;
        plateStatus.current = "empty";
        setAdding(null); setStart(undefined);
        if (status === "partial") void load(date);
      }} title="Ajouter un aliment">
        {adding && (
          <FoodPicker meal={adding} start={start} plate={{date, status:plateStatus, finish: queued=>{
            setAdding(null);
            setStart(undefined);
            setToast(queued ? "Assiette notée · synchronisation en attente" : "Assiette enregistrée");
            void load(date);
          }}} onAdd={async (food, quantity, meal) => {
            const e = await api.addEntry({ date, meal, foodId: food.id, quantity });
            setAdding(null);
            noteFridge([e]);
            await load(date);
          }} onAddMany={async (items, meal) => {
            const added: JournalEntry[] = [];
            for (const it of items) added.push(await api.addEntry({ date, meal, foodId: it.food.id, quantity: it.quantity, useFridge: it.useFridge ?? true }, it.clientId));
            setAdding(null);
            noteFridge(added);
            await load(date);
          }} />
        )}
      </Sheet>

      <Sheet open={swapping !== null} onClose={() => setSwapping(null)} title={swapping ? `Remplacer ${splitFoodName(swapping.food.name).title.toLowerCase()}` : ""}>
        {swapping && <SwapList food={swapping.food} quantity={swapping.quantity} group={swapping.slotGroup} busy={busyKey !== null}
          onPick={async (e) => { const s0 = swapping; setSwapping(null); await eat([{ meal: s0.meal, foodId: e.food.id, quantity: e.quantity }], `Remplacé par ${splitFoodName(e.food.name).title.toLowerCase()}`, key(s0)); }} />}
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

const nf2 = new Intl.NumberFormat("fr-CA", { maximumFractionDigits: 2 });

/** The followed plan's foods for one meal, not eaten yet: pale "prévu" rows, "Mangé" in one tap, or "Remplacer". */
function PlannedRows({ items, busy, k, onEat, onSwap }: {
  items: PlannedItem[]; busy: string | null; k: (i: PlannedItem) => string;
  onEat: (list: { meal: MealType; foodId: number; quantity: number }[], message: string, key: string) => void;
  onSwap: (i: PlannedItem) => void;
}) {
  const meal = items[0].meal;
  const all = `all-${meal}`;
  return (
    <div className="border-t border-dashed border-[#c5d9b9] bg-[linear-gradient(180deg,#f7fbf3,#fbfdf9)]">
      <div className="flex items-center justify-between gap-2 py-2 pl-5 pr-2.5">
        <span className="inline-flex items-center gap-1.5 text-[11.5px] font-bold uppercase tracking-[0.08em] text-leaf-dark/80"><Ico d={ICONS.planMeal} size={14} />Prévu par ton plan</span>
        {items.length > 1 && (
          <button type="button" disabled={busy !== null} onClick={() => onEat(items.map((i) => ({ meal: i.meal, foodId: i.food.id, quantity: i.quantity })), `${items.length} aliments notés`, all)}
            className="app-press inline-flex min-h-9 items-center gap-1 rounded-full px-3 text-[13px] font-bold text-leaf-dark hover:bg-sprout/60 disabled:opacity-50">
            {busy === all ? "…" : <><Ico d={ICONS.check} size={15} />Tout mangé</>}
          </button>
        )}
      </div>
      <ul>
        {items.map((i) => {
          const n = splitFoodName(i.food.name);
          const id = k(i);
          return (
            <li key={id} className="flex min-h-[60px] items-center gap-3 py-2 pl-5 pr-2.5">
              <span className="opacity-55 grayscale-[35%]"><FoodTile group={i.food.group} image={i.food.imageUrl} size={38} /></span>
              <div className="min-w-0 flex-1">
                <div className="truncate font-semibold text-spruce/70">{n.title}</div>
                <div className="truncate text-[12.5px] text-spruce/50">{nf1.format(i.quantity)} {unitOf(i.food)} · {nf0.format(i.nutrients.kcal)} kcal</div>
              </div>
              <button type="button" onClick={() => onSwap(i)} disabled={busy !== null} aria-label={`Remplacer ${i.food.name}`} title="Remplacer"
                className="app-press grid h-10 w-10 shrink-0 place-items-center rounded-full text-spruce/50 hover:bg-white hover:text-leaf disabled:opacity-40"><Ico d={ICONS.swap} size={18} /></button>
              <button type="button" disabled={busy !== null} onClick={() => onEat([{ meal: i.meal, foodId: i.food.id, quantity: i.quantity }], `${n.title} noté`, id)}
                aria-label={`Mangé : ${i.food.name}`}
                className="app-press inline-flex min-h-10 shrink-0 items-center gap-1 rounded-full bg-white px-3.5 text-[13px] font-bold text-leaf-dark shadow-[0_1px_2px_rgba(18,55,42,.08),0_6px_14px_-10px_rgba(18,55,42,.5)] ring-1 ring-leaf/25 hover:bg-sprout disabled:opacity-50">
                {busy === id ? "…" : <><Ico d={ICONS.check} size={15} />Mangé</>}
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** Which plan feeds the journal, and how much of today's plan is noted. */
function PlanBanner({ planned }: { planned: PlannedDay }) {
  const total = planned.items.length, done = planned.items.filter((i) => i.logged).length;
  const pct = total ? done / total : 0;
  const r = 15, c = 2 * Math.PI * r;
  return (
    <Link href="/app/plans" className="app-rise flex items-center gap-3 rounded-[22px] bg-white/90 p-3 pr-4 ring-1 ring-spruce/[0.05] transition hover:ring-leaf/30">
      <span className="relative grid h-11 w-11 shrink-0 place-items-center">
        <svg width="44" height="44" viewBox="0 0 40 40" className="-rotate-90" aria-hidden>
          <circle cx="20" cy="20" r={r} fill="none" stroke="#e4efdd" className="ring-track" strokeWidth="4" />
          <circle cx="20" cy="20" r={r} fill="none" stroke="#3e8e41" strokeWidth="4" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - pct)} className="transition-[stroke-dashoffset] duration-700" />
        </svg>
        <Ico d={ICONS.planMeal} size={16} className="absolute text-leaf-dark" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[13px] text-spruce/60">{planned.proName ? `Préparé par ${planned.proName}` : "Ton plan"} · {planned.planName}</span>
        <span className="block font-bold">{done === total ? "Journée du plan complétée" : `${done} sur ${total} aliments prévus notés`}</span>
      </span>
      <Ico d={ICONS.chevR} size={17} className="shrink-0 text-spruce/35" />
    </Link>
  );
}

/** "Il te reste X g de protéines": three foods from Dominic's list (and the member's usual ones) that fit what is left. */
function Remainder({ fill, eaten, busy, onAdd }: { fill: FillSuggestion; eaten: number; busy: string | null; onAdd: (i: FillSuggestion["items"][number]) => void }) {
  const pct = fill.proteinTargetG > 0 ? Math.min(1, eaten / fill.proteinTargetG) : 0;
  const r = 26, c = 2 * Math.PI * r;
  return (
    <section aria-labelledby="remainder" className="app-rise relative overflow-hidden rounded-[28px] bg-[linear-gradient(135deg,#fffaf0,#f4f9ee_55%,#eaf4e1)] p-4 ring-1 ring-[#e8dcc0]/60 sm:p-5">
      <span aria-hidden className="absolute -right-10 -top-12 h-36 w-36 rounded-full bg-[#a6dc8c]/25 blur-2xl" />
      <div className="relative flex items-center gap-4">
        <span className="relative grid h-[68px] w-[68px] shrink-0 place-items-center">
          <svg width="68" height="68" viewBox="0 0 64 64" className="-rotate-90" aria-hidden>
            <circle cx="32" cy="32" r={r} fill="none" stroke="#dcebd3" className="ring-track" strokeWidth="6" />
            <circle cx="32" cy="32" r={r} fill="none" stroke="#3e8e41" strokeWidth="6" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - pct)} className="transition-[stroke-dashoffset] duration-700" />
          </svg>
          <span className="absolute text-center leading-none"><b className="block font-display text-[1.15rem] tabular-nums">{nf0.format(fill.proteinLeftG)}</b><span className="text-[10.5px] font-semibold text-spruce/55">g prot.</span></span>
        </span>
        <div className="min-w-0">
          <h2 id="remainder" className="font-display text-[1.15rem] font-bold leading-snug">Il te reste {nf0.format(fill.proteinLeftG)} g de protéines</h2>
          <p className="text-[13.5px] text-spruce/65">et {nf0.format(fill.kcalLeft)} kcal. Une idée pour compléter :</p>
        </div>
      </div>
      <ul className="relative -mx-4 mt-4 flex snap-x gap-2.5 overflow-x-auto px-4 pb-1 [scrollbar-width:none] sm:mx-0 sm:grid sm:grid-cols-3 sm:px-0">
        {fill.items.map((it) => {
          const n = splitFoodName(it.food.name);
          return (
            <li key={it.food.id} className="w-[min(240px,72vw)] shrink-0 snap-start sm:w-auto">
              <div className="flex h-full items-center gap-3 rounded-[20px] bg-white/90 p-2.5 pr-2 shadow-[0_1px_2px_rgba(18,55,42,.05),0_10px_24px_-18px_rgba(18,55,42,.45)]">
                <FoodTile group={it.food.group} image={it.food.imageUrl} size={40} />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[14px] font-bold">{n.title}</div>
                  <div className="truncate text-[12px] text-spruce/55">{nf1.format(it.quantity)} {unitOf(it.food)} · <b className="font-semibold text-leaf-dark">{nf0.format(it.nutrients.proteinG)} g prot.</b></div>
                </div>
                <button type="button" disabled={busy !== null} onClick={() => onAdd(it)} aria-label={`Ajouter ${it.food.name}, ${nf1.format(it.quantity)} ${unitOf(it.food)}`}
                  className="app-press grid h-10 w-10 shrink-0 place-items-center rounded-full bg-spruce text-white disabled:opacity-50">
                  {busy === `fill-${it.food.id}` ? <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white" aria-hidden /> : <Ico d={ICONS.plus} size={18} />}
                </button>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** What was taken off "Mon frigo", with an undo; at 0, offers to move it to "À racheter". */
function FridgeToast({ uses, onClose }: { uses: FridgeUse[]; onClose: () => void }) {
  const one = uses.length === 1 ? uses[0] : null;
  const finished = one && one.after === 0;
  const undo = async () => { onClose(); for (const u of uses) await fridgeApi.setQuantity(todayISO(), u.id, u.before!).catch(() => {}); };
  const out = async () => { onClose(); await fridgeApi.out(todayISO(), one!.id).catch(() => {}); };
  const btn = "rounded-full px-2.5 py-1 font-bold text-[#a6dc8c] hover:bg-white/10";
  return (
    <Toast>
      <span>
        {!one ? `Mon frigo mis à jour (${uses.length})` : finished ? `${one.name} : c'est terminé ?` : `Frigo : reste ${nf2.format(one.after!)} ${one.unit ?? ""} de ${one.name}`}
      </span>
      {finished && <button type="button" onClick={out} className={btn}>À racheter</button>}
      <button type="button" onClick={undo} className={btn}>Annuler</button>
    </Toast>
  );
}

/** Phone only: the day at a glance above the meals (the full total stays at the bottom / on the side). */
function DayStrip({ kcal, target, p, c, f }: { kcal: number; target: number; p: [number, number]; c: [number, number]; f: [number, number] }) {
  const left = Math.round(target - kcal);
  const bar = ([v, t]: [number, number], color: string, label: string) => (
    <div className="min-w-0 flex-1">
      <div className="flex flex-col items-start text-[12px]"><span className="text-spruce/60">{label}</span><b className="tabular-nums">{nf0.format(v)}<span className="font-medium text-spruce/50">/{nf0.format(t)}</span></b></div>
      <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-spruce/[0.07]"><div className="h-full rounded-full transition-[width] duration-700" style={{ width: `${Math.min(100, t > 0 ? (v / t) * 100 : 0)}%`, background: color }} /></div>
    </div>
  );
  return (
    <section aria-label="Résumé de la journée" className="iam-log-summary app-rise rounded-[24px] p-5 lg:hidden">
      <div className="flex items-baseline justify-between gap-3">
        <p className="font-display text-[1.6rem] font-bold leading-none tabular-nums">{nf0.format(Math.abs(left))}<span className="ml-1 font-sans text-[13px] font-semibold text-spruce/60">{left >= 0 ? "kcal restantes" : "kcal de plus"}</span></p>
        <p className="text-[13px] tabular-nums text-spruce/60">{nf0.format(kcal)} / {nf0.format(target)}</p>
      </div>
      <div className="mt-3 flex gap-3">{bar(p, "#cefa8c", "Protéines")}{bar(c, "#ffc180", "Glucides")}{bar(f, "#c6b2fd", "Lipides")}</div>
    </section>
  );
}

function JournalSkeleton() {
  return (
    <div role="status" aria-label="Chargement" className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
      <div className="space-y-4">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-[150px] !rounded-[24px]" />)}</div>
      <Skeleton className="h-[260px] !rounded-[24px]" />
    </div>
  );
}

const DOW = ["L", "M", "M", "J", "V", "S", "D"];

/** Week of the selected day (Monday first), with a dot on logged days. Arrows move by a week. */
function WeekStrip({ date, onPick, refresh }: { date: string; onPick: (d: string) => void; refresh: unknown }) {
  const today = todayISO();
  const dow = (fromISO(date).getDay() + 6) % 7;
  const start = addDays(date, -dow);
  const days = Array.from({ length: 7 }, (_, i) => addDays(start, i));
  const [logged, setLogged] = useState<Set<string>>(new Set());
  useEffect(() => { api.journalDays(start, addDays(start, 6)).then((l) => setLogged(new Set(l))).catch(() => {}); }, [start, refresh]);
  const month = fromISO(date).toLocaleDateString("fr-CA", { month: "long", year: "numeric" });
  const max = addDays(today, 1);
  return (
    <section aria-label="Choisir un jour" className="mb-4 rounded-[22px] bg-white p-2.5 shadow-[0_1px_2px_rgba(18,55,42,.06),0_8px_24px_-20px_rgba(18,55,42,.35)]">
      <div className="flex items-center justify-between gap-2 pb-1.5 pl-2">
        <div className="min-w-0">
          <span className="inline-block font-bold first-letter:uppercase">{month}</span>
          <span className="ml-2 inline-block text-sm text-spruce/60 first-letter:uppercase" aria-live="polite">{dayLabel(date)}</span>
        </div>
        <div className="flex items-center">
          {date !== today && <button type="button" onClick={() => onPick(today)} className="mr-1 min-h-10 rounded-full px-3 text-sm font-bold text-leaf-dark hover:bg-sprout/40">Aujourd&apos;hui</button>}
          <button type="button" onClick={() => onPick(addDays(date, -7))} aria-label="Semaine précédente" className="grid h-10 w-10 place-items-center rounded-full hover:bg-spruce/5"><Ico d={ICONS.chevL} size={18} /></button>
          <button type="button" onClick={() => onPick(addDays(date, 7) > max ? max : addDays(date, 7))} disabled={addDays(start, 7) > max} aria-label="Semaine suivante" className="grid h-10 w-10 place-items-center rounded-full hover:bg-spruce/5 disabled:opacity-30"><Ico d={ICONS.chevR} size={18} /></button>
        </div>
      </div>
      <div className="grid grid-cols-7 gap-1">
        {days.map((d, i) => {
          const sel = d === date, future = d > max, isToday = d === today;
          return (
            <button key={d} type="button" disabled={future} onClick={() => onPick(d)} aria-pressed={sel}
              aria-label={`${fromISO(d).toLocaleDateString("fr-CA", { weekday: "long", day: "numeric", month: "long" })}${logged.has(d) ? ", noté" : ""}`}
              className={`app-press flex h-16 flex-col items-center justify-center gap-0.5 rounded-2xl transition-colors disabled:opacity-35 ${sel ? "bg-spruce text-white" : isToday ? "bg-sprout-2 text-spruce" : "bg-paper text-spruce hover:bg-sprout/50"}`}>
              <span className="text-xs font-semibold opacity-75">{DOW[i]}</span>
              <span className="text-[17px] font-extrabold tabular-nums">{fromISO(d).getDate()}</span>
              <span className={`h-[5px] w-[5px] rounded-full ${logged.has(d) ? (sel ? "bg-[#a6dc8c]" : "bg-leaf") : "bg-transparent"}`} />
            </button>
          );
        })}
      </div>
    </section>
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
