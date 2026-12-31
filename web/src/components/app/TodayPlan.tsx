"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { api, assistApi, type Equivalent, type MealDay, type MealType, type PlannedDay, type PlannedItem } from "@/lib/api";
import { todayISO } from "@/lib/day";
import { unitOf } from "@/lib/format";
import { FoodStack, FoodTile, splitFoodName } from "./FoodVisual";
import { SwapList } from "./SwapList";
import { MEAL_LABEL, Sheet, nf0 } from "./ui";

type Portion = Pick<PlannedItem, "food" | "quantity" | "nutrients" | "slot" | "isSnack"> & {
  plannedFoodId: number;
  occurrence: number;
};

// Count all slots before filtering logged items. Snacks from different meals can
// share both their slot number and food once the API groups them under Snack.
function identify(items: PlannedItem[]) {
  const counts = new Map<string, number>();
  return items.map(item => {
    const key = JSON.stringify([item.isSnack, item.slot, item.food.id]);
    const occurrence = counts.get(key) ?? 0;
    counts.set(key, occurrence + 1);
    return { ...item, plannedFoodId: item.food.id, occurrence };
  });
}

// Deterministic UUIDv8. Portion edits and substitutions still log the original
// planned slot, so retries and two devices use the same journal idempotency key.
async function plannedId(date: string, planId: string, meal: MealType, item: Portion) {
  const key = JSON.stringify(["iam:planned:v1", date, planId, meal, item.isSnack, item.slot, item.plannedFoodId, item.occurrence]);
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(key));
  const bytes = new Uint8Array(hash, 0, 16);
  bytes[6] = (bytes[6] & 15) | 128;
  bytes[8] = (bytes[8] & 63) | 128;
  const hex = Array.from(bytes, b => b.toString(16).padStart(2, "0")).join("");
  return [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20)].join("-");
}
const pending = (plan: PlannedDay | null, meal: MealType) => plan?.items.filter(i => i.meal === meal && !i.logged) ?? [];
export const signature = (items: PlannedItem[]) => JSON.stringify(items.map(i => [i.slot, i.isSnack, i.food.id, i.quantity]));

export function useTodayPlan(date: string, enabled: boolean, reload: () => Promise<unknown>) {
  const [data, setData] = useState<{ date: string; plan: PlannedDay } | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const version = useRef(0);
  const writing = useRef(false);
  const plan = data?.date === date ? data.plan : null;

  const refresh = useCallback(async () => {
    if (!enabled) return;
    const ticket = ++version.current;
    try {
      const result = await assistApi.planned(date);
      if (ticket === version.current) setData({ date, plan: result });
    } catch {
      if (ticket === version.current) setData(null);
    }
  }, [date, enabled]);

  useEffect(() => {
    const focus = () => { if (!document.hidden && !writing.current) { void refresh(); void reload(); } };
    void refresh();
    document.addEventListener("visibilitychange", focus);
    window.addEventListener("pageshow", focus);
    return () => {
      version.current++;
      document.removeEventListener("visibilitychange", focus);
      window.removeEventListener("pageshow", focus);
    };
  }, [refresh, reload]);

  async function log(meal: MealType, portions: Portion[]) {
    if (!plan?.planId || writing.current || !portions.length) return;
    writing.current = true;
    setBusy(true);
    setNotice("");
    let added = 0;
    try {
      // The journal can change in another tab while a portion sheet is open.
      const latest = await assistApi.planned(date);
      if (date !== todayISO() || latest.planId !== plan.planId || signature(pending(latest, meal)) !== signature(pending(plan, meal))) {
        setNotice("Ton plan ou ton journal a changé. Vérifie les aliments avant de continuer.");
        return;
      }
      for (const item of portions) {
        const clientId = await plannedId(date, plan.planId, meal, item);
        const entry = await api.addEntry({ date, meal, foodId: item.food.id, quantity: item.quantity }, clientId);
        added++;
        if (entry.pending) {
          setNotice("Ajout en attente de synchronisation. Vérifie ton journal avant de poursuivre.");
          return;
        }
      }
      setNotice(MEAL_LABEL[meal] + " · Ajouté au journal.");
    } catch {
      setNotice(added ? "Ajout partiel. Vérifie les aliments restants dans le journal." : "Ajout non confirmé. Vérifie ton journal avant de réessayer.");
    } finally {
      // A meal may have been only partly saved. Always re-read both sources.
      await Promise.all([refresh(), reload()]);
      writing.current = false;
      setBusy(false);
    }
  }
  return { plan, busy, notice, refresh, log };
}

export type TodayPlan = ReturnType<typeof useTodayPlan>;

