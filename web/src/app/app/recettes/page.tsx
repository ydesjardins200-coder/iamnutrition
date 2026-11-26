"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { PhotoCard } from "@/components/app/PhotoCard";
import { EmptyState, ErrorNote, ICONS, Ico, PageHead, Skeleton, nf0 } from "@/components/app/ui";
import { recipesApi, type RecipeCard } from "@/lib/api";

const TONES = ["coral", "amber", "plum", "teal", "leaf"] as const;

/** Recipes from the I AM NUTRITION team, with the member's own recipes one tap away. */
export default function Recipes() {
  const [list, setList] = useState<RecipeCard[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => { recipesApi.list().then(setList).catch(() => setError("Impossible de charger les recettes.")); }, []);
  return (
    <>
      <PageHead title="Recettes" sub="Nos recettes, calculées avec la même liste d'aliments que ton journal. Note une portion en un geste."
        action={<Link href="/app/aliments?onglet=recettes" className="app-press btn-ghost min-h-11 border-spruce/15 bg-white !px-4"><Ico d={ICONS.book} size={17} />Mes recettes</Link>} />
      {error && <ErrorNote>{error}</ErrorNote>}
      {!list ? <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="aspect-[4/3] !rounded-[28px]" />)}</div>
        : list.length === 0 ? (
          <EmptyState icon={ICONS.book} title="Les recettes arrivent bientôt"
            actions={<Link href="/app/aliments/recette" className="btn-primary min-h-11 !px-5"><Ico d={ICONS.plus} size={18} />Créer ma recette</Link>}>
            En attendant, crée tes propres recettes : l&apos;app calcule les valeurs par portion.
          </EmptyState>
        ) : (
          <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {list.map((r, i) => (
              <li key={r.food.id} className="app-rise" style={{ animationDelay: `${i * 0.04}s` }}>
                <PhotoCard compact eager={i === 0} href={`/app/recettes/${r.food.id}`} image={r.food.imageUrl} tone={TONES[r.food.id % 5]} icon={ICONS.book} title={r.food.name}
                  tags={[...(r.prepMinutes ? [`${r.prepMinutes} min`] : []), ...(r.food.proteinG >= 25 ? ["Protéines+"] : []), ...(r.food.kcal <= 400 ? ["Léger"] : [])]}
                  meta={[{ icon: ICONS.flame, text: `${nf0.format(r.food.kcal)} kcal` }, { icon: ICONS.check, text: `${nf0.format(r.food.proteinG)} g de protéines` }]} />
                {r.description && <p className="mt-1.5 line-clamp-2 px-1 text-sm text-spruce/65">{r.description}</p>}
              </li>
            ))}
          </ul>
        )}
    </>
  );
}
