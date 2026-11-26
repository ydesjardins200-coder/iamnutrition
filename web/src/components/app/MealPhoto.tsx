"use client";

import { useEffect, useRef, useState } from "react";
import { fridgeApi, myFoodsApi, photoApi, type Food, type MealType, type PhotoItem } from "@/lib/api";
import { todayISO } from "@/lib/day";
import { unitOf } from "@/lib/format";
import { MealChips } from "./FoodPicker";
import { ICONS, Ico, MEAL_LABEL, nf0 } from "./ui";

type Row = { item: PhotoItem; include: boolean; foodId: number | null; qty: string; fromFridge: boolean };

/** Downscales the photo in the browser (max 1024 px, JPEG): faster upload, cheaper analysis. */
async function shrink(file: File): Promise<Blob> {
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
export function MealPhoto({ meal: initialMeal, consented, onCancel, onAddMany }: {
  meal: MealType; consented: boolean; onCancel: () => void;
  onAddMany: (items: { food: Food; quantity: number; useFridge?: boolean }[], meal: MealType) => Promise<void>;
}) {
  const [step, setStep] = useState<"consent" | "pick" | "busy" | "review">(consented ? "pick" : "consent");
  const [agree, setAgree] = useState(false);
  const [items, setItems] = useState<PhotoItem[]>([]);
  const [remaining, setRemaining] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const camera = useRef<HTMLInputElement>(null);
  const gallery = useRef<HTMLInputElement>(null);

  async function analyze(file: File | undefined) {
    if (!file) return;
    setStep("busy"); setError(null);
    try {
      const r = await photoApi.analyze(await shrink(file));
      setRemaining(r.remainingToday);
      setItems(r.items);
      setStep("review");
    } catch (e) { setError(e instanceof Error ? e.message : "L'analyse n'a pas fonctionné."); setStep("pick"); }
  }

  if (step === "consent") return (
    <div>
      <h3 className="font-display text-xl font-bold">Avant ta première photo</h3>
      <ul className="mt-3 space-y-2 text-sm text-spruce/80">
        {["Ta photo est envoyée à notre fournisseur d'analyse (Anthropic, aux États-Unis) pour reconnaître les aliments.",
          "Elle est supprimée tout de suite après l'analyse : on ne la conserve jamais.",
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
      <input ref={camera} type="file" accept="image/*" capture="environment" className="sr-only" tabIndex={-1} aria-hidden onChange={(e) => analyze(e.target.files?.[0])} />
      <input ref={gallery} type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" tabIndex={-1} aria-hidden onChange={(e) => analyze(e.target.files?.[0])} />
      {step === "busy" ? (
        <div className="grid place-items-center rounded-2xl bg-sprout-2 py-14 text-center" role="status">
          <span className="h-9 w-9 animate-spin rounded-full border-[3px] border-leaf/25 border-t-leaf motion-reduce:animate-none" aria-hidden />
          <p className="mt-3 font-semibold">Analyse de ton repas…</p>
          <p className="text-sm text-spruce/65">Quelques secondes.</p>
        </div>
      ) : (
        <>
          <p className="text-sm text-spruce/75">Prends ton assiette de haut, bien éclairée, avec tout le repas dans l&apos;image.</p>
          <div className="mt-4 grid gap-2 sm:grid-cols-2">
            <button type="button" onClick={() => camera.current?.click()} className="btn-primary min-h-12 justify-center"><Ico d={ICONS.camera} size={20} />Prendre une photo</button>
            <button type="button" onClick={() => gallery.current?.click()} className="btn-ghost min-h-12 justify-center border-spruce/15 bg-white">Choisir une photo</button>
          </div>
        </>
      )}
      {error && <p role="alert" className="mt-3 rounded-xl bg-[#fbeceb] px-4 py-3 text-sm text-[#8a2a20]">{error}</p>}
      <button type="button" onClick={onCancel} className="mt-4 inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-leaf"><Ico d={ICONS.chevL} size={16} />Recherche par nom</button>
    </div>
  );

  return (
    <FoodReview items={items} meal={initialMeal} remaining={remaining} source="photo" onAddMany={onAddMany}
      retry={<><Ico d={ICONS.camera} size={16} />Reprendre une photo</>} onRetry={() => { setItems([]); setStep("pick"); }} />
  );
}

/**
 * Review of the foods found (photo or sentence): pick the matching food, fix each quantity, choose the meal,
 * optionally save as a recipe. Nothing reaches the journal before "Ajouter".
 */
export function FoodReview({ items, meal: initialMeal, remaining, source, onAddMany, retry, onRetry }: {
  items: PhotoItem[]; meal: MealType; remaining: number | null; source: "photo" | "text";
  onAddMany: (items: { food: Food; quantity: number; useFridge?: boolean }[], meal: MealType) => Promise<void>;
  retry: React.ReactNode; onRetry: () => void;
}) {
  const [inFridge, setInFridge] = useState<Set<number>>(new Set());
  const [asRecipe, setAsRecipe] = useState(false);
  const [recipeName, setRecipeName] = useState(source === "photo" ? "Mon assiette" : "Mon repas");
  const [rows, setRows] = useState<Row[]>(() => items.map((it) => ({ item: it, include: it.foodId !== null, foodId: it.foodId, qty: it.quantity !== null ? String(it.quantity) : "", fromFridge: true })));
  const [meal, setMeal] = useState(initialMeal);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    fridgeApi.get(todayISO()).then((f) => setInFridge(new Set(f.items.flatMap((i) => (i.foodId ? [i.foodId] : []))))).catch(() => {});
  }, []);

  const chosen = rows.filter((r) => r.include && r.foodId !== null && Number(r.qty.replace(",", ".")) > 0);
  const update = (i: number, patch: Partial<Row>) => setRows((rs) => rs.map((r, k) => (k === i ? { ...r, ...patch } : r)));
  const total = chosen.reduce((a, r) => {
    const f = r.item.candidates.find((c) => c.id === r.foodId);
    return f && f.portion > 0 ? a + (f.kcal * Number(r.qty.replace(",", "."))) / f.portion : a;
  }, 0);

  return (
    <div>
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
                  <span className="block text-xs font-semibold uppercase tracking-[0.06em] text-spruce/50">{source === "photo" ? "Vu sur la photo" : "Tu as dit"} · environ {nf0.format(r.item.grams)} g{r.item.confidence < 0.5 ? " · incertain" : ""}</span>
                  <span className="block font-semibold first-letter:uppercase">{r.item.label}</span>
                </span>
              </label>
              {r.item.candidates.length === 0 ? <p className="mt-2 pl-8 text-sm text-spruce/60">Aucun aliment correspondant : ajoute-le par la recherche.</p> : (
                <div className="mt-2 grid grid-cols-[minmax(0,1fr)_110px] gap-2 pl-8">
                  <label className="text-xs font-semibold text-spruce/60">Aliment
                    <select value={r.foodId ?? ""} onChange={(e) => update(i, { foodId: Number(e.target.value), include: true })}
                      className="mt-1 h-11 w-full rounded-xl border border-spruce/15 bg-white px-2 text-sm text-spruce">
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
      {error && <p role="alert" className="mt-3 rounded-xl bg-[#fbeceb] px-4 py-3 text-sm text-[#8a2a20]">{error}</p>}
      <button type="button" disabled={saving || chosen.length === 0} className="btn-primary mt-4 min-h-12 w-full justify-center"
        onClick={async () => {
          setSaving(true); setError(null);
          try {
            const items = chosen.map((r) => ({ food: r.item.candidates.find((c) => c.id === r.foodId)!, quantity: Number(r.qty.replace(",", ".")), useFridge: r.fromFridge }));
            if (asRecipe) { await myFoodsApi.createRecipe({ name: recipeName.trim() || "Mon assiette", servings: 1, ingredients: items.map((x) => ({ foodId: x.food.id, quantity: x.quantity })) }); setAsRecipe(false); }
            await onAddMany(items, meal);
          } catch (e) { setError(e instanceof Error ? e.message : "L'ajout n'a pas fonctionné."); setSaving(false); }
        }}>
        {saving ? "Ajout…" : `Ajouter ${chosen.length} aliment${chosen.length > 1 ? "s" : ""} ${meal === "Snack" ? "aux collations" : `au ${MEAL_LABEL[meal].toLowerCase()}`}`}
        {!saving && total > 0 && <span className="ml-1.5 rounded-full bg-white/20 px-2 py-0.5 text-[13px] tabular-nums">{nf0.format(total)} kcal</span>}
      </button>
      <div className="mt-3 flex items-center justify-between text-sm">
        <button type="button" onClick={onRetry} className="inline-flex min-h-11 items-center gap-1 font-semibold text-leaf">{retry}</button>
        {remaining !== null && <span className="text-spruce/55">{remaining} {source === "photo" ? "analyse" : "phrase"}{remaining > 1 ? "s" : ""} restante{remaining > 1 ? "s" : ""} aujourd&apos;hui</span>}
      </div>
    </div>
  );
}
