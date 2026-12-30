"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { api, fridgeApi, type Food, type FoodGroup, type GroceryGroup, type MealPlan, type MealType, type PlanApi, type PlanDay, type PlanSlot } from "@/lib/api";
import { todayISO } from "@/lib/day";
import { unitOf } from "@/lib/format";
import { GROUP, QuantityStep } from "./FoodPicker";
import { FoodTile, splitFoodName } from "./FoodVisual";
import { SwapList } from "./SwapList";
import { Card, ICONS, Ico, MacroBar, MEAL_LABEL, Sheet, Spinner, nf0, nf1 } from "./ui";

/** Meal plan editor (member or pro's client): days, typed slots, totals vs targets, copy, grocery list. */
export const DAYS = ["Lundi", "Mardi", "Mercredi", "Jeudi", "Vendredi", "Samedi", "Dimanche"];
export const GROUP_CHIP: Record<FoodGroup, string> = { Protein: "bg-[#e3f2df] text-[#235c26]", Fat: "bg-[#efe6f2] text-[#5a3b65]", Carb: "bg-[#fcefd6] text-[#7a4c0c]" };
type Target = { dayIndex: number; meal: MealType; isSnack: boolean; slot: number; group: FoodGroup; current: PlanSlot };

export function PlanEditor({ plan, setPlan, onDeleted, p, journal = true, printHref, readOnly = false, aside, initialTab = "plan", groceryTab = true, floatingTotals = true }: {
  plan: MealPlan; setPlan: (p: MealPlan) => void; onDeleted: () => void; p: PlanApi; journal?: boolean; printHref?: string; readOnly?: boolean;
  /** Replaces the name/notes card (e.g. template editor), receives the day shown. */
  aside?: (day: PlanDay) => React.ReactNode;
  /** "grocery" opens the grocery list directly (deep link /app/plans?vue=epicerie). */
  initialTab?: "plan" | "grocery";
  /** Show the "Épicerie" tab (hidden for a plan type shown to a non-Premium member). */
  groceryTab?: boolean;
  floatingTotals?: boolean;
}) {
  const [tab, setTab] = useState<"plan" | "grocery">(groceryTab ? initialTab : "plan");
  const [day, setDay] = useState(0);
  // Phones: swipe left / right on the meals to change day.
  const [touch, setTouch] = useState<{ x: number; y: number } | null>(null);
  const swipe = (e: React.TouchEvent) => {
    if (!touch || plan.kind !== "Weekly") return;
    const dx = e.changedTouches[0].clientX - touch.x, dy = e.changedTouches[0].clientY - touch.y;
    setTouch(null);
    if (Math.abs(dx) < 70 || Math.abs(dy) > Math.abs(dx) * 0.6) return;
    setDay((d) => Math.min(plan.days.length - 1, Math.max(0, d + (dx < 0 ? 1 : -1))));
  };
  const [target, setTarget] = useState<Target | null>(null);
  const [copying, setCopying] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const d = plan.days[day] ?? plan.days[0];
  const t = plan.targets;
  const weekly = plan.kind === "Weekly";

  useEffect(() => { if (!toast) return; const x = setTimeout(() => setToast(null), 3500); return () => clearTimeout(x); }, [toast]);

  async function toJournal() {
    try { const r = await p.toJournal(plan.id, d.dayIndex, todayISO()); setToast(`${r.added} aliment${r.added > 1 ? "s" : ""} ajouté${r.added > 1 ? "s" : ""} à ton journal d'aujourd'hui.`); }
    catch (e) { setToast(e instanceof Error ? e.message : "L'ajout n'a pas fonctionné."); }
  }

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div role="tablist" aria-label="Vue" className={`grid gap-1 rounded-2xl bg-white/80 p-1 shadow-[0_10px_24px_-20px_rgba(18,55,42,.6)] ${groceryTab ? "grid-cols-2" : "grid-cols-1"}`}>
          {([["plan", weekly ? "Semaine" : "Journée"], ...(groceryTab ? [["grocery", "Épicerie"]] : [])] as [("plan" | "grocery"), string][]).map(([k, l]) => (
            <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setTab(k)}
              className={`min-h-10 rounded-xl px-5 text-sm font-semibold ${tab === k ? "bg-spruce text-white" : "text-spruce/65"}`}>{l}</button>
          ))}
        </div>
        <span className="text-sm text-spruce/55">{plan.name}</span>
      </div>

      {tab === "grocery" ? <Grocery planId={plan.id} p={p} /> : (
        <>
          {weekly && (
            <div className="-mx-4 mb-4 overflow-x-auto px-4 [scrollbar-width:none] sm:mx-0 sm:px-0">
              <div role="tablist" aria-label="Jour" className="flex min-w-max gap-1.5">
                {plan.days.map((x) => (
                  <button key={x.dayIndex} type="button" role="tab" aria-selected={day === x.dayIndex} onClick={() => setDay(x.dayIndex)}
                    className={`min-h-11 rounded-xl px-3.5 text-sm font-semibold transition ${day === x.dayIndex ? "bg-leaf-dark text-white shadow" : "bg-white/80 text-spruce/70 hover:bg-white"}`}>
                    {DAYS[x.dayIndex].slice(0, 3)}<span className="ml-1 text-xs opacity-75">{nf0.format(x.totals.kcal)}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_320px] lg:items-start">
            <div className="min-w-0 space-y-4" onTouchStart={(e) => setTouch({ x: e.touches[0].clientX, y: e.touches[0].clientY })} onTouchEnd={swipe}>
              {d.meals.map((m) => (
                <Card key={m.meal} className="!p-0">
                  <div className="flex items-center justify-between px-5 pb-2 pt-4">
                    <h2 className="font-display text-lg font-bold">{MEAL_LABEL[m.meal]}</h2>
                    <span className="text-sm font-semibold tabular-nums text-spruce/70">{nf0.format(m.totals.kcal)} kcal</span>
                  </div>
                  <SlotList readOnly={readOnly} slots={m.slots} onPick={(s) => setTarget({ dayIndex: d.dayIndex, meal: m.meal, isSnack: false, slot: s.slot, group: s.group, current: s })} />
                  {(!readOnly || m.snacks.some((x) => x.food)) && <p className="border-t border-spruce/[0.06] px-5 pb-1 pt-3 text-xs font-semibold uppercase tracking-[0.08em] text-spruce/50">Collation</p>}
                  <SlotList readOnly={readOnly} slots={m.snacks} onPick={(s) => setTarget({ dayIndex: d.dayIndex, meal: m.meal, isSnack: true, slot: s.slot, group: s.group, current: s })} />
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
                  {journal && <button type="button" onClick={toJournal} className="btn-primary min-h-11 justify-center"><Ico d={ICONS.journal} size={18} />Ajouter à mon journal d&apos;aujourd&apos;hui</button>}
                  {printHref && <a href={printHref} target="_blank" rel="noopener" className="btn-primary min-h-11 justify-center"><Ico d={ICONS.print} size={18} />Exporter en PDF</a>}
                  {weekly && !readOnly && <button type="button" onClick={() => setCopying(true)} className="btn-ghost min-h-11 justify-center border-spruce/15 bg-white"><Ico d={ICONS.copy} size={18} />Copier ce jour vers…</button>}
                </div>
                {toast && <p role="status" className="mt-3 rounded-xl bg-sprout px-3 py-2 text-sm font-semibold text-[#235c26]">{toast}</p>}
              </Card>
              {aside ? aside(d) : readOnly ? (plan.notes && <Card><h2 className="font-display text-lg font-bold">Notes de ton professionnel</h2><p className="mt-2 whitespace-pre-wrap text-spruce/80">{plan.notes}</p></Card>) : <NotesCard plan={plan} onDeleted={onDeleted} p={p} />}
            </div>
          </div>
        </>
      )}

      {floatingTotals && tab === "plan" && (
        <>
          <div className="h-20 lg:hidden" aria-hidden />
          <div className="fixed inset-x-3 bottom-[calc(86px+env(safe-area-inset-bottom))] z-20 mx-auto max-w-md lg:hidden" aria-live="polite">
            <div className="flex items-center gap-3 rounded-[22px] bg-white/95 px-4 py-2.5 shadow-[0_16px_36px_-18px_rgba(18,55,42,.55)] ring-1 ring-spruce/[0.06] backdrop-blur">
              <div className="shrink-0">
                <p className="text-[11px] font-bold uppercase tracking-[0.08em] text-spruce/50">{weekly ? DAYS[d.dayIndex] : "Journée"}</p>
                <p className="font-display text-[1.15rem] font-bold leading-tight tabular-nums">{nf0.format(d.totals.kcal)}<span className="font-sans text-[12px] font-semibold text-spruce/55">{t ? ` / ${nf0.format(t.targetKcal)}` : ""} kcal</span></p>
              </div>
              {t && (
                <div className="grid min-w-0 flex-1 grid-cols-3 gap-2">
                  {([["P", d.totals.proteinG, t.proteinRefG, "#3e8e41"], ["G", d.totals.carbG, t.carbG.mid, "#e9a23b"], ["L", d.totals.fatG, t.fatG.mid, "#9b74a6"]] as const).map(([l, v, g, c]) => (
                    <div key={l} className="min-w-0">
                      <div className="flex justify-between text-[11px]"><span className="font-bold text-spruce/55">{l}</span><span className="tabular-nums text-spruce/70">{nf0.format(v)}</span></div>
                      <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-spruce/[0.08]"><div className="h-full rounded-full" style={{ width: `${Math.min(100, g > 0 ? (v / g) * 100 : 0)}%`, background: c }} /></div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </>
      )}

      <Sheet open={target !== null} onClose={() => setTarget(null)} title={target ? `${GROUP[target.group]} · ${MEAL_LABEL[target.meal]}${target.isSnack ? " (collation)" : ""}` : ""}>
        {target && <SlotPicker key={`${target.dayIndex}-${target.meal}-${target.isSnack}-${target.slot}`} target={target}
          onSave={async (food, quantity) => { setPlan(await p.setSlot(plan.id, { ...target, foodId: food.id, quantity })); setTarget(null); }}
          onClear={async () => { setPlan(await p.setSlot(plan.id, { ...target, foodId: null })); setTarget(null); }} />}
      </Sheet>

      <Sheet open={copying} onClose={() => setCopying(false)} title={`Copier ${DAYS[d.dayIndex].toLowerCase()} vers…`}>
        <CopyDays from={d.dayIndex} onCopy={async (to) => { setPlan(await p.copyDay(plan.id, d.dayIndex, to)); setCopying(false); setToast("Jour copié."); }} />
      </Sheet>
    </>
  );
}

function SlotList({ slots, onPick, readOnly = false }: { slots: PlanSlot[]; onPick: (s: PlanSlot) => void; readOnly?: boolean }) {
  return (
    <ul className="divide-y divide-spruce/[0.06] border-t border-spruce/[0.06]">
      {slots.filter((s) => !readOnly || s.food).map((s) => (
        <li key={s.slot}>
          <button type="button" disabled={readOnly} onClick={() => onPick(s)} className="flex min-h-14 w-full items-center gap-3 px-5 py-2 text-left enabled:hover:bg-sprout/25 disabled:cursor-default">
            <span className={`w-[4.6rem] shrink-0 rounded-full px-2 py-0.5 text-center text-[11px] font-semibold ${GROUP_CHIP[s.group]}`}>{GROUP[s.group]}</span>
            {s.food ? (
              <>
                <div className="min-w-0 flex-1">
                  <div className="truncate font-medium">{s.food.name}</div>
                  <div className="text-xs text-spruce/55">{nf1.format(s.quantity ?? 0)} {unitOf(s.food)}</div>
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
  const cur = target.current.food ? { food: target.current.food, quantity: target.current.quantity ?? target.current.food.portion } : null;
  const [picked, setPicked] = useState<{ food: Food; quantity: number } | null>(null);
  // A filled slot opens on its food: change the quantity, swap for an equivalent, or search another one.
  const [view, setView] = useState<"menu" | "search">(cur ? "menu" : "search");
  const [saving, setSaving] = useState(false);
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

  if (view === "menu" && cur) {
    const n = splitFoodName(cur.food.name);
    return (
      <div>
        <div className="flex items-center gap-3 rounded-[22px] bg-white p-3.5 ring-1 ring-spruce/[0.06]">
          <FoodTile group={cur.food.group} image={cur.food.imageUrl} size={46} />
          <div className="min-w-0 flex-1">
            <div className="truncate font-bold">{n.title}</div>
            <div className="truncate text-[13px] text-spruce/60">{nf1.format(cur.quantity)} {unitOf(cur.food)} · {nf0.format(target.current.nutrients?.kcal ?? 0)} kcal</div>
          </div>
          <button type="button" onClick={() => setPicked(cur)} className="app-press min-h-10 shrink-0 rounded-full bg-sprout px-3.5 text-[13px] font-bold text-leaf-dark">Quantité</button>
        </div>
        <h3 className="mt-5 flex items-center gap-1.5 font-display text-[1.05rem] font-bold"><Ico d={ICONS.swap} size={17} className="text-leaf" />Remplacer par un équivalent</h3>
        <div className="mt-2">
          <SwapList food={cur.food} quantity={cur.quantity} group={target.group} busy={saving}
            onPick={async (e) => { setSaving(true); try { await onSave(e.food, e.quantity); } finally { setSaving(false); } }} />
        </div>
        <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
          <button type="button" onClick={() => setView("search")} className="inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-leaf"><Ico d={ICONS.search} size={16} />Chercher un autre aliment</button>
          <button type="button" onClick={onClear} className="min-h-11 rounded-full px-3 text-sm font-semibold text-[#a3321f]">Vider la case</button>
        </div>
      </div>
    );
  }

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
                <div className="min-w-0 flex-1"><div className="font-medium">{f.name}</div><div className="text-xs text-spruce/55">{nf1.format(f.portion)} {unitOf(f)} · {nf0.format(f.kcal)} kcal</div></div>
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

function NotesCard({ plan, onDeleted, p }: { plan: MealPlan; onDeleted: () => void; p: PlanApi }) {
  const [notes, setNotes] = useState(plan.notes ?? "");
  const [name, setName] = useState(plan.name);
  const [saved, setSaved] = useState(false);
  const [failure, setFailure] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [armed, setArmed] = useState(false);
  useEffect(() => { if (!armed) return; const x = setTimeout(() => setArmed(false), 4000); return () => clearTimeout(x); }, [armed]);
  const save = async (x: { name?: string; notes?: string }) => { setSaved(false); setFailure(""); try { await p.update(plan.id, x); } catch { setFailure("Impossible d’enregistrer les modifications."); return; } setSaved(true); setTimeout(() => setSaved(false), 1500); };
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
        <button type="button" disabled={deleting} onClick={async () => {
          if (!armed) { setArmed(true); return; }
          setDeleting(true);
          setFailure("");
          try { await p.remove(plan.id); onDeleted(); }
          catch { setDeleting(false); setArmed(false); setFailure("Suppression impossible. Réessaie."); }
        }}
          className={`min-h-10 rounded-full px-3 text-sm font-semibold ${armed ? "bg-[#a3321f] text-white" : "text-[#a3321f]"}`}>{armed ? "Confirmer la suppression" : "Supprimer ce plan"}</button>
      </div>
      {failure && <p role="alert" className="mt-2 text-sm font-bold">{failure}</p>}
    </Card>
  );
}

function Grocery({ planId, p, toFridge = false }: { planId: string; p: PlanApi; toFridge?: boolean }) {
  const [stocked, setStocked] = useState<string | null>(null);
  // "J'ai fait l'épicerie": the checked items (or all of them) go to "Mon frigo".
  async function addToFridge(items: GroceryGroup["items"]) {
    try {
      const r = await fridgeApi.bulk(todayISO(), items.map((i) => ({ foodId: i.food.id, name: i.food.name, quantity: Math.round(i.totalQuantity), unit: unitOf(i.food), location: "Fridge" as const })));
      setStocked(`${r.added} aliment${r.added > 1 ? "s" : ""} ajouté${r.added > 1 ? "s" : ""} à ton frigo.`);
    } catch (e) { setStocked(e instanceof Error ? e.message : "L'ajout n'a pas fonctionné."); }
  }
  const [groups, setGroups] = useState<GroceryGroup[] | null>(null);
  const key = `iam-grocery-${planId}`;
  const [done, setDone] = useState<number[]>([]);
  useEffect(() => { p.grocery(planId).then(setGroups).catch(() => setGroups([])); try { setDone(JSON.parse(localStorage.getItem(key) ?? "[]")); } catch { /* storage unavailable */ } }, [planId, key, p]);
  const toggle = (id: number) => { const next = done.includes(id) ? done.filter((x) => x !== id) : [...done, id]; setDone(next); try { localStorage.setItem(key, JSON.stringify(next)); } catch { /* storage unavailable */ } };
  if (!groups) return <Spinner />;
  const empty = groups.every((g) => g.items.length === 0);
  if (empty) return <Card><p className="text-spruce/70">Ta liste d&apos;épicerie se remplit à mesure que tu ajoutes des aliments à ton plan.</p></Card>;
  const all = groups.flatMap((g) => g.items);
  const checked = all.filter((i) => done.includes(i.food.id));
  return (
    <>
    {toFridge && (
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <button type="button" onClick={() => addToFridge(checked.length ? checked : all)} className="app-press inline-flex min-h-11 items-center gap-2 rounded-full bg-sprout px-4 text-sm font-bold text-leaf-dark">
          <Ico d={ICONS.fridge} size={18} />{checked.length ? `Mettre les ${checked.length} cochés dans mon frigo` : "J'ai fait l'épicerie : tout mettre dans mon frigo"}
        </button>
        {stocked && <span role="status" className="text-sm text-spruce/70">{stocked} <Link href="/app/frigo" className="font-semibold text-leaf underline">Voir</Link></span>}
      </div>
    )}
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
                  <span className="shrink-0 text-sm tabular-nums text-spruce/60">{nf1.format(i.totalQuantity)} {unitOf(i.food)}</span>
                </label>
              </li>
            ))}
          </ul>
        </Card>
      ))}
    </div>
    </>
  );
}

