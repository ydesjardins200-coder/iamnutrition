"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { GROUP, QuantityStep } from "@/components/app/FoodPicker";
import { Card, ErrorNote, ICONS, Ico, MacroBar, MEAL_LABEL, PageHead, Sheet, Spinner, nf0, nf1 } from "@/components/app/ui";
import { Welcome } from "@/components/app/Welcome";
import { useMe } from "@/components/MeProvider";
import { api, ApiError, type Food, type FoodGroup, type GroceryGroup, type MealPlan, type MealType, type PlanKind, type PlanSlot, type PlanSummary } from "@/lib/api";
import { todayISO } from "@/lib/day";
import { unitLabel } from "@/lib/format";

const DAYS = ["Lundi", "Mardi", "Mercredi", "Jeudi", "Vendredi", "Samedi", "Dimanche"];
const GROUP_CHIP: Record<FoodGroup, string> = { Protein: "bg-[#e3f2df] text-[#235c26]", Fat: "bg-[#efe6f2] text-[#5a3b65]", Carb: "bg-[#fcefd6] text-[#7a4c0c]" };
type Target = { dayIndex: number; meal: MealType; isSnack: boolean; slot: number; group: FoodGroup; current: PlanSlot };

export default function PlansPage() {
  const { me } = useMe();
  const [plans, setPlans] = useState<PlanSummary[] | null>(null);
  const [plan, setPlan] = useState<MealPlan | null>(null);
  const [locked, setLocked] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const open = useCallback((id: string) => api.plan(id).then(setPlan).catch(() => setError("Impossible d'ouvrir ce plan.")), []);
  useEffect(() => {
    if (!me.hasProfile) return;
    api.plans().then((l) => { setPlans(l); if (l[0]) open(l[0].id); })
      .catch((e) => (e instanceof ApiError && e.status === 403 ? setLocked(true) : setError("Impossible de charger tes plans.")));
  }, [me.hasProfile, open]);

  if (!me.hasProfile) return <Welcome />;
  if (locked) return <Upsell />;
  if (error) return <ErrorNote>{error}</ErrorNote>;
  if (!plans) return <Spinner />;

  async function create(kind: PlanKind) {
    try {
      const p = await api.createPlan(kind);
      setPlans(await api.plans());
      setPlan(p);
    } catch (e) { setError(e instanceof Error ? e.message : "La création n'a pas fonctionné."); }
  }

  if (plans.length === 0) return (
    <>
      <PageHead title="Plans de repas" />
      <Card className="mx-auto max-w-2xl text-center">
        <span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-sprout text-leaf"><Ico d={ICONS.planMeal} size={26} /></span>
        <h2 className="mt-4 font-display text-2xl font-bold">Bâtis ton premier plan</h2>
        <p className="mx-auto mt-2 max-w-md text-spruce/70">Chaque repas a ses cases : 2 protéines, 1 lipide et 3 glucides, plus une collation. Les totaux se comparent à tes cibles pendant que tu remplis.</p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <button type="button" onClick={() => create("Weekly")} className="btn-primary min-h-12 !px-6">Plan de la semaine</button>
          <button type="button" onClick={() => create("SingleDay")} className="btn-ghost min-h-12 border-spruce/15 bg-white !px-6">Plan d&apos;une journée</button>
        </div>
      </Card>
    </>
  );

  return (
    <>
      <PageHead title="Plans de repas" action={
        <div className="flex flex-wrap items-center gap-2">
          {plans.length > 1 && (
            <label className="text-sm"><span className="sr-only">Choisir un plan</span>
              <select value={plan?.id ?? ""} onChange={(e) => open(e.target.value)} className="h-11 rounded-xl border border-spruce/15 bg-white px-3 font-semibold">
                {plans.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
            </label>
          )}
          <button type="button" onClick={() => create("Weekly")} className="btn-ghost min-h-11 border-spruce/15 bg-white !px-4"><Ico d={ICONS.plus} size={18} />Nouveau plan</button>
        </div>
      } />
      {!plan ? <Spinner /> : <PlanEditor key={plan.id} plan={plan} setPlan={setPlan} onDeleted={async () => { const l = await api.plans(); setPlans(l); setPlan(null); if (l[0]) open(l[0].id); }} />}
    </>
  );
}

function PlanEditor({ plan, setPlan, onDeleted }: { plan: MealPlan; setPlan: (p: MealPlan) => void; onDeleted: () => void }) {
  const [tab, setTab] = useState<"plan" | "grocery">("plan");
  const [day, setDay] = useState(0);
  const [target, setTarget] = useState<Target | null>(null);
  const [copying, setCopying] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const d = plan.days[day] ?? plan.days[0];
  const t = plan.targets;
  const weekly = plan.kind === "Weekly";

  useEffect(() => { if (!toast) return; const x = setTimeout(() => setToast(null), 3500); return () => clearTimeout(x); }, [toast]);

  async function toJournal() {
    try { const r = await api.planToJournal(plan.id, d.dayIndex, todayISO()); setToast(`${r.added} aliment${r.added > 1 ? "s" : ""} ajouté${r.added > 1 ? "s" : ""} à ton journal d'aujourd'hui.`); }
    catch (e) { setToast(e instanceof Error ? e.message : "L'ajout n'a pas fonctionné."); }
  }

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div role="tablist" aria-label="Vue" className="grid grid-cols-2 gap-1 rounded-2xl bg-white/80 p-1 shadow-[0_10px_24px_-20px_rgba(18,55,42,.6)]">
          {([["plan", weekly ? "Semaine" : "Journée"], ["grocery", "Épicerie"]] as const).map(([k, l]) => (
            <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setTab(k)}
              className={`min-h-10 rounded-xl px-5 text-sm font-semibold ${tab === k ? "bg-spruce text-white" : "text-spruce/65"}`}>{l}</button>
          ))}
        </div>
        <span className="text-sm text-spruce/55">{plan.name}</span>
      </div>

      {tab === "grocery" ? <Grocery planId={plan.id} /> : (
        <>
          {weekly && (
            <div className="-mx-4 mb-4 overflow-x-auto px-4 [scrollbar-width:none] sm:mx-0 sm:px-0">
              <div role="tablist" aria-label="Jour" className="flex min-w-max gap-1.5">
                {plan.days.map((x) => (
                  <button key={x.dayIndex} type="button" role="tab" aria-selected={day === x.dayIndex} onClick={() => setDay(x.dayIndex)}
                    className={`min-h-11 rounded-xl px-3.5 text-sm font-semibold transition ${day === x.dayIndex ? "bg-leaf text-white shadow" : "bg-white/80 text-spruce/70 hover:bg-white"}`}>
                    {DAYS[x.dayIndex].slice(0, 3)}<span className="ml-1 text-xs opacity-75">{nf0.format(x.totals.kcal)}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="grid gap-4 lg:grid-cols-[1fr_320px] lg:items-start">
            <div className="space-y-4">
              {d.meals.map((m) => (
                <Card key={m.meal} className="!p-0">
                  <div className="flex items-center justify-between px-5 pb-2 pt-4">
                    <h2 className="font-display text-lg font-bold">{MEAL_LABEL[m.meal]}</h2>
                    <span className="text-sm font-semibold tabular-nums text-spruce/70">{nf0.format(m.totals.kcal)} kcal</span>
                  </div>
                  <SlotList slots={m.slots} onPick={(s) => setTarget({ dayIndex: d.dayIndex, meal: m.meal, isSnack: false, slot: s.slot, group: s.group, current: s })} />
                  <p className="border-t border-spruce/[0.06] px-5 pb-1 pt-3 text-xs font-semibold uppercase tracking-[0.08em] text-spruce/50">Collation</p>
                  <SlotList slots={m.snacks} onPick={(s) => setTarget({ dayIndex: d.dayIndex, meal: m.meal, isSnack: true, slot: s.slot, group: s.group, current: s })} />
                </Card>
              ))}
            </div>

            <div className="space-y-4 lg:sticky lg:top-8">
              <Card>
                <h2 className="font-display text-lg font-bold">{weekly ? DAYS[d.dayIndex] : "Total de la journée"}</h2>
                <div className="mt-2 flex items-baseline gap-1.5">
                  <span className="font-display text-4xl font-bold tabular-nums" aria-live="polite">{nf0.format(d.totals.kcal)}</span>
                  <span className="text-spruce/60">{t ? `/ ${nf0.format(t.targetKcal)} kcal` : "kcal"}</span>
                </div>
                {t && (
                  <div className="mt-4 space-y-3">
                    <MacroBar label="Protéines" value={d.totals.proteinG} target={t.proteinRefG} color="#3e8e41" />
                    <MacroBar label="Glucides" value={d.totals.carbG} target={t.carbG.mid} color="#e9a23b" />
                    <MacroBar label="Lipides" value={d.totals.fatG} target={t.fatG.mid} color="#7d5a86" />
                  </div>
                )}
                <div className="mt-5 grid gap-2">
                  <button type="button" onClick={toJournal} className="btn-primary min-h-11 justify-center"><Ico d={ICONS.journal} size={18} />Ajouter à mon journal d&apos;aujourd&apos;hui</button>
                  {weekly && <button type="button" onClick={() => setCopying(true)} className="btn-ghost min-h-11 justify-center border-spruce/15 bg-white"><Ico d={ICONS.copy} size={18} />Copier ce jour vers…</button>}
                </div>
                {toast && <p role="status" className="mt-3 rounded-xl bg-sprout px-3 py-2 text-sm font-semibold text-[#235c26]">{toast}</p>}
              </Card>
              <NotesCard plan={plan} onDeleted={onDeleted} />
            </div>
          </div>
        </>
      )}

      <Sheet open={target !== null} onClose={() => setTarget(null)} title={target ? `${GROUP[target.group]} · ${MEAL_LABEL[target.meal]}${target.isSnack ? " (collation)" : ""}` : ""}>
        {target && <SlotPicker key={`${target.dayIndex}-${target.meal}-${target.isSnack}-${target.slot}`} target={target}
          onSave={async (food, quantity) => { setPlan(await api.setSlot(plan.id, { ...target, foodId: food.id, quantity })); setTarget(null); }}
          onClear={async () => { setPlan(await api.setSlot(plan.id, { ...target, foodId: null })); setTarget(null); }} />}
      </Sheet>

      <Sheet open={copying} onClose={() => setCopying(false)} title={`Copier ${DAYS[d.dayIndex].toLowerCase()} vers…`}>
        <CopyDays from={d.dayIndex} onCopy={async (to) => { setPlan(await api.copyDay(plan.id, d.dayIndex, to)); setCopying(false); setToast("Jour copié."); }} />
      </Sheet>
    </>
  );
}

function SlotList({ slots, onPick }: { slots: PlanSlot[]; onPick: (s: PlanSlot) => void }) {
  return (
    <ul className="divide-y divide-spruce/[0.06] border-t border-spruce/[0.06]">
      {slots.map((s) => (
        <li key={s.slot}>
          <button type="button" onClick={() => onPick(s)} className="flex min-h-14 w-full items-center gap-3 px-5 py-2 text-left hover:bg-sprout/25">
            <span className={`w-[4.6rem] shrink-0 rounded-full px-2 py-0.5 text-center text-[11px] font-semibold ${GROUP_CHIP[s.group]}`}>{GROUP[s.group]}</span>
            {s.food ? (
              <>
                <div className="min-w-0 flex-1">
                  <div className="truncate font-medium">{s.food.name}</div>
                  <div className="text-xs text-spruce/55">{nf1.format(s.quantity ?? 0)} {unitLabel[s.food.unit]}</div>
                </div>
                <span className="text-sm font-semibold tabular-nums">{nf0.format(s.nutrients?.kcal ?? 0)}</span>
              </>
            ) : <span className="flex-1 text-sm font-medium text-leaf">Choisir un aliment</span>}
          </button>
        </li>
      ))}
    </ul>
  );
}

/** Search restricted to the slot's group, then quantity. */
function SlotPicker({ target, onSave, onClear }: { target: Target; onSave: (f: Food, q: number) => Promise<void>; onClear: () => Promise<void> }) {
  const [q, setQ] = useState("");
  const [list, setList] = useState<Food[] | null>(null);
  const [picked, setPicked] = useState<{ food: Food; quantity: number } | null>(target.current.food ? { food: target.current.food, quantity: target.current.quantity ?? target.current.food.portion } : null);
  const [, setMeal] = useState<MealType>(target.meal);

  useEffect(() => {
    const term = q.trim();
    const x = setTimeout(() => api.searchFoods(term, target.group).then(setList).catch(() => setList([])), term ? 220 : 0);
    return () => clearTimeout(x);
  }, [q, target.group]);

  if (picked) return (
    <QuantityStep food={picked.food} initial={picked.quantity} meal={target.meal} onMeal={setMeal} showMeal={false}
      onBack={() => setPicked(null)} submitLabel="Enregistrer dans le plan"
      onAdd={async (f, qty) => onSave(f, qty)}
      onDelete={target.current.food ? onClear : undefined} deleteLabel="Vider la case" />
  );

  return (
    <div>
      <label className="relative block">
        <span className="sr-only">Rechercher un aliment</span>
        <Ico d={ICONS.search} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-spruce/45" />
        <input data-autofocus value={q} onChange={(e) => setQ(e.target.value)} placeholder={`Rechercher dans ${GROUP[target.group].toLowerCase()}…`} autoComplete="off"
          className="h-[52px] w-full rounded-2xl border border-spruce/15 bg-white pl-12 pr-4 text-base outline-none focus:border-leaf focus:ring-4 focus:ring-leaf/15" />
      </label>
      {!list ? <Spinner /> : list.length === 0 ? <p className="mt-4 text-sm text-spruce/65">Aucun aliment trouvé dans ce groupe.</p> : (
        <ul className="mt-3 divide-y divide-spruce/[0.07]">
          {list.map((f) => (
            <li key={f.id}>
              <button type="button" onClick={() => setPicked({ food: f, quantity: f.portion })} className="flex min-h-14 w-full items-center gap-3 py-2 text-left hover:bg-sprout/30">
                <div className="min-w-0 flex-1"><div className="font-medium">{f.name}</div><div className="text-xs text-spruce/55">{nf1.format(f.portion)} {unitLabel[f.unit]} · {nf0.format(f.kcal)} kcal</div></div>
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-sprout text-leaf"><Ico d={ICONS.plus} size={16} /></span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function CopyDays({ from, onCopy }: { from: number; onCopy: (to: number[]) => Promise<void> }) {
  const [sel, setSel] = useState<number[]>([]);
  const [busy, setBusy] = useState(false);
  return (
    <div>
      <p className="text-sm text-spruce/70">Le contenu des jours choisis sera remplacé.</p>
      <div className="mt-4 grid grid-cols-2 gap-2">
        {DAYS.map((name, i) => i === from ? null : (
          <label key={i} className={`flex min-h-12 items-center gap-3 rounded-2xl border px-4 ${sel.includes(i) ? "border-leaf/40 bg-sprout/60" : "border-spruce/10 bg-white"}`}>
            <input type="checkbox" checked={sel.includes(i)} onChange={(e) => setSel(e.target.checked ? [...sel, i] : sel.filter((x) => x !== i))} className="h-5 w-5 accent-[#3e8e41]" />
            <span className="font-medium">{name}</span>
          </label>
        ))}
      </div>
      <button type="button" onClick={() => setSel(DAYS.map((_, i) => i).filter((i) => i !== from))} className="mt-3 text-sm font-semibold text-leaf">Tous les autres jours</button>
      <button type="button" disabled={sel.length === 0 || busy} onClick={async () => { setBusy(true); await onCopy(sel); }} className="btn-primary mt-5 min-h-12 w-full justify-center disabled:opacity-50">
        {busy ? "Copie…" : `Copier vers ${sel.length} jour${sel.length > 1 ? "s" : ""}`}
      </button>
    </div>
  );
}

function NotesCard({ plan, onDeleted }: { plan: MealPlan; onDeleted: () => void }) {
  const [notes, setNotes] = useState(plan.notes ?? "");
  const [name, setName] = useState(plan.name);
  const [saved, setSaved] = useState(false);
  const [armed, setArmed] = useState(false);
  useEffect(() => { if (!armed) return; const x = setTimeout(() => setArmed(false), 4000); return () => clearTimeout(x); }, [armed]);
  const save = async (p: { name?: string; notes?: string }) => { await api.updatePlan(plan.id, p).catch(() => {}); setSaved(true); setTimeout(() => setSaved(false), 1500); };
  return (
    <Card>
      <label className="block text-sm font-bold">Nom du plan
        <input value={name} maxLength={150} onChange={(e) => setName(e.target.value)} onBlur={() => name.trim() && name !== plan.name && save({ name: name.trim() })}
          className="mt-1.5 h-11 w-full rounded-xl border border-spruce/15 bg-white px-3 text-base outline-none focus:border-leaf" />
      </label>
      <label className="mt-3 block text-sm font-bold">Notes
        <textarea value={notes} maxLength={4000} rows={3} onChange={(e) => setNotes(e.target.value)} onBlur={() => notes !== (plan.notes ?? "") && save({ notes })}
          placeholder="Préparation, substitutions, rappels…" className="mt-1.5 w-full rounded-xl border border-spruce/15 bg-white p-3 text-base outline-none focus:border-leaf" />
      </label>
      <div className="mt-2 flex items-center justify-between">
        <span className="text-xs text-spruce/50" role="status">{saved ? "Enregistré" : ""}</span>
        <button type="button" onClick={async () => { if (!armed) { setArmed(true); return; } await api.deletePlan(plan.id).catch(() => {}); onDeleted(); }}
          className={`min-h-10 rounded-full px-3 text-sm font-semibold ${armed ? "bg-[#a3321f] text-white" : "text-[#a3321f]"}`}>{armed ? "Confirmer la suppression" : "Supprimer ce plan"}</button>
      </div>
    </Card>
  );
}

function Grocery({ planId }: { planId: string }) {
  const [groups, setGroups] = useState<GroceryGroup[] | null>(null);
  const key = `iam-grocery-${planId}`;
  const [done, setDone] = useState<number[]>([]);
  useEffect(() => { api.grocery(planId).then(setGroups).catch(() => setGroups([])); try { setDone(JSON.parse(localStorage.getItem(key) ?? "[]")); } catch { /* storage unavailable */ } }, [planId, key]);
  const toggle = (id: number) => { const next = done.includes(id) ? done.filter((x) => x !== id) : [...done, id]; setDone(next); try { localStorage.setItem(key, JSON.stringify(next)); } catch { /* storage unavailable */ } };
  if (!groups) return <Spinner />;
  const empty = groups.every((g) => g.items.length === 0);
  if (empty) return <Card><p className="text-spruce/70">Ta liste d&apos;épicerie se remplit à mesure que tu ajoutes des aliments à ton plan.</p></Card>;
  return (
    <div className="grid gap-4 md:grid-cols-3">
      {groups.filter((g) => g.items.length).map((g) => (
        <Card key={g.group}>
          <h2 className="flex items-center gap-2 font-display text-lg font-bold"><span className={`h-2.5 w-2.5 rounded-full ${g.group === "Protein" ? "bg-leaf" : g.group === "Fat" ? "bg-[#7d5a86]" : "bg-[#e9a23b]"}`} />{GROUP[g.group]}</h2>
          <ul className="mt-3 space-y-1.5">
            {g.items.map((i) => (
              <li key={i.food.id}>
                <label className="flex min-h-11 cursor-pointer items-center gap-3">
                  <input type="checkbox" checked={done.includes(i.food.id)} onChange={() => toggle(i.food.id)} className="h-5 w-5 shrink-0 accent-[#3e8e41]" />
                  <span className={`min-w-0 flex-1 ${done.includes(i.food.id) ? "text-spruce/40 line-through" : ""}`}>{i.food.name}</span>
                  <span className="shrink-0 text-sm tabular-nums text-spruce/60">{nf1.format(i.totalQuantity)} {unitLabel[i.food.unit]}</span>
                </label>
              </li>
            ))}
          </ul>
        </Card>
      ))}
    </div>
  );
}

function Upsell() {
  return (
    <>
      <PageHead title="Plans de repas" />
      <Card className="mx-auto max-w-2xl">
        <span className="inline-flex rounded-full bg-[#fcefd6] px-3 py-1 text-sm font-semibold text-[#7a4c0c]">Premium</span>
        <h2 className="mt-3 font-display text-2xl font-bold">Planifie ta semaine selon tes cibles</h2>
        <ul className="mt-4 space-y-2 text-spruce/80">
          {["Une semaine ou une journée, repas par repas", "Des cases par groupe d'aliments : protéines, lipides, glucides", "Totaux comparés à tes cibles en direct", "Liste d'épicerie générée à partir du plan", "Un jour du plan ajouté à ton journal en un geste"].map((x) => (
            <li key={x} className="flex gap-2"><Ico d={ICONS.check} size={18} className="mt-0.5 shrink-0 text-leaf" />{x}</li>
          ))}
        </ul>
        <Link href="/app/abonnement" className="btn-primary mt-6 min-h-12 !px-6">Voir les forfaits Premium</Link>
      </Card>
    </>
  );
}
