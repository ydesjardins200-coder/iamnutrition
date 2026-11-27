"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { DeleteButton } from "@/components/admin/DeleteButton";
import { PhotoPicker } from "@/components/admin/PhotoPicker";
import { GROUP } from "@/components/app/FoodPicker";
import { ErrorNote, ICONS, Ico, Spinner, nf0, nf1 } from "@/components/app/ui";
import { api, contentApi, type Food } from "@/lib/api";
import { unitOf } from "@/lib/format";

type Row = { food: Food; qty: string };
const num = (s: string) => Number(s.replace(",", "."));
const per = (f: Food, q: number) => (f.portion > 0 && q > 0 ? q / f.portion : 0);
const input = "mt-1.5 block w-full rounded-xl border border-spruce/15 bg-white px-3 text-base outline-none focus:border-leaf";

/** Write or edit an I AM NUTRITION recipe: ingredients from the shared list, steps, photo, published or draft. */
export default function AdminRecipe() {
  const { id } = useParams<{ id: string }>();
  const isNew = id === "nouveau";
  const router = useRouter();
  const [loaded, setLoaded] = useState(isNew);
  const [name, setName] = useState("");
  const [servings, setServings] = useState("4");
  const [prep, setPrep] = useState("");
  const [description, setDescription] = useState("");
  const [steps, setSteps] = useState("");
  const [image, setImage] = useState<string | null>(null);
  const [active, setActive] = useState(false);
  const [rows, setRows] = useState<Row[]>([]);
  const [q, setQ] = useState("");
  const [results, setResults] = useState<Food[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (isNew) return;
    contentApi.recipe(Number(id)).then(({ page, isActive }) => {
      const r = page.recipe;
      setName(r.food.name); setServings(String(r.servings)); setPrep(page.prepMinutes ? String(page.prepMinutes) : "");
      setDescription(page.description ?? ""); setSteps(page.instructions ?? ""); setImage(r.food.imageUrl ?? null); setActive(isActive);
      setRows(r.ingredients.map((i) => ({ food: i.food, qty: String(i.quantity) }))); setLoaded(true);
    }).catch(() => setError("Recette introuvable."));
  }, [id, isNew]);
  useEffect(() => {
    if (q.trim().length < 2) { setResults(null); return; }
    const t = setTimeout(() => api.searchFoods(q).then((l) => setResults(l.filter((f) => !f.recipe && !f.mine))).catch(() => setResults([])), 220);
    return () => clearTimeout(t);
  }, [q]);

  const n = Math.max(1, num(servings) || 1);
  const total = useMemo(() => rows.reduce((a, r) => {
    const k = per(r.food, num(r.qty));
    return { kcal: a.kcal + r.food.kcal * k, p: a.p + r.food.proteinG * k, c: a.c + r.food.carbG * k, f: a.f + r.food.fatG * k };
  }, { kcal: 0, p: 0, c: 0, f: 0 }), [rows]);
  const touch = () => setSaved(false);

  if (!loaded) return error ? <><Back /><ErrorNote>{error}</ErrorNote></> : <Spinner />;

  async function save() {
    setBusy(true); setError(null);
    const body = {
      name: name.trim(), servings: n, ingredients: rows.map((r) => ({ foodId: r.food.id, quantity: num(r.qty) })),
      description: description.trim() || null, instructions: steps.trim() || null, prepMinutes: num(prep) > 0 ? Math.round(num(prep)) : null, imageUrl: image, isActive: active,
    };
    try {
      if (isNew) { const r = await contentApi.createRecipe(body); router.replace(`/admin/recettes/${r.id}`); }
      else { await contentApi.saveRecipe(Number(id), body); setSaved(true); }
    } catch (e) { setError(e instanceof Error ? e.message : "L'enregistrement n'a pas fonctionné."); }
    finally { setBusy(false); }
  }

  return (
    <>
      <Back />
      <h1 className="mb-5 font-display text-[1.7rem] font-bold leading-tight">{isNew ? "Nouvelle recette" : name}</h1>
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_340px] lg:items-start">
        <div className="space-y-4">
          <section className="space-y-4 rounded-[24px] bg-white p-5 ring-1 ring-spruce/[0.05] sm:p-6">
            <div className="grid gap-3 sm:grid-cols-[1fr_130px_130px]">
              <label className="text-sm font-bold" htmlFor="r-name">Nom de la recette
                <input id="r-name" value={name} maxLength={120} onChange={(e) => { setName(e.target.value); touch(); }} placeholder="Bol poulet teriyaki" className={`${input} h-11`} /></label>
              <label className="text-sm font-bold" htmlFor="r-servings">Portions
                <input id="r-servings" inputMode="numeric" value={servings} onChange={(e) => { setServings(e.target.value); touch(); }} className={`${input} h-11`} /></label>
              <label className="text-sm font-bold" htmlFor="r-prep">Temps (min)
                <input id="r-prep" inputMode="numeric" value={prep} onChange={(e) => { setPrep(e.target.value); touch(); }} placeholder="25" className={`${input} h-11`} /></label>
            </div>
            <label className="block text-sm font-bold" htmlFor="r-desc">En une phrase
              <input id="r-desc" value={description} maxLength={300} onChange={(e) => { setDescription(e.target.value); touch(); }} placeholder="Prêt en 25 minutes, riche en protéines, parfait pour les lunchs." className={`${input} h-11`} /></label>
          </section>

          <section className="rounded-[24px] bg-white ring-1 ring-spruce/[0.05]">
            <h2 className="px-5 pt-4 font-display text-lg font-bold sm:px-6">Ingrédients</h2>
            {rows.length === 0 && <p className="px-5 pt-1 text-sm text-spruce/65 sm:px-6">Quantités pour toute la recette. Les valeurs viennent de la liste d&apos;aliments.</p>}
            <ul className="mt-2 divide-y divide-spruce/[0.07] border-t border-spruce/[0.06]">
              {rows.map((r, i) => (
                <li key={`${r.food.id}-${i}`} className="flex items-center gap-3 px-5 py-2.5 sm:px-6">
                  <div className="min-w-0 flex-1"><div className="truncate font-medium">{r.food.name}</div><div className="text-xs text-spruce/55">{nf0.format(r.food.kcal * per(r.food, num(r.qty)))} kcal</div></div>
                  <label className="flex items-center gap-1.5 text-sm text-spruce/70"><span className="sr-only">Quantité de {r.food.name}</span>
                    <input inputMode="decimal" value={r.qty} onChange={(e) => { setRows(rows.map((x, k) => (k === i ? { ...x, qty: e.target.value } : x))); touch(); }}
                      className="h-10 w-20 rounded-xl border border-spruce/15 bg-white px-2 text-right text-base" />{unitOf(r.food)}
                  </label>
                  <button type="button" aria-label={`Retirer ${r.food.name}`} onClick={() => { setRows(rows.filter((_, k) => k !== i)); touch(); }} className="grid h-10 w-10 place-items-center rounded-full text-spruce/55 hover:text-[#a3321f]"><Ico d={ICONS.trash} size={18} /></button>
                </li>
              ))}
            </ul>
            <div className="border-t border-spruce/[0.06] p-4 sm:px-6">
              <label className="relative block" htmlFor="r-ing"><span className="sr-only">Ajouter un ingrédient</span>
                <Ico d={ICONS.search} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-spruce/45" />
                <input id="r-ing" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Ajouter un ingrédient…" autoComplete="off"
                  className="h-12 w-full rounded-2xl border border-spruce/15 bg-white pl-12 pr-4 text-base outline-none focus:border-leaf" />
              </label>
              {results && (
                <ul className="mt-2 max-h-72 divide-y divide-spruce/[0.07] overflow-y-auto">
                  {results.length === 0 && <li className="py-3 text-sm text-spruce/65">Aucun résultat. <Link href={`/admin/aliments/nouveau?nom=${encodeURIComponent(q)}`} className="font-semibold text-leaf">Ajouter cet aliment</Link></li>}
                  {results.map((f) => (
                    <li key={f.id}>
                      <button type="button" onClick={() => { setRows([...rows, { food: f, qty: String(f.portion) }]); setQ(""); setResults(null); touch(); }}
                        className="flex min-h-12 w-full items-center gap-3 py-2 text-left hover:bg-sprout/30">
                        <div className="min-w-0 flex-1"><div className="font-medium">{f.name}</div><div className="text-xs text-spruce/55">{nf1.format(f.portion)} {unitOf(f)} · {nf0.format(f.kcal)} kcal · {GROUP[f.group]}</div></div>
                        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-sprout text-leaf"><Ico d={ICONS.plus} size={16} /></span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </section>

          <section className="rounded-[24px] bg-white p-5 ring-1 ring-spruce/[0.05] sm:p-6">
            <label className="block text-sm font-bold" htmlFor="r-steps">Étapes <span className="font-normal text-spruce/55">(une par ligne)</span>
              <textarea id="r-steps" value={steps} maxLength={6000} rows={7} onChange={(e) => { setSteps(e.target.value); touch(); }}
                placeholder={"Cuire le riz selon l'emballage.\nSaisir le poulet 6 minutes.\nAjouter la sauce et servir."} className={`${input} p-3 leading-relaxed`} /></label>
          </section>
        </div>

        <div className="space-y-4 lg:sticky lg:top-8">
          <section className="rounded-[24px] bg-white p-5 ring-1 ring-spruce/[0.05]">
            <h2 className="font-display text-lg font-bold">Par portion</h2>
            <p className="mt-2"><span className="font-display text-4xl font-bold tabular-nums">{nf0.format(total.kcal / n)}</span> <span className="text-spruce/60">kcal</span></p>
            <dl className="mt-3 grid grid-cols-3 gap-2 text-sm">
              {([["Protéines", total.p], ["Glucides", total.c], ["Lipides", total.f]] as const).map(([l, g]) => <div key={l}><dt className="text-spruce/60">{l}</dt><dd className="font-semibold tabular-nums">{nf0.format(g / n)} g</dd></div>)}
            </dl>
            <label className="mt-4 flex cursor-pointer items-center gap-3 rounded-2xl bg-spruce/[0.04] p-3 text-sm font-semibold">
              <input type="checkbox" checked={active} onChange={(e) => { setActive(e.target.checked); touch(); }} className="h-5 w-5 accent-[#3e8e41]" />
              Publiée (visible par les membres)
            </label>
            {error && <div className="mt-3"><ErrorNote>{error}</ErrorNote></div>}
            <button type="button" onClick={save} disabled={busy || !name.trim() || rows.length === 0} className="btn-primary mt-4 min-h-12 w-full justify-center">
              {busy ? "Enregistrement…" : isNew ? "Créer la recette" : "Enregistrer"}</button>
            {saved && <p role="status" className="mt-2 text-center text-sm font-semibold text-leaf">Enregistré</p>}
            {!isNew && <DeleteButton what="cette recette" onDelete={async () => { await contentApi.deleteRecipe(Number(id)); router.replace("/admin/recettes"); }} />}
          </section>
          <PhotoPicker value={image} name={name} allowUrl onPick={(u) => { setImage(u); touch(); }} />
        </div>
      </div>
    </>
  );
}

function Back() {
  return <Link href="/admin/recettes" className="mb-3 inline-flex min-h-10 items-center gap-1 text-sm font-semibold text-leaf"><Ico d={ICONS.chevL} size={16} />Recettes</Link>;
}
