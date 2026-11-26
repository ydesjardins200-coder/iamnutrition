"use client";

import { PhotoCard } from "@/components/app/PhotoCard";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useState } from "react";
import { GROUP } from "@/components/app/FoodPicker";
import { BottomAction, Card, EmptyState, ErrorNote, ICONS, Ico, PageHead, Sheet, Spinner, nf0, nf1 } from "@/components/app/ui";
import { Welcome } from "@/components/app/Welcome";
import { useMe } from "@/components/MeProvider";
import { favoritesApi, myFoodsApi, type Food, type FoodInput, type FoodUnit } from "@/lib/api";
import { unitOf } from "@/lib/format";

/** My foods (from a label) and my recipes: private, usable in the journal and my plans. */
function MyFoods() {
  const { me } = useMe();
  const router = useRouter();
  const params = useSearchParams();
  const [list, setList] = useState<Food[] | null>(null);
  const onglet = params.get("onglet");
  const [tab, setTab] = useState<"foods" | "recipes" | "favorites">(onglet === "recettes" ? "recipes" : onglet === "favoris" ? "favorites" : "foods");
  const [favs, setFavs] = useState<Food[] | null>(null);
  const loadFavs = useCallback(() => favoritesApi.list().then(setFavs).catch(() => setFavs([])), []);
  useEffect(() => { if (me.hasProfile && tab === "favorites" && favs === null) loadFavs(); }, [me.hasProfile, tab, favs, loadFavs]);
  const [editing, setEditing] = useState<Food | "new" | null>(params.get("nouveau") === "1" ? "new" : null);
  const [armed, setArmed] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(() => myFoodsApi.list().then(setList).catch(() => setError("Impossible de charger tes aliments.")), []);
  useEffect(() => { if (me.hasProfile) load(); }, [me.hasProfile, load]);
  useEffect(() => { if (!armed) return; const t = setTimeout(() => setArmed(null), 4000); return () => clearTimeout(t); }, [armed]);

  if (!me.hasProfile) return <Welcome />;
  const shown = (list ?? []).filter((f) => (tab === "recipes" ? f.recipe : !f.recipe));
  const addButton = tab === "foods"
    ? <button type="button" onClick={() => setEditing("new")} className="app-press btn-primary min-h-12"><Ico d={ICONS.plus} size={18} />Nouvel aliment</button>
    : tab === "recipes" ? <Link href="/app/aliments/recette" className="app-press btn-primary min-h-12"><Ico d={ICONS.plus} size={18} />Nouvelle recette</Link> : null;

  return (
    <>
      <Link href="/app/journal" className="mb-3 inline-flex min-h-10 items-center gap-1 text-sm font-semibold text-leaf"><Ico d={ICONS.chevL} size={16} />Journal</Link>
      <PageHead title="Mes aliments" sub="Tes aliments et tes recettes, visibles par toi seulement. Ils apparaissent dans la recherche du journal et de tes plans."
        action={tab === "foods"
          ? <button type="button" onClick={() => setEditing("new")} className="btn-primary min-h-11 !px-5"><Ico d={ICONS.plus} size={18} />Nouvel aliment</button>
          : tab === "recipes" ? <Link href="/app/aliments/recette" className="btn-primary min-h-11 !px-5"><Ico d={ICONS.plus} size={18} />Nouvelle recette</Link> : undefined} />

      <div role="tablist" aria-label="Type" className="mb-4 inline-grid grid-cols-3 gap-1 rounded-2xl bg-white/80 p-1 shadow-[0_10px_24px_-20px_rgba(18,55,42,.6)]">
        {([["foods", "Aliments"], ["recipes", "Recettes"], ["favorites", "Favoris"]] as const).map(([k, l]) => (
          <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setTab(k)}
            className={`min-h-11 rounded-xl px-4 text-sm font-semibold sm:px-5 ${tab === k ? "bg-spruce text-white" : "text-spruce/65"}`}>{l}</button>
        ))}
      </div>

      {error && <ErrorNote>{error}</ErrorNote>}
      {tab === "favorites" ? <Favorites list={favs} onRemove={async (id) => { await favoritesApi.remove(id).catch(() => {}); loadFavs(); }} /> : !list ? <Spinner /> : shown.length === 0 ? (
        <EmptyState icon={tab === "foods" ? ICONS.book : ICONS.journal} title={tab === "foods" ? "Aucun aliment perso" : "Aucune recette"}>
          {tab === "foods"
            ? "Un produit absent de la recherche? Entre les valeurs de son étiquette une fois, il sera toujours là."
            : "Ta lasagne, ton smoothie du matin : ajoute les ingrédients, l'app calcule les valeurs par portion."}
        </EmptyState>
      ) : tab === "recipes" ? (
        <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {shown.map((f, i) => (
            <li key={f.id} className="app-rise" style={{ animationDelay: `${i * 0.04}s` }}>
              <PhotoCard compact href={`/app/aliments/recette?id=${f.id}`} image={f.imageUrl} tone={(["coral", "amber", "plum", "teal", "leaf"] as const)[f.id % 5]}
                icon={ICONS.book} title={f.name}
                tags={["Recette", ...(f.proteinG >= 25 ? ["Protéines+"] : []), ...(f.kcal <= 400 ? ["Léger"] : [])]}
                meta={[{ icon: ICONS.flame, text: `${nf0.format(f.kcal)} kcal` }, { icon: ICONS.check, text: `${nf0.format(f.proteinG)} g de protéines` }]} />
              <div className="mt-1.5 flex items-center justify-between px-1 text-sm">
                <span className="text-spruce/60">Par portion ({nf1.format(f.portion)} {unitOf(f)})</span>
                <button type="button" aria-label={`Supprimer ${f.name}`} onClick={async () => { if (armed !== f.id) { setArmed(f.id); return; } await myFoodsApi.remove(f.id).catch(() => {}); load(); }}
                  className={`min-h-10 rounded-full px-3 font-semibold ${armed === f.id ? "bg-[#a3321f] text-white" : "text-[#a3321f]"}`}>{armed === f.id ? "Confirmer" : "Supprimer"}</button>
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <Card className="!p-0">
          <ul className="divide-y divide-spruce/[0.07]">
            {shown.map((f) => (
              <li key={f.id} className="flex items-center gap-3 px-5 py-3">
                <div className="min-w-0 flex-1">
                  <div className="truncate font-semibold">{f.name}</div>
                  <div className="text-xs text-spruce/60">{nf1.format(f.portion)} {unitOf(f)} · {nf0.format(f.kcal)} kcal · P {nf0.format(f.proteinG)} · G {nf0.format(f.carbG)} · L {nf0.format(f.fatG)} · {GROUP[f.group]}</div>
                </div>
                {f.recipe
                  ? <Link href={`/app/aliments/recette?id=${f.id}`} className="min-h-10 rounded-full px-3 py-2 text-sm font-semibold text-leaf">Modifier</Link>
                  : <button type="button" onClick={() => setEditing(f)} className="min-h-10 rounded-full px-3 text-sm font-semibold text-leaf">Modifier</button>}
                <button type="button" aria-label={`Supprimer ${f.name}`} onClick={async () => { if (armed !== f.id) { setArmed(f.id); return; } await myFoodsApi.remove(f.id).catch(() => {}); load(); }}
                  className={`min-h-10 rounded-full px-3 text-sm font-semibold ${armed === f.id ? "bg-[#a3321f] text-white" : "text-[#a3321f]"}`}>{armed === f.id ? "Confirmer" : "Supprimer"}</button>
              </li>
            ))}
          </ul>
        </Card>
      )}
      {tab !== "favorites" && <p className="mt-4 text-sm text-spruce/60">Modifier un aliment ou une recette ne change pas les journées déjà notées.</p>}
      {addButton && <BottomAction>{addButton}</BottomAction>}

      <Sheet open={editing !== null} onClose={() => setEditing(null)} title={editing === "new" ? "Nouvel aliment" : "Modifier l'aliment"}>
        {editing !== null && <FoodForm key={editing === "new" ? "new" : editing.id} initial={editing === "new" ? null : editing} defaultName={params.get("nom") ?? ""}
          onSaved={async () => { setEditing(null); router.replace("/app/aliments", { scroll: false }); await load(); }} />}
      </Sheet>
    </>
  );
}

/** Starred foods (from the search's heart): shown first when adding to the journal or a plan. */
function Favorites({ list, onRemove }: { list: Food[] | null; onRemove: (id: number) => void }) {
  if (!list) return <Spinner />;
  if (list.length === 0) return (
    <EmptyState icon={ICONS.heart} title="Aucun favori">
      Touche le cœur à côté d&apos;un aliment dans la recherche : il apparaîtra ici et en premier quand tu ajoutes un aliment.
    </EmptyState>
  );
  return (
    <Card className="!p-0">
      <ul className="divide-y divide-spruce/[0.07]">
        {list.map((f) => (
          <li key={f.id} className="flex items-center gap-3 px-5 py-3">
            <div className="min-w-0 flex-1">
              <div className="truncate font-semibold">{f.name}</div>
              <div className="text-xs text-spruce/60">{nf1.format(f.portion)} {unitOf(f)} · {nf0.format(f.kcal)} kcal · P {nf0.format(f.proteinG)} · G {nf0.format(f.carbG)} · L {nf0.format(f.fatG)} · {GROUP[f.group]}</div>
            </div>
            <button type="button" aria-label={`Retirer ${f.name} des favoris`} onClick={() => onRemove(f.id)}
              className="grid h-11 w-11 shrink-0 place-items-center rounded-full text-[#c2453a] hover:bg-[#fbeceb]"><Ico d={ICONS.heart} size={20} className="fill-current" /></button>
          </li>
        ))}
      </ul>
    </Card>
  );
}

function FoodForm({ initial, defaultName, onSaved }: { initial: Food | null; defaultName: string; onSaved: () => void }) {
  const [v, setV] = useState({
    name: initial?.name ?? defaultName, unit: (initial?.unit ?? "Gram") as FoodUnit, portion: String(initial?.portion ?? 100),
    kcal: String(initial?.kcal ?? ""), proteinG: String(initial?.proteinG ?? ""), carbG: String(initial?.carbG ?? ""), fatG: String(initial?.fatG ?? ""), fibreG: initial?.fibreG != null ? String(initial.fibreG) : "",
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const num = (s: string) => Number(s.replace(",", "."));
  const set = (k: keyof typeof v) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setV({ ...v, [k]: e.target.value });
  const field = "mt-1.5 h-11 w-full rounded-xl border border-spruce/15 bg-white px-3 text-base outline-none focus:border-leaf";
  return (
    <form className="space-y-3" onSubmit={async (e) => {
      e.preventDefault(); setBusy(true); setError(null);
      const body: FoodInput = { name: v.name.trim(), unit: v.unit, portion: num(v.portion), kcal: num(v.kcal), proteinG: num(v.proteinG) || 0, carbG: num(v.carbG) || 0, fatG: num(v.fatG) || 0, fibreG: v.fibreG ? num(v.fibreG) : null };
      try { await (initial ? myFoodsApi.update(initial.id, body) : myFoodsApi.create(body)); onSaved(); }
      catch (x) { setError(x instanceof Error ? x.message : "Erreur"); setBusy(false); }
    }}>
      <label className="block text-sm font-bold">Nom<input required maxLength={120} value={v.name} onChange={set("name")} placeholder="Ex. Barre tendre maison" className={field} /></label>
      <div className="grid grid-cols-2 gap-3">
        <label className="block text-sm font-bold">Portion de l&apos;étiquette<input required inputMode="decimal" value={v.portion} onChange={set("portion")} className={field} /></label>
        <label className="block text-sm font-bold">Unité
          <select value={v.unit} onChange={set("unit")} className={field}><option value="Gram">grammes (g)</option><option value="Milliliter">millilitres (ml)</option><option value="Unit">unité(s)</option></select>
        </label>
      </div>
      <p className="text-xs text-spruce/60">Valeurs pour cette portion, telles qu&apos;écrites sur l&apos;étiquette.</p>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <label className="block text-sm font-bold">Calories<input required inputMode="decimal" value={v.kcal} onChange={set("kcal")} className={field} /></label>
        <label className="block text-sm font-bold">Protéines (g)<input inputMode="decimal" value={v.proteinG} onChange={set("proteinG")} className={field} /></label>
        <label className="block text-sm font-bold">Glucides (g)<input inputMode="decimal" value={v.carbG} onChange={set("carbG")} className={field} /></label>
        <label className="block text-sm font-bold">Lipides (g)<input inputMode="decimal" value={v.fatG} onChange={set("fatG")} className={field} /></label>
        <label className="block text-sm font-bold">Fibres (g) <span className="font-normal text-spruce/55">facultatif</span><input inputMode="decimal" value={v.fibreG} onChange={set("fibreG")} className={field} /></label>
      </div>
      {error && <ErrorNote>{error}</ErrorNote>}
      <button type="submit" disabled={busy} className="btn-primary min-h-12 w-full justify-center">{busy ? "Enregistrement…" : "Enregistrer"}</button>
    </form>
  );
}

export default function MyFoodsPage() {
  return <Suspense fallback={<Spinner />}><MyFoods /></Suspense>;
}
