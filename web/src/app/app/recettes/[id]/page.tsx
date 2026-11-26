"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { FoodTile } from "@/components/app/FoodVisual";
import { PhotoCard } from "@/components/app/PhotoCard";
import { ErrorNote, ICONS, Ico, MEAL_LABEL, Spinner, nf0, nf1 } from "@/components/app/ui";
import { useMe } from "@/components/MeProvider";
import { api, recipesApi, type MealType, type RecipePage } from "@/lib/api";
import { todayISO } from "@/lib/day";
import { unitOf } from "@/lib/format";

const MEALS: MealType[] = ["Breakfast", "Lunch", "Dinner", "Snack"];
const TONES = ["coral", "amber", "plum", "teal", "leaf"] as const;
function mealNow(): MealType {
  const h = new Date().getHours();
  return h < 10 ? "Breakfast" : h < 14 ? "Lunch" : h < 17 ? "Snack" : h < 21 ? "Dinner" : "Snack";
}

/** One I AM NUTRITION recipe: values per portion, ingredients, steps; log a portion or copy it to adjust. */
export default function RecipeView() {
  const { id } = useParams<{ id: string }>();
  const { me } = useMe();
  const router = useRouter();
  const [r, setR] = useState<RecipePage | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [meal, setMeal] = useState<MealType>(mealNow);
  const [state, setState] = useState<"idle" | "busy" | "added">("idle");
  useEffect(() => { recipesApi.get(Number(id)).then(setR).catch(() => setError("Recette introuvable.")); }, [id]);

  if (error) return <><Back /><ErrorNote>{error}</ErrorNote></>;
  if (!r) return <Spinner />;
  const f = r.recipe.food;
  const steps = (r.instructions ?? "").split("\n").map((s) => s.trim()).filter(Boolean);

  async function add() {
    setState("busy"); setError(null);
    try { await api.addEntry({ date: todayISO(), meal, foodId: f.id, quantity: 1 }); setState("added"); }
    catch (e) { setError(e instanceof Error ? e.message : "L'ajout n'a pas fonctionné."); setState("idle"); }
  }
  async function copy() {
    try { const c = await recipesApi.copy(f.id); router.push(`/app/aliments/recette?id=${c.food.id}`); }
    catch (e) { setError(e instanceof Error ? e.message : "La copie n'a pas fonctionné."); }
  }

  return (
    <>
      <Back />
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_340px] lg:items-start">
        <div className="space-y-4">
          <PhotoCard eager heading="h1" image={f.imageUrl} tone={TONES[f.id % 5]} icon={ICONS.book} title={f.name}
            tags={["I AM NUTRITION", ...(r.prepMinutes ? [`${r.prepMinutes} min`] : [])]}
            meta={[{ icon: ICONS.flame, text: `${nf0.format(f.kcal)} kcal / portion` }, { icon: ICONS.user, text: `${nf1.format(r.recipe.servings)} portion${r.recipe.servings > 1 ? "s" : ""}` }]} />
          {r.description && <p className="text-[17px] leading-relaxed text-spruce/80">{r.description}</p>}

          <section aria-labelledby="ing" className="rounded-[24px] bg-white ring-1 ring-spruce/[0.05]">
            <h2 id="ing" className="px-5 pt-4 font-display text-lg font-bold">Ingrédients <span className="text-sm font-semibold text-spruce/55">pour {nf1.format(r.recipe.servings)} portion{r.recipe.servings > 1 ? "s" : ""}</span></h2>
            <ul className="mt-2 divide-y divide-spruce/[0.07]">
              {r.recipe.ingredients.map((i, k) => (
                <li key={k} className="flex items-center gap-3 px-5 py-2.5">
                  <FoodTile group={i.food.group} image={i.food.imageUrl} size={40} />
                  <span className="min-w-0 flex-1 truncate font-medium">{i.food.name}</span>
                  <span className="shrink-0 text-sm font-semibold tabular-nums text-spruce/70">{nf1.format(i.quantity)} {unitOf(i.food)}</span>
                </li>
              ))}
            </ul>
          </section>
          {steps.length > 0 && (
            <section aria-labelledby="steps" className="rounded-[24px] bg-white p-5 ring-1 ring-spruce/[0.05]">
              <h2 id="steps" className="font-display text-lg font-bold">Préparation</h2>
              <ol className="mt-3 space-y-3">
                {steps.map((s, k) => (
                  <li key={k} className="flex gap-3">
                    <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-sprout text-sm font-bold text-leaf-dark">{k + 1}</span>
                    <span className="pt-0.5 leading-relaxed">{s}</span>
                  </li>
                ))}
              </ol>
            </section>
          )}
        </div>

        <section aria-labelledby="portion" className="rounded-[24px] bg-white p-5 ring-1 ring-spruce/[0.05] lg:sticky lg:top-8">
          <h2 id="portion" className="font-display text-lg font-bold">Une portion</h2>
          <p className="mt-2"><span className="font-display text-4xl font-bold tabular-nums">{nf0.format(f.kcal)}</span> <span className="text-spruce/60">kcal</span></p>
          <dl className="mt-3 grid grid-cols-3 gap-2 text-sm">
            {([["Protéines", f.proteinG], ["Glucides", f.carbG], ["Lipides", f.fatG]] as const).map(([l, g]) => <div key={l}><dt className="text-spruce/60">{l}</dt><dd className="font-semibold tabular-nums">{nf0.format(g)} g</dd></div>)}
          </dl>
          {me.hasProfile && (
            <>
              <div role="radiogroup" aria-label="Repas" className="mt-4 grid grid-cols-4 gap-1 rounded-2xl bg-spruce/[0.05] p-1">
                {MEALS.map((m) => <button key={m} type="button" role="radio" aria-checked={meal === m} onClick={() => { setMeal(m); setState("idle"); }}
                  className={`min-h-10 rounded-xl text-[12.5px] font-semibold ${meal === m ? "bg-white text-spruce shadow" : "text-spruce/60"}`}>{MEAL_LABEL[m]}</button>)}
              </div>
              {state === "added"
                ? <Link href="/app/journal" className="btn-primary mt-3 min-h-12 w-full justify-center"><Ico d={ICONS.check} size={18} />Ajouté · voir mon journal</Link>
                : <button type="button" onClick={add} disabled={state === "busy"} className="btn-primary mt-3 min-h-12 w-full justify-center">
                    {state === "busy" ? "Ajout…" : `Ajouter 1 portion ${meal === "Snack" ? "aux collations" : `au ${MEAL_LABEL[meal].toLowerCase()}`}`}</button>}
              <button type="button" onClick={copy} className="mt-2 min-h-11 w-full rounded-full text-sm font-semibold text-leaf hover:bg-sprout/40">
                <Ico d={ICONS.copy} size={16} className="mr-1.5 inline" />Copier dans mes recettes pour l&apos;adapter</button>
            </>
          )}
        </section>
      </div>
    </>
  );
}

function Back() {
  return <Link href="/app/recettes" className="mb-3 inline-flex min-h-10 items-center gap-1 text-sm font-semibold text-leaf"><Ico d={ICONS.chevL} size={16} />Recettes</Link>;
}
