"use client";

import { useEffect, useState } from "react";
import { Check, Share2, ShoppingCart } from "lucide-react";
import { planApi, type GroceryGroup } from "@/lib/api";
import { shoppingRows } from "@/lib/groceries";
import { FoodTile } from "@/components/app/FoodVisual";
import { Spinner } from "@/components/app/ui";

const plans = planApi("/meal-plans");
const number = new Intl.NumberFormat("fr-CA", { maximumFractionDigits: 3 });
const qty = (q: number, unit: string) => number.format(q) + " " + unit.replace("(s)", q >= 2 ? "s" : "");
type Row = ReturnType<typeof shoppingRows>[number];
const group = (rows: Row[]) => [...new Set(rows.map(r => r.aisle))].map(name => ({
  name, items: rows.filter(r => r.aisle === name),
})).sort((a,b) => a.name.localeCompare(b.name, "fr"));

export function ShoppingList({ planId }: { planId: string }) {
  const [groups, setGroups] = useState<GroceryGroup[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);
  const [checked, setChecked] = useState<string[]>([]);
  const [store, setStore] = useState(false);
  const [notice, setNotice] = useState("");
  const [manual, setManual] = useState("");
  const key = "iam-grocery-" + planId;

  useEffect(() => {
    let live = true;
    setFailed(false);
    setGroups(null);
    plans.grocery(planId).then(list => {
      if (!live) return;
      const rows = shoppingRows(list);
      let saved: unknown;
      try { saved = JSON.parse(localStorage.getItem(key) ?? "[]"); } catch { /* storage unavailable */ }
      setChecked(rows.filter(r => Array.isArray(saved) &&
        (saved.includes(r.key) || saved.includes(r.food.id))).map(r => r.key));
      setGroups(list);
    }).catch(() => { if (live) setFailed(true); });
    return () => { live = false; };
  }, [key, planId, retry]);

  function remember(values: string[]) {
    setChecked(values);
    setManual("");
    try { localStorage.setItem(key, JSON.stringify(values)); } catch { /* private browsing */ }
  }

  if (failed) return <p role="alert">Liste indisponible. <button type="button" className="min-h-11 font-bold underline" onClick={() => setRetry(retry + 1)}>Réessayer</button></p>;
  if (!groups) return <Spinner />;
  const rows = shoppingRows(groups);
  if (!rows.length) return <p className="rounded-3xl bg-white p-5">Ajoute des aliments au plan pour générer ta liste d’épicerie.</p>;

  const basket = rows.filter(r => checked.includes(r.key));
  const remaining = rows.filter(r => !checked.includes(r.key));
  const sections = group(store ? remaining : rows);
  const pct = rows.length ? Math.round(100 * basket.length / rows.length) : 100;

  async function share() {
    const text = ["Ma liste d’épicerie", ...group(remaining).map(s =>
      s.name + "\n" + s.items.map(r => "• " + r.food.name + " — " + qty(r.totalQuantity, r.unit)).join("\n"))].join("\n\n");
    setNotice("");
    try {
      if (navigator.share) await navigator.share({ text });
      else { await navigator.clipboard.writeText(text); setNotice("Liste copiée. Colle-la dans ton message."); }
    } catch (e) {
      if (!(e instanceof Error && e.name === "AbortError")) setManual(text);
    }
  }

  function line(r: Row) {
    const done = checked.includes(r.key);
    return (
      <li key={r.key} className="border-t border-spruce/10">
        <label className={`flex cursor-pointer items-center gap-3 py-3 ${store ? "min-h-24" : "min-h-20"}`}>
          <FoodTile group={r.food.group} image={r.food.imageUrl} size={store ? 54 : 46} />
          <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">
            <span className={`block font-bold leading-tight ${done ? "line-through opacity-65" : ""} ${store ? "text-lg" : ""}`}>{r.food.name}</span>
            <span className="text-sm font-bold tabular-nums text-leaf-dark">{qty(r.totalQuantity, r.unit)}</span>
          </span>
          <input type="checkbox" className="peer sr-only" checked={done}
            onChange={() => { setNotice(""); remember(done ? checked.filter(k => k !== r.key) : [...checked, r.key]); }} />
          <span aria-hidden className={`grid size-9 shrink-0 place-items-center rounded-full border-2 peer-focus-visible:ring-4 peer-focus-visible:ring-leaf/50 ${done ? "border-leaf-dark bg-leaf-dark text-white" : "border-spruce/25"}`}>
            {done && <Check size={20} />}
          </span>
        </label>
      </li>
    );
  }

  return (
    <section aria-label="Liste d’épicerie" className="space-y-4">
      <div className="rounded-[28px] bg-spruce p-5 text-white sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs font-bold uppercase tracking-widest text-[#d2fc8f]">Mon épicerie</p>
            <h2 aria-live="polite" className="mt-1 font-display text-3xl font-bold">{!remaining.length ? "Panier complet" : remaining.length === 1 ? "1 article à prendre" : remaining.length + " articles à prendre"}</h2>
          </div>
          <button type="button" onClick={share} disabled={!remaining.length} className="inline-flex min-h-11 items-center gap-2 rounded-full border border-white/30 px-4 text-sm font-bold disabled:opacity-50">
            <Share2 size={17} />Partager le reste
          </button>
        </div>
        <div className="my-4 h-2 overflow-hidden rounded-full bg-white/20" role="progressbar" aria-label="Achats" aria-valuenow={pct}>
          <div className="h-full rounded-full bg-[#d2fc8f] transition-all" style={{ width: pct + "%" }} />
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm">{basket.length} / {rows.length} au panier</p>
          <button type="button" aria-pressed={store} onClick={() => setStore(!store)} className="inline-flex min-h-11 items-center gap-2 rounded-full bg-[#d2fc8f] px-4 text-sm font-bold" style={{ color: "#12372a" }}>
            <ShoppingCart size={17} />{store ? "Voir toute la liste" : "Mode magasin"}
          </button>
        </div>
      </div>
      {manual && <textarea readOnly aria-label="Liste à copier" value={manual} onFocus={e => e.target.select()} className="min-h-40 w-full rounded-xl bg-white p-3" />}
      {notice && <p role="status" className="rounded-2xl bg-sprout p-4 font-semibold">{notice}</p>}
      {!!basket.length && <div className="flex flex-wrap items-center justify-between gap-2 rounded-3xl bg-white p-4 ring-1 ring-spruce/10">
        <button type="button" onClick={() => { remember([]); setNotice(""); }} className="min-h-11 font-semibold underline">Tout décocher</button>
      </div>}
      <div className={store ? "space-y-4" : "grid items-start gap-4 md:grid-cols-2"}>
        {sections.map(s => <div key={s.name} className="min-w-0 rounded-[24px] bg-white px-4 pb-1 shadow-sm ring-1 ring-spruce/10">
          <h3 className="flex items-center justify-between gap-2 py-4 font-display text-xl font-bold">{s.name}<span className="rounded-full bg-sprout px-3 py-1 text-sm font-bold">{s.items.length}</span></h3>
          <ul>{s.items.map(line)}</ul>
        </div>)}
      </div>
      {store && !!basket.length && <details className="rounded-3xl bg-white p-4"><summary className="cursor-pointer py-2 font-bold">Au panier ({basket.length})</summary><ul>{basket.map(line)}</ul></details>}
    </section>
  );
}