export function PlannedMeal({ day, items, next, actions }: {
  day: MealDay; items: PlannedItem[]; next: boolean; actions: TodayPlan;
}) {
  const [editing, setEditing] = useState(false);
  const close = useCallback(() => setEditing(false), []);
  const label = MEAL_LABEL[day.meal];
  const remaining = identify(items).filter(i => !i.logged);
  const partial = remaining.length < items.length;
  const totals = remaining.reduce((n, i) => ({
    kcal: n.kcal + i.nutrients.kcal, p: n.p + i.nutrients.proteinG,
    c: n.c + i.nutrients.carbG, f: n.f + i.nutrients.fatG,
  }), { kcal: 0, p: 0, c: 0, f: 0 });
  const submit = (portions: Portion[]) => { close(); void actions.log(day.meal, portions); };
  return (
    <li id={`plan-${day.meal}`} data-next={next ? "" : undefined}
      className={`col-span-2 flex min-w-0 scroll-mt-24 md:col-span-1 flex-col rounded-[24px] p-4 ring-1 ring-spruce/10 ${next ? "bg-spruce text-white" : "bg-white"}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-display text-xl font-bold">{label}</h3>
        <span className={`text-xs font-bold ${next ? "text-[#d2fc8f]" : "text-leaf-dark"}`}>{partial ? "Reste à noter" : next ? "À venir" : "Prévu"}</span>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <FoodStack size={40} foods={remaining.map(i => i.food)} />
        <span className="text-sm font-bold">{nf0.format(totals.kcal)} kcal prévues</span>
      </div>
      <p className="mt-3 text-sm font-semibold [overflow-wrap:anywhere]">{remaining.map(i => splitFoodName(i.food.name).title).join(" · ")}</p>
      <p className="mt-1 text-xs leading-relaxed opacity-85">Protéines {nf0.format(totals.p)} g · Glucides {nf0.format(totals.c)} g · Lipides {nf0.format(totals.f)} g</p>
      {!!day.entries.length && <p className="mt-2 text-sm font-bold">Déjà noté · {nf0.format(day.totals.kcal)} kcal</p>}
      <div className="mt-auto pt-4">
        <button type="button" disabled={actions.busy} onClick={() => submit(remaining)}
          // Inline colour: the dark theme turns the class text-[#12372a] into a light text, invisible on lime.
          style={next ? { color: "#12372a" } : undefined}
          className={`min-h-11 w-full rounded-full px-2 text-sm font-bold disabled:opacity-60 ${next ? "bg-[#d2fc8f]" : "bg-spruce text-white"}`}>
          {partial ? "Noter le reste" : "J’ai mangé ça"}
        </button>
        <button type="button" disabled={actions.busy} onClick={() => setEditing(true)} className="min-h-11 w-full text-sm font-bold underline underline-offset-4">Modifier ou remplacer</button>
        <Link href={`/app/journal?repas=${day.meal}&ajouter=1`} className="flex min-h-11 items-center justify-center text-sm">+ Ajouter un aliment</Link>
      </div>
      <Sheet open={editing} onClose={close} title={label}>
        {editing && <Portions items={remaining} submit={submit} />}
      </Sheet>
    </li>
  );
}

function Portions({ items, submit }: { items: (PlannedItem & Portion)[]; submit: (list: Portion[]) => void }) {
  const [foods, setFoods] = useState<Portion[]>(items);
  const [values, setValues] = useState(items.map(i => String(i.quantity)));
  const [swap, setSwap] = useState<number | null>(null);
  const amounts = values.map(v => /^\d+([.,]\d+)?$/.test(v.trim()) ? Number(v.replace(",", ".")) : NaN);
  const valid = amounts.every(n => Number.isFinite(n) && n >= 0) && amounts.some(n => n > 0);

  function replace(index: number, food: Equivalent) {
    setFoods(foods.map((f, i) => i === index ? { ...f, ...food } : f));
    setValues(values.map((v, i) => i === index ? String(food.quantity) : v));
    setSwap(null);
  }
  if (swap !== null) return <>
    <button type="button" onClick={() => setSwap(null)} className="mb-2 min-h-11 font-bold">← Retour aux portions</button>
    <SwapList food={foods[swap].food} quantity={amounts[swap]} group={items[swap].slotGroup} onPick={e => replace(swap, e)} />
  </>;
  return <>
    <p className="mb-3 text-sm">Ajuste ce repas pour aujourd’hui. Mets 0 pour laisser un aliment à noter plus tard. Ton plan reste intact.</p>
    {foods.map(({ food }, index) => (
      <div key={index} className="mb-3 flex items-center gap-3 rounded-2xl bg-sprout p-3">
        <FoodTile group={food.group} image={food.imageUrl} />
        <div className="min-w-0 flex-1">
          <p className="font-semibold [overflow-wrap:anywhere]">{food.name}</p>
          <label className="mt-1 flex flex-wrap items-center gap-2 text-sm">
            <input aria-label={`Quantité de ${food.name}`} inputMode="decimal" value={values[index]}
              onChange={e => setValues(values.map((v, i) => i === index ? e.target.value : v))}
              className="min-h-11 w-24 rounded-xl bg-white px-3 text-base text-spruce" />{unitOf(food)}
          </label>
          <button type="button" disabled={!Number.isFinite(amounts[index]) || amounts[index] <= 0} onClick={() => setSwap(index)} className="min-h-11 font-bold text-leaf-dark underline">Remplacer</button>
        </div>
      </div>
    ))}
    <button type="button" disabled={!valid} onClick={() => submit(foods.flatMap((f, i) => amounts[i] > 0 ? [{ ...f, quantity: amounts[i] }] : []))}
      className="btn-primary min-h-12 w-full justify-center">Ajouter au journal</button>
  </>;
}
