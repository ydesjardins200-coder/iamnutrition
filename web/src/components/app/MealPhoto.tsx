"use client";

import { useEffect, useRef, useState } from "react";
import { PhotoCorrections, Plate } from "./PhotoCorrections";
import { Camera, Images, Minus, Plus, ScanLine } from "lucide-react";
import { defaultQuantity, myFoodsApi, photoApi, type Food, type MealType, type PhotoItem } from "@/lib/api";
import { unitOf } from "@/lib/format";
import { MealChips } from "./FoodPicker";
import { ICONS, Ico, MEAL_LABEL, nf0 } from "./ui";

type Row = { item: PhotoItem; include: boolean; foodId: number | null; qty: string; fromFridge: boolean; manual?: boolean; fixed?: boolean; verified?: boolean };

/** Downscales the photo in the browser (max 1024 px, JPEG): faster upload, cheaper analysis. */
export async function shrink(file: File): Promise<Blob> {
  const img = await createImageBitmap(file);
  const scale = Math.min(1, 1024 / Math.max(img.width, img.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(img.width * scale);
  canvas.height = Math.round(img.height * scale);
  canvas.getContext("2d")!.drawImage(img, 0, 0, canvas.width, canvas.height);
  img.close();
  return new Promise((ok, ko) => canvas.toBlob((b) => (b ? ok(b) : ko(new Error("Photo illisible."))), "image/jpeg", 0.82));
}

/**
 * Meal photo: consent (first time), photo, then a review where the member picks the matching food and fixes
 * each quantity. Nothing reaches the journal before "Ajouter".
 */
export function MealPhoto({ meal: initialMeal, consented, allowance, onCancel, onAddMany }: {
  meal: MealType; consented: boolean; allowance?: number; onCancel: () => void;
  onAddMany: (items: { food: Food; quantity: number; useFridge?: boolean; clientId?: string }[], meal: MealType) => Promise<void>;
}) {
  const [step, setStep] = useState<"consent" | "pick" | "busy" | "review">(consented ? "pick" : "consent");
  const [agree, setAgree] = useState(false);
  const [items, setItems] = useState<PhotoItem[]>([]);
  const [remaining, setRemaining] = useState<number | null>(allowance ?? null);
  const [error, setError] = useState<string | null>(null);
  const live = useRef(true);
  useEffect(() => { live.current = true; return () => { live.current = false; }; }, []);
  const [preview, setPreview] = useState("");
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);
  const camera = useRef<HTMLInputElement>(null);
  const gallery = useRef<HTMLInputElement>(null);

  async function analyze(file: File | undefined) {
    if (!file) return;
    setStep("busy"); setError(null);
    try {
      const photo = await shrink(file);
      if (!live.current) return;
      setPreview(URL.createObjectURL(photo));
      const r = await photoApi.analyze(photo);
      setRemaining(r.remainingToday);
      setItems(r.items);
      setStep("review");
    } catch (e) { setError(e instanceof Error ? e.message : "L'analyse n'a pas fonctionné."); setPreview(""); setStep("pick"); }
  }

  if (step === "pick" && remaining === 0) return <div>
    <p className="font-semibold">Tu as utilisé toutes tes analyses photo pour aujourd’hui.</p>
    <button type="button" className="btn-primary mt-4 min-h-12" onClick={onCancel}>Recherche par nom</button>
  </div>;

  if (step === "consent") return (
    <div>
      <h3 className="font-display text-xl font-bold">Avant ta première photo</h3>
      <ul className="mt-3 space-y-2 text-sm text-spruce/80">
        {["Ta photo est envoyée à notre fournisseur d'analyse (Anthropic, aux États-Unis) pour reconnaître les aliments.",
          "On ne la garde pas. Notre fournisseur l'efface de ses systèmes dans les 30 jours.",
          "Les quantités sont estimées : tu vérifies et corriges chaque aliment avant l'ajout.",
          "Tu peux retirer ton consentement en tout temps dans Compte."].map((t) => (
          <li key={t} className="flex gap-2"><Ico d={ICONS.check} size={18} className="mt-0.5 shrink-0 text-leaf" />{t}</li>
        ))}
      </ul>
      <label className="mt-4 flex cursor-pointer items-start gap-3 rounded-2xl border border-spruce/15 bg-white p-4 text-sm font-semibold">
        <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} className="mt-0.5 h-5 w-5 accent-[#3e8e41]" />
        J&apos;accepte que mes photos de repas soient analysées de cette façon.
      </label>
      {error && <p role="alert" className="mt-3 rounded-xl bg-[#fbeceb] px-4 py-3 text-sm text-[#8a2a20]">{error}</p>}
      <div className="mt-4 flex flex-wrap gap-2">
        <button type="button" disabled={!agree} onClick={async () => { try { await photoApi.consent(true); setStep("pick"); } catch (e) { setError(e instanceof Error ? e.message : "Erreur"); } }}
          className="btn-primary min-h-12 flex-1 justify-center">Continuer</button>
        <button type="button" onClick={onCancel} className="btn-ghost min-h-12 border-spruce/15 bg-white !px-5">Annuler</button>
      </div>
    </div>
  );

  if (step === "pick" || step === "busy") return (
    <div>
      <input ref={camera} type="file" accept="image/*" capture="environment" className="sr-only" tabIndex={-1} aria-hidden onChange={e => { const file = e.target.files?.[0]; e.target.value = ""; void analyze(file); }} />
      <input ref={gallery} type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" tabIndex={-1} aria-hidden onChange={e => { const file = e.target.files?.[0]; e.target.value = ""; void analyze(file); }} />
      {step === "busy" ? (
        <div role="status" className="rounded-[26px] bg-spruce p-4 text-center text-white">
          {preview && <Plate src={preview} />}
          <ScanLine aria-hidden className="mx-auto mt-5 motion-safe:animate-pulse" size={32} />
          <p className="mt-3 font-display text-xl font-bold">{preview ? "Analyse de ton repas…" : "Préparation de la photo…"}</p>
          <p className="mb-3 text-sm">Tu pourras vérifier chaque aliment avant l’ajout.</p>
        </div>
      ) : (
        <>
          <div className="overflow-hidden rounded-[26px] bg-spruce text-white">
            <div className="relative">
              <Plate src="/recettes/bol-poulet-riz-brocoli.webp" example />
              <div aria-hidden className="absolute inset-4 rounded-[22px] border-2 border-white/75" />
              <span className="absolute bottom-7 left-7 rounded-full bg-black/70 px-3 py-1 text-xs font-bold">Exemple de cadrage</span>
            </div>
            <div className="p-5">
              <h3 className="font-display text-2xl font-bold">Toute l’assiette en vue</h3>
              <p className="mt-2 text-sm text-white/85">Photographie ton repas de haut, avec une bonne lumière. Garde les visages hors du cadre.</p>
              <p className="mt-3 text-sm font-semibold text-[#d2fc8f]">L’analyse commence dès que tu choisis la photo.</p>
            </div>
          </div>
          <div className="mt-4 grid gap-2">
            <button type="button" onClick={() => camera.current?.click()} className="btn-primary min-h-12 justify-center"><Camera size={20} aria-hidden />Prendre une photo</button>
            <button type="button" onClick={() => gallery.current?.click()} className="btn-ghost min-h-12 justify-center border-spruce/15 bg-white"><Images size={20} aria-hidden />Choisir une photo</button>
          </div>
        </>
      )}
      {error && <p role="alert" className="mt-3 rounded-xl bg-[#fbeceb] px-4 py-3 text-sm text-[#8a2a20]">{error}</p>}
      <button type="button" onClick={onCancel} className="mt-4 inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-leaf"><Ico d={ICONS.chevL} size={16} />Recherche par nom</button>
    </div>
  );

  return (
    <FoodReview items={items} meal={initialMeal} remaining={remaining} source="photo" preview={preview} onAddMany={onAddMany}
      retry={<><Ico d={ICONS.camera} size={16} />Reprendre une photo</>} onRetry={() => { setItems([]); setPreview(""); setStep("pick"); }} />
  );
}

