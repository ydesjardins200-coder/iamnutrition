"use client";

import { useEffect, useRef, useState } from "react";
import { ApiError, myFoodsApi, photoApi, type Food, type FoodUnit, type LabelValues } from "@/lib/api";
import { shrink } from "./MealPhoto";
import { ICONS, Ico } from "./ui";

type Field = "kcal" | "proteinG" | "carbG" | "fatG" | "fibreG" | "sugarG" | "satFatG" | "sodiumMg";
const FIELDS: [Field, string][] = [
  ["kcal", "Calories"], ["fatG", "Lipides (g)"], ["satFatG", "dont saturés (g)"], ["carbG", "Glucides (g)"],
  ["fibreG", "Fibres (g)"], ["sugarG", "Sucres (g)"], ["proteinG", "Protéines (g)"], ["sodiumMg", "Sodium (mg)"],
];
const EMPTY: Record<Field, string> = { kcal: "", proteinG: "", carbG: "", fatG: "", fibreG: "", sugarG: "", satFatG: "", sodiumMg: "" };

/**
 * Photo of a nutrition facts table ("TVN"): the AI reads the values for the printed serving, the member checks them,
 * then the food is saved in "Mes aliments" and goes to the quantity step. Values can also be typed by hand.
 */
export function LabelPhoto({ consented, onCancel, onFood }: { consented: boolean; onCancel: () => void; onFood: (food: Food, quantity: number) => void }) {
  const [step, setStep] = useState<"consent" | "pick" | "busy" | "review">(consented ? "pick" : "consent");
  const [agree, setAgree] = useState(false);
  const [name, setName] = useState("");
  const [serving, setServing] = useState<string | null>(null);
  const [portion, setPortion] = useState("");
  const [unit, setUnit] = useState<FoodUnit>("Gram");
  const [v, setV] = useState(EMPTY);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const camera = useRef<HTMLInputElement>(null);
  const gallery = useRef<HTMLInputElement>(null);
  // The photo status arrives after this opens: skip the consent once it says the member already agreed.
  useEffect(() => { if (consented) setStep((st) => (st === "consent" ? "pick" : st)); }, [consented]);

  function fill(l: LabelValues) {
    setName(l.name ?? ""); setServing(l.servingLabel); setPortion(String(l.portion)); setUnit(l.unit === "Milliliter" ? "Milliliter" : "Gram");
    const s = (n: number | null) => (n == null ? "" : String(n).replace(".", ","));
    setV({ kcal: s(l.kcal), proteinG: s(l.proteinG), carbG: s(l.carbG), fatG: s(l.fatG), fibreG: s(l.fibreG), sugarG: s(l.sugarG), satFatG: s(l.satFatG), sodiumMg: s(l.sodiumMg) });
  }

  async function read(file: File | undefined) {
    if (!file) return;
    setStep("busy"); setError(null);
    try { const r = await photoApi.label(await shrink(file)); fill(r.values); setStep("review"); }
    catch (e) { setError(e instanceof Error ? e.message : "La lecture n'a pas fonctionné."); setStep("pick"); }
  }

  const n = (s: string) => (s.trim() === "" ? null : Number(s.replace(",", ".")));
  async function save() {
    setBusy(true); setError(null);
    try {
      const food = await myFoodsApi.create({
        name: name.trim(), unit, portion: n(portion) ?? 0, kcal: n(v.kcal) ?? 0, proteinG: n(v.proteinG) ?? 0, carbG: n(v.carbG) ?? 0, fatG: n(v.fatG) ?? 0,
        fibreG: n(v.fibreG), sodiumMg: n(v.sodiumMg), satFatG: n(v.satFatG), sugarG: n(v.sugarG),
      });
      onFood(food, food.portion);
    } catch (e) { setError(e instanceof ApiError ? e.message : "Impossible d'enregistrer cet aliment."); setBusy(false); }
  }

  const back = <button type="button" onClick={onCancel} className="mb-3 inline-flex min-h-10 items-center gap-1 text-sm font-semibold text-leaf"><Ico d={ICONS.chevL} size={16} />Recherche</button>;

  if (step === "consent") return (
    <div>
      {back}
      <h3 className="font-display text-xl font-bold">Avant ta première photo</h3>
      <ul className="mt-3 space-y-2 text-sm text-spruce/80">
        {["Ta photo est envoyée à notre fournisseur d'analyse (Anthropic, aux États-Unis) pour lire le tableau.",
          "On ne la garde pas. Notre fournisseur l'efface de ses systèmes dans les 30 jours.",
          "Tu vérifies chaque valeur avant d'enregistrer l'aliment.",
          "Tu peux retirer ton consentement en tout temps dans Compte."].map((t) => (
          <li key={t} className="flex gap-2"><Ico d={ICONS.check} size={18} className="mt-0.5 shrink-0 text-leaf" />{t}</li>
        ))}
      </ul>
      <label className="mt-4 flex items-start gap-3 text-sm font-semibold"><input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} className="mt-1 h-5 w-5 accent-[var(--leaf)]" />J&apos;accepte</label>
      <button type="button" disabled={!agree} onClick={async () => { await photoApi.consent(true).catch(() => {}); setStep("pick"); }} className="btn-primary mt-4 min-h-12 w-full">Continuer</button>
    </div>
  );

  if (step === "pick" || step === "busy") return (
    <div>
      {back}
      <h3 className="font-display text-xl font-bold">Photo de l&apos;étiquette</h3>
      <p className="mt-1 text-sm text-spruce/70">Cadre bien le tableau de la valeur nutritive, à plat et sans reflet.</p>
      {error && <p role="alert" className="mt-3 rounded-xl bg-[#fbeceb] px-4 py-3 text-sm text-[#8a2a20]">{error}</p>}
      <input ref={camera} type="file" accept="image/*" capture="environment" className="sr-only" onChange={(e) => read(e.target.files?.[0])} />
      <input ref={gallery} type="file" accept="image/*" className="sr-only" onChange={(e) => read(e.target.files?.[0])} />
      <div className="mt-4 grid gap-2">
        <button type="button" disabled={step === "busy"} onClick={() => camera.current?.click()} className="btn-primary min-h-12"><Ico d={ICONS.camera} size={18} />{step === "busy" ? "Lecture du tableau…" : "Prendre la photo"}</button>
        <button type="button" disabled={step === "busy"} onClick={() => gallery.current?.click()} className="btn-ghost min-h-11">Choisir une photo</button>
        <button type="button" disabled={step === "busy"} onClick={() => { setV(EMPTY); setPortion(""); setStep("review"); }} className="min-h-11 text-sm font-semibold text-spruce/70 underline">Entrer les valeurs à la main</button>
      </div>
    </div>
  );

  return (
    <form onSubmit={(e) => { e.preventDefault(); save(); }}>
      {back}
      <h3 className="font-display text-xl font-bold">Vérifie les valeurs</h3>
      <p className="mt-1 text-sm text-spruce/70">{serving ? `Pour la portion indiquée : ${serving}.` : "Pour la portion indiquée sur l'étiquette."} Corrige au besoin.</p>
      <label className="field mt-4"><span>Nom</span><input required maxLength={120} value={name} onChange={(e) => setName(e.target.value)} placeholder="Ex. Barre tendre avoine et miel" className="input" /></label>
      <div className="mt-3 grid grid-cols-2 gap-3">
        <label className="field"><span>Portion</span><input required inputMode="decimal" value={portion} onChange={(e) => setPortion(e.target.value)} className="input" /></label>
        <label className="field"><span>Unité</span>
          <select value={unit} onChange={(e) => setUnit(e.target.value as FoodUnit)} className="input"><option value="Gram">g</option><option value="Milliliter">ml</option></select>
        </label>
        {FIELDS.map(([k, label]) => (
          <label key={k} className="field"><span>{label}</span>
            <input inputMode="decimal" required={k === "kcal" || k === "proteinG" || k === "carbG" || k === "fatG"} value={v[k]} onChange={(e) => setV((x) => ({ ...x, [k]: e.target.value }))} className="input" />
          </label>
        ))}
      </div>
      {error && <p role="alert" className="mt-3 rounded-xl bg-[#fbeceb] px-4 py-3 text-sm text-[#8a2a20]">{error}</p>}
      <button type="submit" disabled={busy} className="btn-primary mt-4 min-h-12 w-full">Enregistrer dans Mes aliments</button>
    </form>
  );
}
