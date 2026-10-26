"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useMemo, useState } from "react";
import { GROUP } from "@/components/app/FoodPicker";
import { Card, ErrorNote, ICONS, Ico, PageHead, Spinner, nf0, nf1 } from "@/components/app/ui";
import { api, myFoodsApi, type Food } from "@/lib/api";
import { unitOf } from "@/lib/format";

type Row = { food: Food; qty: string };
const per = (f: Food, q: number) => (f.portion > 0 && q > 0 ? q / f.portion : 0);

/** Recipe builder: ingredients and portions; values per portion computed as you go. */
function RecipeEditor() {
  const params = useSearchParams();
  const router = useRouter();
  const id = Number(params.get("id")) || null;
  const [name, setName] = useState("");
  const [servings, setServings] = useState("4");
  const [rows, setRows] = useState<Row[]>([]);
  const [loaded, setLoaded] = useState(!id);
  const [q, setQ] = useState("");
  const [results, setResults] = useState<Food[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!id) return;
    myFoodsApi.recipe(id).then((r) => { setName(r.food.name); setServings(String(r.servings)); setRows(r.ingredients.map((i) => ({ food: i.food, qty: String(i.quantity) }))); setLoaded(true); })
      .catch(() => setError("Recette introuvable."));
  }, [id]);
  useEffect(() => {
    if (q.trim().length < 2) { setResults(null); return; }
    const t = setTimeout(() => api.searchFoods(q).then((l) => setResults(l.filter((f) => !f.recipe))).catch(() => setResults([])), 220);
    return () => clearTimeout(t);
  }, [q]);

  const n = Math.max(1, Number(servings.replace(",", ".")) || 1);
  const total = useMemo(() => rows.reduce((a, r) => {
    const k = per(r.food, Number(r.qty.replace(",", ".")));
    return { kcal: a.kcal + r.food.kcal * k, p: a.p + r.food.proteinG * k, c: a.c + r.food.carbG * k, f: a.f + r.food.fatG * k };
  }, { kcal: 0, p: 0, c: 0, f: 0 }), [rows]);

  if (!loaded) return error ? <ErrorNote>{error}</ErrorNote> : <Spinner />;
  return (
    <>
      <Link href="/app/aliments?onglet=recettes" className="mb-3 inline-flex min-h-10 items-center gap-1 text-sm font-semibold text-leaf"><Ico d={ICONS.chevL} size={16} />Mes recettes</Link>
      <PageHead title={id ? "Modifier la recette" : "Nouvelle recette"} />
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_320px] lg:items-start">
        <div className="space-y-4">
          <Card>
            <div className="grid gap-3 sm:grid-cols-[1fr_160px]">
              <label className="block text-sm font-bold">Nom de la recette<input required maxLength={120} value={name} onChange={(e) => setName(e.target.value)} placeholder="Ex. Lasagne de Julie"
                className="mt-1.5 h-11 w-full rounded-xl border border-spruce/15 bg-white px-3 text-base outline-none focus:border-leaf" /></label>
              <label className="block text-sm font-bold">Nombre de portions<input inputMode="numeric" value={servings} onChange={(e) => setServings(e.target.value)}
                className="mt-1.5 h-11 w-full rounded-xl border border-spruce/15 bg-white px-3 text-base outline-none focus:border-leaf" /></label>
            </div>
          </Card>

          <Card className="!p-0">
            <h2 className="px-5 pt-4 font-display text-lg font-bold">Ingrédients</h2>
            {rows.length === 0 && <p className="px-5 pt-2 text-sm text-spruce/65">Cherche et ajoute chaque ingrédient avec sa quantité pour toute la recette.</p>}
            <ul className="mt-2 divide-y divide-spruce/[0.07] border-t border-spruce/[0.06]">
              {rows.map((r, i) => (
                <li key={`${r.food.id}-${i}`} className="flex items-center gap-3 px-5 py-2.5">
                  <div className="min-w-0 flex-1"><div className="truncate font-medium">{r.food.name}</div><div className="text-xs text-spruce/55">{nf0.format(r.food.kcal * per(r.food, Number(r.qty.replace(",", "."))))} kcal</div></div>
                  <label className="flex items-center gap-1.5 text-sm text-spruce/70"><span className="sr-only">Quantité de {r.food.name}</span>
                    <input inputMode="decimal" value={r.qty} onChange={(e) => setRows(rows.map((x, k) => (k === i ? { ...x, qty: e.target.value } : x)))}
                      className="h-10 w-20 rounded-xl border border-spruce/15 bg-white px-2 text-right text-base" />{unitOf(r.food)}
                  </label>
                  <button type="button" aria-label={`Retirer ${r.food.name}`} onClick={() => setRows(rows.filter((_, k) => k !== i))} className="grid h-10 w-10 place-items-center rounded-full text-spruce/55 hover:text-[#a3321f]"><Ico d={ICONS.trash} size={18} /></button>
                </li>
              ))}
            </ul>
            <div className="border-t border-spruce/[0.06] p-4">
              <label className="relative block"><span className="sr-only">Ajouter un ingrédient</span>
                <Ico d={ICONS.search} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-spruce/45" />
                <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Ajouter un ingrédient…" autoComplete="off"
                  className="h-12 w-full rounded-2xl border border-spruce/15 bg-white pl-12 pr-4 text-base outline-none focus:border-leaf focus:ring-4 focus:ring-leaf/15" />
              </label>
              {results && (
                <ul className="mt-2 max-h-72 divide-y divide-spruce/[0.07] overflow-y-auto">
                  {results.length === 0 && <li className="py-3 text-sm text-spruce/65">Aucun résultat. <Link href={`/app/aliments?nouveau=1&nom=${encodeURIComponent(q)}`} className="font-semibold text-leaf">Créer cet aliment</Link></li>}
                  {results.map((f) => (
                    <li key={f.id}>
                      <button type="button" onClick={() => { setRows([...rows, { food: f, qty: String(f.portion) }]); setQ(""); setResults(null); }}
                        className="flex min-h-12 w-full items-center gap-3 py-2 text-left hover:bg-sprout/30">
                        <div className="min-w-0 flex-1"><div className="font-medium">{f.name}</div><div className="text-xs text-spruce/55">{nf1.format(f.portion)} {unitOf(f)} · {nf0.format(f.kcal)} kcal · {GROUP[f.group]}</div></div>
                        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-sprout text-leaf"><Ico d={ICONS.plus} size={16} /></span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </Card>
        </div>

        <Card className="lg:sticky lg:top-8">
          <h2 className="font-display text-lg font-bold">Par portion</h2>
          <p className="mt-2"><span className="font-display text-4xl font-bold tabular-nums">{nf0.format(total.kcal / n)}</span> <span className="text-spruce/60">kcal</span></p>
          <dl className="mt-3 grid grid-cols-3 gap-2 text-sm">
            {([["Protéines", total.p], ["Glucides", total.c], ["Lipides", total.f]] as const).map(([l, g]) => <div key={l}><dt className="text-spruce/60">{l}</dt><dd className="font-semibold tabular-nums">{nf0.format(g / n)} g</dd></div>)}
          </dl>
          <p className="mt-2 text-xs text-spruce/55">Recette complète : {nf0.format(total.kcal)} kcal pour {nf1.format(n)} portion{n > 1 ? "s" : ""}.</p>
          {error && <div className="mt-3"><ErrorNote>{error}</ErrorNote></div>}
          <button type="button" disabled={busy || !name.trim() || rows.length === 0} className="btn-primary mt-4 min-h-12 w-full justify-center"
            onClick={async () => {
              setBusy(true); setError(null);
              const body = { name: name.trim(), servings: n, ingredients: rows.map((r) => ({ foodId: r.food.id, quantity: Number(r.qty.replace(",", ".")) })) };
              try { await (id ? myFoodsApi.updateRecipe(id, body) : myFoodsApi.createRecipe(body)); router.push("/app/aliments?onglet=recettes"); }
              catch (x) { setError(x instanceof Error ? x.message : "Erreur"); setBusy(false); }
            }}>{busy ? "Enregistrement…" : "Enregistrer la recette"}</button>
        </Card>
      </div>
    </>
  );
}

export default function RecipePage() {
  return <Suspense fallback={<Spinner />}><RecipeEditor /></Suspense>;
}
