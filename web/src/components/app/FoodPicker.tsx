"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { BarcodeScanner } from "./BarcodeScanner";
import { MealPhoto } from "./MealPhoto";
import { useMe } from "../MeProvider";
import { api, photoApi, type Food, type MealType, type PhotoStatus, type RecentFood } from "@/lib/api";
import { unitOf } from "@/lib/format";
import { ICONS, Ico, MEAL_LABEL, MEALS, nf0, nf1 } from "./ui";

export const GROUP = { Protein: "Protéines", Carb: "Glucides", Fat: "Lipides" } as const;

/** Search (or recent foods) → quantity → add. Lives inside a Sheet. */
export function FoodPicker({ meal: initialMeal, onAdd, onAddMany }: {
  meal: MealType; onAdd: (food: Food, quantity: number, meal: MealType) => Promise<void>;
  /** Several foods at once (meal photo). Without it, the photo button is hidden. */
  onAddMany?: (items: { food: Food; quantity: number }[], meal: MealType) => Promise<void>;
}) {
  const { me } = useMe();
  const [photo, setPhoto] = useState<PhotoStatus | null>(null);
  const [photoMode, setPhotoMode] = useState(false);
  const [q, setQ] = useState("");
  const [results, setResults] = useState<Food[] | null>(null);
  const [recent, setRecent] = useState<RecentFood[]>([]);
  const [picked, setPicked] = useState<{ food: Food; quantity: number } | null>(null);
  const [meal, setMeal] = useState(initialMeal);
  const [scanning, setScanning] = useState(false);

  useEffect(() => { api.recentFoods().then(setRecent).catch(() => {}); }, []);
  useEffect(() => { if (onAddMany && me.premium) photoApi.status().then(setPhoto).catch(() => {}); }, [onAddMany, me.premium]);
  useEffect(() => {
    if (q.trim().length < 2) { setResults(null); return; }
    const t = setTimeout(() => api.searchFoods(q).then(setResults).catch(() => setResults([])), 220);
    return () => clearTimeout(t);
  }, [q]);

  if (picked) return <QuantityStep food={picked.food} initial={picked.quantity} meal={meal} onMeal={setMeal} onBack={() => setPicked(null)} onAdd={onAdd} />;
  if (photoMode && onAddMany) return <MealPhoto meal={meal} consented={photo?.consented ?? false} onCancel={() => setPhotoMode(false)} onAddMany={onAddMany} />;
  if (scanning) return <BarcodeScanner onCancel={() => setScanning(false)} onFood={(f) => { setScanning(false); setPicked({ food: f, quantity: f.portion }); }} />;

  const list = results ?? recent.map((r) => r.food);
  return (
    <div>
      <div className="flex gap-2">
      <label className="relative block flex-1">
        <span className="sr-only">Rechercher un aliment</span>
        <Ico d={ICONS.search} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-spruce/45" />
        <input data-autofocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Poulet, riz brun, pomme…" autoComplete="off" enterKeyHint="search"
          className="h-[52px] w-full rounded-2xl border border-spruce/15 bg-white pl-12 pr-4 text-base outline-none focus:border-leaf focus:ring-4 focus:ring-leaf/15" />
      </label>
      <button type="button" onClick={() => setScanning(true)} aria-label="Scanner un code-barres" title="Scanner un code-barres"
        className="grid h-[52px] w-[52px] shrink-0 place-items-center rounded-2xl border border-spruce/15 bg-white text-spruce hover:border-leaf hover:text-leaf"><Ico d={ICONS.barcode} size={22} /></button>
      {photo?.enabled && (
        <button type="button" onClick={() => setPhotoMode(true)} aria-label="Photo du repas" title="Photo du repas"
          className="grid h-[52px] w-[52px] shrink-0 place-items-center rounded-2xl border border-spruce/15 bg-white text-spruce hover:border-leaf hover:text-leaf"><Ico d={ICONS.camera} size={22} /></button>
      )}
      </div>
      <p className="mt-4 text-xs font-semibold uppercase tracking-[0.08em] text-spruce/50">{results ? `${results.length} résultat${results.length > 1 ? "s" : ""}` : recent.length ? "Récents" : "Commence à taper pour chercher"}</p>
      {results && results.length === 0 && (
        <p className="mt-3 text-sm text-spruce/65">Aucun aliment trouvé. Essaie un autre mot (ex. « poulet » plutôt que « poitrine de poulet grillée »), ou{" "}
          <Link href={`/app/aliments?nouveau=1&nom=${encodeURIComponent(q.trim())}`} className="font-semibold text-leaf">crée « {q.trim()} » dans Mes aliments</Link>.</p>
      )}
      <ul className="mt-2 divide-y divide-spruce/[0.07]">
        {list.map((f) => {
          const last = recent.find((r) => r.food.id === f.id);
          return (
            <li key={f.id}>
              <button type="button" onClick={() => setPicked({ food: f, quantity: last?.lastQuantity ?? f.portion })}
                className="flex min-h-14 w-full items-center gap-3 py-2 text-left hover:bg-sprout/30">
                <div className="min-w-0 flex-1">
                  <div className="font-medium">{f.name}{f.mine && <span className="ml-1.5 rounded-full bg-sprout px-1.5 py-0.5 align-middle text-[11px] font-semibold text-[#235c26]">{f.recipe ? "Recette" : "Perso"}</span>}</div>
                  <div className="text-xs text-spruce/55">{nf1.format(f.portion)} {unitOf(f)} · {nf0.format(f.kcal)} kcal · {GROUP[f.group]}</div>
                </div>
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-sprout text-leaf"><Ico d={ICONS.plus} size={16} /></span>
              </button>
            </li>
          );
        })}
      </ul>
      {/* Meal choice stays visible so a search can go to any meal */}
      <MealChips value={meal} onChange={setMeal} />
      <Link href="/app/aliments" className="mt-3 inline-flex min-h-10 items-center gap-1 text-sm font-semibold text-leaf">Mes aliments et recettes<Ico d={ICONS.chevR} size={16} /></Link>
    </div>
  );
}