/**
 * Review of the foods found (photo or sentence): pick the matching food, fix each quantity, choose the meal,
 * optionally save as a recipe. Nothing reaches the journal before "Ajouter".
 */
function portionQty(r: Row, quarters: number) {
  return String(Math.round((r.item.quantity ?? 0) * quarters * 25) / 100);
}

export function FoodReview({ items, meal: initialMeal, remaining, source, preview, onAddMany, retry, onRetry }: {
  items: PhotoItem[]; meal: MealType; remaining: number | null; source: "photo" | "text"; preview?: string;
  onAddMany: (items: { food: Food; quantity: number; useFridge?: boolean; clientId?: string }[], meal: MealType) => Promise<void>;
  retry: React.ReactNode; onRetry: () => void;
}) {
  const inFridge = new Set<number>(); // "Mon frigo" removed: nothing to take off
  const [asRecipe, setAsRecipe] = useState(false);
  const [recipeName, setRecipeName] = useState(source === "photo" ? "Mon assiette" : "Mon repas");
  const [rows, setRows] = useState<Row[]>(() => items.map((it) => ({ item: it, include: it.candidates.some(c => c.id === it.foodId), foodId: it.foodId, qty: it.quantity !== null ? String(it.quantity) : "", fromFridge: true })));
  const [meal, setMeal] = useState(initialMeal);
  const [error, setError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);
  const [saving, setSaving] = useState(false);

  const [search, setSearch] = useState<number | null>(null);
  const ids = useRef(new Map<string, string>());
  const photo = source === "photo";
  function choose(food: Food) {
    if (search === null) return;
    const old = rows[search];
    const qty = String(defaultQuantity(food));
    const row: Row = {
      manual: true, foodId: food.id, include: true, qty, fromFridge: true,
      item: { label: food.name, confidence: 1, grams: 0, quantity: Number(qty), foodId: food.id,
        candidates: [food, ...(old?.item.candidates ?? []).filter(c => c.id !== food.id)] },
    };
    if (old) update(search, row);
    else setRows(rs => [...rs, row]);
    setSearch(null);
  }

  const chosen = rows.filter(r => r.include && r.item.candidates.some(c => c.id === r.foodId) &&
    /^\d+([.,]\d+)?$/.test(r.qty.trim()) && Number(r.qty.replace(",", ".")) > 0 && Number(r.qty.replace(",", ".")) <= 5000);
  const invalid = photo && rows.some(r => r.include && !chosen.includes(r));
  const update = (i: number, patch: Partial<Row>) => setRows((rs) => rs.map((r, k) => (k === i ? { ...r, ...patch } : r)));
  const totals = chosen.reduce((a, r) => {
    const f = r.item.candidates.find(c => c.id === r.foodId)!;
    const k = f.portion > 0 ? Number(r.qty.replace(",", ".")) / f.portion : 0;
    return { kcal: a.kcal + f.kcal * k, protein: a.protein + f.proteinG * k, carb: a.carb + f.carbG * k, fat: a.fat + f.fatG * k };
  }, { kcal: 0, protein: 0, carb: 0, fat: 0 });
  const total = totals.kcal;
  const [quarters, setQuarters] = useState(4);
  const [skipExtra, setSkipExtra] = useState(false);
  const estimated = (r: Row) => !r.manual && r.item.quantity != null && r.item.quantity > 0;
  function changePortion(q: number) {
    setQuarters(q);
    setRows(rs => rs.map(r => estimated(r) && !r.fixed ? { ...r, qty: portionQty(r, q) } : r));
  }
  const unsure = items.findIndex(it => it.confidence < 0.5 && it.candidates.some(c => c.id === it.foodId));
  const check = rows[unsure];
  const guess = check?.include && !check.manual && !check.verified
    ? check.item.candidates.find(c => c.id === check.foodId) : null;
  const names = chosen.map(r => r.item.candidates.find(c => c.id === r.foodId)?.name).join(" ");
  const askExtra = !skipExtra && chosen.length > 1 && /poulet|riz\b|salade|pâtes|saumon|bœuf|tofu|porc|poisson|légumes/i.test(names)
    && !/huile|sauce|vinaigrette|beurre|mayonnaise|pesto/i.test(names);
  const action = "min-h-11 rounded-full px-4 text-sm font-bold";

  return (
    <div>
      <fieldset className="min-w-0" disabled={saving || submitted}>
      {preview && <div className="mb-3 rounded-[24px] bg-spruce p-3 text-white">
        <Plate src={preview} />
        <div className="px-2 pb-1 pt-3" aria-live="polite">
          <div className="flex flex-wrap items-center justify-between gap-1">
            <strong className="font-display text-2xl">{nf0.format(total)} kcal</strong>
            <span className="text-sm text-[#d2fc8f]">{chosen.length} aliment{chosen.length > 1 && "s"} inclus</span>
          </div>
          <dl className="mt-3 grid grid-cols-3 border-t border-white/20 pt-3 text-xs">
            {[["Protéines", totals.protein], ["Glucides", totals.carb], ["Lipides", totals.fat]].map(([label, value]) =>
              <div key={label}><dt>{label}</dt><dd className="text-base font-bold">{nf0.format(Number(value))} g</dd></div>)}
          </dl>
        </div>
      </div>}
      {photo && rows.some(estimated) && <fieldset className="mb-3 min-w-0" disabled={saving}>
        <legend className="font-display text-lg font-bold">Quelle part as-tu mangée ?</legend>
        <div className="mt-2 grid grid-cols-4 gap-1 rounded-2xl bg-sprout p-1">
          {["¼", "½", "¾", "Tout"].map((label, i) => (
            <button key={label} type="button" aria-pressed={quarters === i + 1}
              aria-label={["Un quart", "La moitié", "Trois quarts", "Toute l’assiette"][i]}
              onClick={() => changePortion(i + 1)}
              className={`flex min-h-12 items-center justify-center gap-1 rounded-xl font-bold ${quarters === i + 1 ? "bg-[#103e32] text-[#d2fc8f]" : "text-spruce"}`}>
              <span aria-hidden className="h-4 w-4 rounded-full border border-current"
                style={{ background: `conic-gradient(currentColor ${25 * (i + 1)}%, transparent 0)` }} />{label}
            </button>
          ))}
        </div>
        <p className="mt-2 text-xs">Seules les estimations changent. Tes quantités manuelles restent fixes.</p>
      </fieldset>}
      {photo && search === null && (guess || askExtra) && <div className="mb-3 rounded-2xl border border-leaf/30 px-3 pt-3">
        <p className="text-sm font-bold">{guess ? <>Tu confirmes « {guess.name} » ?</> : "Une huile ou une sauce à ajouter ?"}</p>
        <div className="flex flex-wrap gap-1 py-1">
          <button type="button" className={action + " bg-sprout text-leaf-dark"}
            onClick={() => guess ? update(unsure, { verified: true }) : setSearch(rows.length)}>{guess ? "Oui" : "Ajouter"}</button>
          <button type="button" className={action} onClick={() => guess ? setSearch(unsure) : setSkipExtra(true)}>{guess ? "Changer" : "Non"}</button>
        </div>
      </div>}
      {photo && !rows.length && <p role="status" className="mb-3 font-semibold">Aucun aliment reconnu. Ajoute-les par nom ou reprends la photo.</p>}
      <p className="rounded-xl bg-[#fdf3e3] px-4 py-3 text-sm text-[#6b4a10]">{source === "photo"
        ? <>Quantités estimées d&apos;après la photo : vérifie-les, surtout les huiles, le beurre et les sauces.</>
        : <>Portions habituelles quand tu n&apos;as pas donné de quantité : ajuste-les au besoin.</>}</p>
      <ul className="mt-3 space-y-2">
        {rows.map((r, i) => {
          const food = r.item.candidates.find((c) => c.id === r.foodId) ?? null;
          return (
            <li key={i} className={`rounded-2xl border p-3 ${r.include ? "border-leaf/40 bg-white" : "border-spruce/10 bg-white/60"}`}>
              <label className="flex cursor-pointer items-start gap-3">
                <input type="checkbox" checked={r.include} disabled={r.item.candidates.length === 0} onChange={(e) => update(i, { include: e.target.checked })} className="mt-1 h-5 w-5 accent-[#3e8e41]" />
                <span className="min-w-0 flex-1">
                  <span className="block text-xs font-semibold uppercase tracking-[0.06em] text-spruce/50">{r.manual ? "Choisi par toi" : <>{photo ? "Vu sur la photo" : "Tu as dit"} · environ {nf0.format(r.item.grams)} g{r.verified ? " · confirmé" : r.item.confidence < 0.5 ? " · incertain" : ""}</>}</span>
                  <span className="block font-semibold first-letter:uppercase">{r.item.label}</span>
                </span>
              </label>
              {photo ? <>
                {food && <>
                  {r.item.candidates.length > 1 && <select aria-label={`Aliment pour ${r.item.label}`} value={food.id}
                    onChange={e => {
                      const f = r.item.candidates.find(c => c.id === Number(e.target.value))!;
                      update(i, { include: true, foodId: f.id, verified: true, fixed: r.fixed || unitOf(f) !== unitOf(food), qty: unitOf(f) === unitOf(food) ? r.qty : String(defaultQuantity(f)) });
                    }} className="mt-2 h-11 w-full rounded-xl border border-spruce/15 bg-white px-2 text-base">
                    {r.item.candidates.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </select>}
                  {r.item.candidates.length === 1 && food.name !== r.item.label && <p className="mt-1 text-sm text-spruce/75">{food.name}</p>}
                  <div className="mt-3 flex items-center gap-2">
                    {[-1, 1].map(sign => {
                      const change = food.unit === "Unit" || food.recipe ? 0.5 : 10;
                      const n = Number(r.qty.replace(",", ".")) || 0;
                      return <button key={sign} type="button" aria-label={`${sign < 0 ? "Réduire" : "Augmenter"} la portion de ${food.name}`}
                        disabled={sign < 0 && n <= change}
                        onClick={() => update(i, { fixed: true, qty: String(Math.round((n + sign * change) * 100) / 100), include: true })}
                        className={`grid size-11 shrink-0 place-items-center rounded-full bg-sprout text-leaf-dark disabled:opacity-40 ${sign > 0 ? "order-last" : ""}`}>
                        {sign < 0 ? <Minus size={18} /> : <Plus size={18} />}
                      </button>;
                    })}
                    <label className="flex min-w-0 flex-1 items-center gap-1 rounded-xl border border-spruce/15 px-2 text-xs">
                      <input inputMode="decimal" aria-label={`Quantité de ${food.name}`} value={r.qty} aria-invalid={r.include && !chosen.includes(r)}
                        onChange={e => update(i, { fixed: true, qty: e.target.value, include: true })}
                        className="h-11 w-full min-w-0 bg-transparent text-center text-base font-bold" />{unitOf(food)}
                    </label>
                  </div>
                  {r.include && !chosen.includes(r) && <p role="alert" className="mt-2 text-sm">Indique une quantité supérieure à 0 et au plus égale à 5 000, ou décoche cet aliment.</p>}
                </>}
                {!food && <p className="mt-2 text-sm">À identifier · exclu du total</p>}
                <div className="flex flex-wrap items-center justify-between gap-1">
                  <button type="button" className="min-h-11 text-sm font-bold text-leaf-dark underline" onClick={() => setSearch(i)}>{food ? "Remplacer" : "Identifier cet aliment"}</button>
                  {food && chosen.includes(r) && food.portion > 0 && <span className="text-sm font-bold">{nf0.format(food.kcal * Number(r.qty.replace(",", ".")) / food.portion)} kcal</span>}
                </div>
                {r.fixed && estimated(r) && r.item.candidates.find(c => c.id === r.item.foodId)?.unit === food?.unit &&
                  <button type="button" className="min-h-11 text-xs font-bold text-leaf-dark underline"
                    onClick={() => update(i, { fixed: false, qty: portionQty(r, quarters) })}>Revenir à la portion estimée</button>}
                {search === i && <PhotoCorrections initial={food ? "" : r.item.label} choose={choose} close={() => setSearch(null)} />}
              </> : r.item.candidates.length === 0 ? <p className="mt-2 pl-8 text-sm text-spruce/60">Aucun aliment correspondant : ajoute-le par la recherche.</p> : (
                <div className="mt-2 grid grid-cols-[minmax(0,1fr)_110px] gap-2 pl-8">
                  <label className="text-xs font-semibold text-spruce/60">Aliment
                    <select value={r.foodId ?? ""} onChange={(e) => update(i, { foodId: Number(e.target.value), include: true })}
                      className="mt-1 h-11 w-full rounded-xl border border-spruce/15 bg-white px-2 text-base text-spruce">
                      {r.item.candidates.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                    </select>
                  </label>
                  <label className="text-xs font-semibold text-spruce/60">Quantité{food ? ` (${unitOf(food)})` : ""}
                    <input inputMode="decimal" value={r.qty} onChange={(e) => update(i, { qty: e.target.value, include: true })}
                      className="mt-1 h-11 w-full rounded-xl border border-spruce/15 bg-white px-3 text-base text-spruce" />
                  </label>
                </div>
              )}
              {r.include && r.foodId !== null && inFridge.has(r.foodId) && (
                <label className="mt-2 flex cursor-pointer items-center gap-2 pl-8 text-sm text-spruce/75">
                  <input type="checkbox" checked={r.fromFridge} onChange={(e) => update(i, { fromFridge: e.target.checked })} className="h-4 w-4 accent-[#3e8e41]" />
                  Retirer de mon frigo
                </label>
              )}
            </li>
          );
        })}
      </ul>
      {photo && (search === rows.length ?
        <PhotoCorrections initial="" choose={choose} close={() => setSearch(null)} /> :
        <button type="button" onClick={() => setSearch(rows.length)} className="mt-3 flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl border border-dashed border-leaf/60 bg-sprout text-sm font-bold text-leaf-dark"><Plus size={17} />Ajouter un aliment oublié</button>)}
      <MealChips value={meal} onChange={setMeal} />
      <div className="mt-3 rounded-2xl border border-spruce/10 bg-white p-3">
        <label className="flex cursor-pointer items-center gap-3 text-sm font-semibold">
          <input type="checkbox" checked={asRecipe} onChange={(e) => setAsRecipe(e.target.checked)} className="h-5 w-5 accent-[#3e8e41]" />
          Enregistrer aussi dans Mes recettes
        </label>
        {asRecipe && (
          <label className="mt-2 block pl-8 text-xs font-semibold text-spruce/60">Nom du repas
            <input value={recipeName} maxLength={80} onChange={(e) => setRecipeName(e.target.value)}
              className="mt-1 h-11 w-full rounded-xl border border-spruce/15 bg-white px-3 text-base text-spruce" />
          </label>
        )}
        <p className="mt-1 pl-8 text-xs text-spruce/55">Pour le remettre au journal d&apos;un tap la prochaine fois.</p>
      </div>
      </fieldset>
      {submitted && !saving && <p className="mt-3 text-sm">Une partie du repas pourrait déjà être enregistrée. Réessaie sans modifier les portions ou ferme cette fenêtre pour vérifier ton journal.</p>}
      {error && <p role="alert" className="mt-3 rounded-xl bg-[#fbeceb] px-4 py-3 text-sm text-[#8a2a20]">{error}</p>}
      <button type="button" disabled={saving || invalid || search !== null || chosen.length === 0} className="btn-primary mt-4 min-h-12 w-full flex-wrap justify-center !whitespace-normal"
        onClick={async () => {
          setSaving(true); setError(null);
          try {
            const items = chosen.map(r => {
              const food = r.item.candidates.find(c => c.id === r.foodId)!;
              const quantity = Number(r.qty.replace(",", "."));
              const key = [meal, rows.indexOf(r), food.id, quantity].join(":");
              if (!ids.current.has(key)) ids.current.set(key, crypto.randomUUID());
              return { food, quantity, useFridge: r.fromFridge, clientId: ids.current.get(key) };
            });
            if (asRecipe) { await myFoodsApi.createRecipe({ name: recipeName.trim() || "Mon assiette", servings: 1, ingredients: items.map((x) => ({ foodId: x.food.id, quantity: x.quantity })) }); setAsRecipe(false); }
            setSubmitted(true);
            await onAddMany(items, meal);
          } catch (e) { setError(e instanceof Error ? e.message : "L'ajout n'a pas fonctionné."); setSaving(false); }
        }}>
        {saving ? "Ajout…" : `Ajouter ${chosen.length} aliment${chosen.length > 1 ? "s" : ""} ${meal === "Snack" ? "aux collations" : `au ${MEAL_LABEL[meal].toLowerCase()}`}`}
        {!saving && total > 0 && <span className="ml-1.5 rounded-full bg-white/20 px-2 py-0.5 text-[13px] tabular-nums">{nf0.format(total)} kcal</span>}
      </button>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-sm">
        <button type="button" disabled={saving || submitted} onClick={onRetry} className="inline-flex min-h-11 items-center gap-1 font-semibold text-leaf">{retry}</button>
        {remaining !== null && <span className="text-spruce/55">{remaining} {source === "photo" ? "analyse" : "phrase"}{remaining > 1 ? "s" : ""} restante{remaining > 1 ? "s" : ""} aujourd&apos;hui</span>}
      </div>
    </div>
  );
}
