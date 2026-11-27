"use client";

import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { FoodTile } from "@/components/app/FoodVisual";
import { ErrorNote, ICONS, Ico, Spinner, nf0 } from "@/components/app/ui";
import { DeleteButton } from "@/components/admin/DeleteButton";
import { PhotoPicker } from "@/components/admin/PhotoPicker";
import { contentApi, type ContentFoodEdit, type FoodGroup, type FoodUnit } from "@/lib/api";

const GROUPS: [FoodGroup, string][] = [["Protein", "Protéines"], ["Carb", "Glucides"], ["Fat", "Lipides"]];
const UNITS: [FoodUnit, string][] = [["Gram", "g"], ["Milliliter", "ml"], ["Unit", "unité"]];
const BLANK: ContentFoodEdit = { name: "", group: "Protein", unit: "Gram", portion: 100, kcal: 0, proteinG: 0, carbG: 0, fatG: 0, fibreG: null, sodiumMg: null, satFatG: null, sugarG: null, glycemicIndex: null, imageUrl: null, isActive: true };
type Num = Exclude<{ [K in keyof ContentFoodEdit]: ContentFoodEdit[K] extends number | null ? K : never }[keyof ContentFoodEdit], undefined>;

/** Edit (or add) a shared food: values for its reference portion, photo from the library, on/off. */
function FoodEditor() {
  const { id } = useParams<{ id: string }>();
  const isNew = id === "nouveau";
  const router = useRouter();
  const params = useSearchParams();
  const [f, setF] = useState<ContentFoodEdit | null>(isNew ? { ...BLANK, name: params.get("nom") ?? "" } : null);
  const [usedBy, setUsedBy] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (isNew) return;
    contentApi.food(Number(id)).then((d) => {
      setUsedBy(d.usedBy);
      setF({ ...d.row, fibreG: d.fibreG, sodiumMg: d.sodiumMg, satFatG: d.satFatG, sugarG: d.sugarG, glycemicIndex: d.glycemicIndex });
    }).catch(() => setError("Aliment introuvable."));
  }, [id, isNew]);

  if (error && !f) return <><Back /><ErrorNote>{error}</ErrorNote></>;
  if (!f) return <Spinner />;
  const set = (patch: Partial<ContentFoodEdit>) => { setF({ ...f, ...patch }); setSaved(false); };
  const fromMacros = f.proteinG * 4 + f.carbG * 4 + f.fatG * 9;
  const gap = f.kcal > 0 ? Math.abs(fromMacros - f.kcal) / f.kcal : 0;

  async function save() {
    setBusy(true); setError(null);
    try {
      if (isNew) { const r = await contentApi.create(f!); router.replace(`/admin/aliments/${r.id}`); }
      else { await contentApi.save(Number(id), f!); setSaved(true); }
    } catch (e) { setError(e instanceof Error ? e.message : "L'enregistrement n'a pas fonctionné."); }
    finally { setBusy(false); }
  }

  const num = (k: Num, label: string, unit: string, optional = false) => (
    <label className="text-sm font-bold" htmlFor={`f-${k}`}>{label}
      <span className="mt-1.5 flex items-center rounded-xl border border-spruce/15 bg-white focus-within:border-leaf">
        <input id={`f-${k}`} inputMode="decimal" value={f[k] ?? ""} placeholder={optional ? "inconnu" : "0"}
          onChange={(e) => { const v = e.target.value.replace(",", "."); set({ [k]: v === "" ? (optional ? null : 0) : Number(v) } as Partial<ContentFoodEdit>); }}
          className="h-11 min-w-0 flex-1 rounded-xl bg-transparent px-3 text-base tabular-nums outline-none" />
        <span className="pr-3 text-[13px] font-semibold text-spruce/45">{unit}</span>
      </span>
    </label>
  );

  return (
    <>
      <Back />
      <header className="mb-5 flex items-center gap-4">
        <FoodTile group={f.group} image={f.imageUrl} size={64} />
        <div className="min-w-0">
          <h1 className="font-display text-[1.7rem] font-bold leading-tight">{isNew ? "Nouvel aliment" : f.name}</h1>
          {!isNew && <p className="text-sm text-spruce/60">{usedBy ? `Noté par ${nf0.format(usedBy)} membre${usedBy > 1 ? "s" : ""}` : "Jamais noté"} · les changements s&apos;appliquent aux journaux existants.</p>}
        </div>
      </header>
      {error && <div className="mb-4"><ErrorNote>{error}</ErrorNote></div>}

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_360px] lg:items-start">
        <section className="space-y-4 rounded-[24px] bg-white p-5 ring-1 ring-spruce/[0.05] sm:p-6">
          <label className="block text-sm font-bold" htmlFor="f-name">Nom
            <input id="f-name" value={f.name} maxLength={200} onChange={(e) => set({ name: e.target.value })} className="mt-1.5 block h-11 w-full rounded-xl border border-spruce/15 bg-white px-3 text-base outline-none focus:border-leaf" />
          </label>
          <div className="flex flex-wrap gap-4">
            <fieldset>
              <legend className="text-sm font-bold">Groupe</legend>
              <div className="mt-1.5 flex gap-1.5">
                {GROUPS.map(([g, l]) => <button key={g} type="button" aria-pressed={f.group === g} onClick={() => set({ group: g })} className={`h-10 rounded-full px-4 text-sm font-semibold ${f.group === g ? "bg-spruce text-white" : "border border-spruce/12 bg-white"}`}>{l}</button>)}
              </div>
            </fieldset>
            <fieldset>
              <legend className="text-sm font-bold">Unité</legend>
              <div className="mt-1.5 flex gap-1.5">
                {UNITS.map(([u, l]) => <button key={u} type="button" aria-pressed={f.unit === u} onClick={() => set({ unit: u })} className={`h-10 rounded-full px-4 text-sm font-semibold ${f.unit === u ? "bg-spruce text-white" : "border border-spruce/12 bg-white"}`}>{l}</button>)}
              </div>
            </fieldset>
          </div>
          <div>
            <p className="text-sm font-bold">Valeurs pour une portion de référence</p>
            <div className="mt-2 grid grid-cols-2 gap-3 sm:grid-cols-5">
              {num("portion", "Portion", UNITS.find(([u]) => u === f.unit)![1])}
              {num("kcal", "Calories", "kcal")}
              {num("proteinG", "Protéines", "g")}
              {num("carbG", "Glucides", "g")}
              {num("fatG", "Lipides", "g")}
            </div>
            {gap > 0.2 && f.kcal > 0 && <p className="mt-2 rounded-xl bg-[#fdf3e3] px-3 py-2 text-[13px] text-[#6b4a10]">Les macros donnent {nf0.format(fromMacros)} kcal, loin des {nf0.format(f.kcal)} kcal inscrites : vérifie les valeurs.</p>}
          </div>
          <details className="group">
            <summary className="cursor-pointer text-sm font-bold text-leaf">Autres valeurs (fibres, sodium, sucres, IG)</summary>
            <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-5">
              {num("fibreG", "Fibres", "g", true)}
              {num("sodiumMg", "Sodium", "mg", true)}
              {num("satFatG", "Gras saturés", "g", true)}
              {num("sugarG", "Sucres", "g", true)}
              {num("glycemicIndex", "Indice glyc.", "", true)}
            </div>
          </details>
          <label className="flex cursor-pointer items-center gap-3 rounded-2xl bg-spruce/[0.04] p-3 text-sm font-semibold">
            <input type="checkbox" checked={f.isActive} onChange={(e) => set({ isActive: e.target.checked })} className="h-5 w-5 accent-[#3e8e41]" />
            Visible dans la recherche des membres
          </label>
          <div className="flex items-center gap-3">
            <button type="button" onClick={save} disabled={busy} className="btn-primary min-h-12 !px-6">{busy ? "…" : isNew ? "Ajouter l'aliment" : "Enregistrer"}</button>
            {saved && <span role="status" className="text-sm font-semibold text-leaf">Enregistré</span>}
          </div>
          {!isNew && <DeleteButton what="cet aliment" onDelete={async () => { await contentApi.deleteFood(Number(id)); router.replace("/admin/aliments"); }} />}
        </section>
        <PhotoPicker value={f.imageUrl} name={f.name} onPick={(u) => set({ imageUrl: u })} />
      </div>
    </>
  );
}

function Back() {
  return <Link href="/admin/aliments" className="mb-3 inline-flex min-h-10 items-center gap-1 text-sm font-semibold text-leaf"><Ico d={ICONS.chevL} size={16} />Aliments</Link>;
}

export default function Page() {
  return <Suspense fallback={<Spinner />}><FoodEditor /></Suspense>;
}