export function MealChips({ value, onChange }: { value: MealType; onChange: (m: MealType) => void }) {
  return (
    <fieldset className="mt-5">
      <legend className="text-xs font-semibold uppercase tracking-[0.08em] text-spruce/50">Repas</legend>
      <div className="mt-2 grid grid-cols-4 gap-1 rounded-2xl bg-spruce/[0.05] p-1">
        {MEALS.map((m) => (
          <button key={m} type="button" aria-pressed={value === m} onClick={() => onChange(m)}
            className={`min-h-10 rounded-xl text-[13px] font-semibold ${value === m ? "bg-white text-spruce shadow" : "text-spruce/60"}`}>{MEAL_LABEL[m]}</button>
        ))}
      </div>
    </fieldset>
  );
}

/** Quantity with portion shortcuts and live nutrients. Shared by "add" and "edit". */
export function QuantityStep({ food, initial, meal, onMeal, onBack, onAdd, submitLabel, onDelete, showMeal = true, deleteLabel = "Retirer du journal" }: {
  food: Food; initial: number; meal: MealType; onMeal: (m: MealType) => void; onBack?: () => void;
  onAdd: (food: Food, quantity: number, meal: MealType) => Promise<void>; submitLabel?: string; onDelete?: () => Promise<void>;
  showMeal?: boolean; deleteLabel?: string;
}) {
  const [qty, setQty] = useState(String(initial));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const n = Number(qty.replace(",", "."));
  const valid = Number.isFinite(n) && n > 0 && n <= 5000;
  const ratio = valid ? n / food.portion : 0;
  const nut = useMemo(() => ({ kcal: food.kcal * ratio, p: food.proteinG * ratio, c: food.carbG * ratio, f: food.fatG * ratio }), [food, ratio]);
  const step = food.unit === "Unit" ? 1 : food.portion / 2;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!valid || busy) return;
    setBusy(true); setError(null);
    try { await onAdd(food, Math.round(n * 100) / 100, meal); }
    catch { setError("L'enregistrement n'a pas fonctionné. Réessaie."); setBusy(false); }
  }

  return (
    <form onSubmit={submit}>
      {onBack && <button type="button" onClick={onBack} className="mb-3 inline-flex min-h-10 items-center gap-1 text-sm font-semibold text-leaf"><Ico d={ICONS.chevL} size={16} />Retour à la recherche</button>}
      <h3 className="font-display text-xl font-bold leading-snug">{food.name}</h3>
      <p className="text-sm text-spruce/60">Portion de référence : {nf1.format(food.portion)} {unitOf(food)}</p>

      <label htmlFor="qty" className="mt-5 block text-sm font-bold">Quantité ({unitOf(food)})</label>
      <div className="mt-2 flex items-center gap-2">
        <button type="button" aria-label="Diminuer" onClick={() => setQty(String(Math.max(step, Math.round((n - step) * 100) / 100)))} className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl border border-spruce/15 bg-white text-xl font-bold">−</button>
        <input id="qty" data-autofocus inputMode="decimal" value={qty} onChange={(e) => setQty(e.target.value)} aria-invalid={!valid}
          className="h-12 w-full rounded-2xl border border-spruce/15 bg-white text-center text-lg font-bold tabular-nums outline-none focus:border-leaf focus:ring-4 focus:ring-leaf/15" />
        <button type="button" aria-label="Augmenter" onClick={() => setQty(String(Math.round(((valid ? n : 0) + step) * 100) / 100))} className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl border border-spruce/15 bg-white text-xl font-bold">+</button>
      </div>
      <div className="mt-2 flex gap-2">
        {[0.5, 1, 1.5, 2].map((k) => (
          <button key={k} type="button" onClick={() => setQty(String(Math.round(food.portion * k * 100) / 100))}
            className="min-h-10 flex-1 rounded-xl bg-spruce/[0.05] text-sm font-semibold text-spruce/75 hover:bg-sprout">{k === 1 ? "1 portion" : `${nf1.format(k)}×`}</button>
        ))}
      </div>

      <div className="mt-5 grid grid-cols-4 gap-2 rounded-2xl bg-spruce p-3 text-center text-white" aria-live="polite">
        {[["kcal", nut.kcal], ["Prot.", nut.p], ["Gluc.", nut.c], ["Lip.", nut.f]].map(([l, v]) => (
          <div key={l as string}><div className="font-display text-lg font-bold tabular-nums">{nf0.format(v as number)}</div><div className="text-[11px] text-white/70">{l === "kcal" ? "kcal" : `${l} (g)`}</div></div>
        ))}
      </div>

      {showMeal && <MealChips value={meal} onChange={onMeal} />}
      {error && <p role="alert" className="mt-4 text-sm text-[#8a2a20]">{error}</p>}
      <button type="submit" disabled={!valid || busy} className="btn-primary mt-5 min-h-12 w-full justify-center disabled:opacity-50">
        {busy ? "Enregistrement…" : submitLabel ?? (meal === "Snack" ? "Ajouter aux collations" : `Ajouter au ${MEAL_LABEL[meal].toLowerCase()}`)}
      </button>
      {onDelete && (
        <button type="button" disabled={busy} onClick={async () => { setBusy(true); try { await onDelete(); } catch { setError("La suppression n'a pas fonctionné."); setBusy(false); } }}
          className="mt-2 flex min-h-12 w-full items-center justify-center gap-2 rounded-full text-sm font-semibold text-[#a3321f] hover:bg-[#fbeceb]">
          <Ico d={ICONS.trash} size={16} />{deleteLabel}
        </button>
      )}
    </form>
  );
}
