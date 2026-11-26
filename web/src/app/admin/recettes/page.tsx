"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { PhotoCard } from "@/components/app/PhotoCard";
import { EmptyState, ErrorNote, ICONS, Ico, PageHead, Skeleton, nf0 } from "@/components/app/ui";
import { contentApi, type AdminRecipeRow } from "@/lib/api";

const TONES = ["coral", "amber", "plum", "teal", "leaf"] as const;

/** Recipes published by I AM NUTRITION: every member sees them (Recettes), finds them in the search and can copy them. */
export default function AdminRecipes() {
  const [list, setList] = useState<AdminRecipeRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => { contentApi.recipes().then(setList).catch(() => setError("Impossible de charger les recettes.")); }, []);
  return (
    <>
      <PageHead title="Recettes" sub="Les recettes signées I AM NUTRITION. Une fois publiées, tous les membres les voient et peuvent les noter au journal."
        action={<Link href="/admin/recettes/nouveau" className="btn-primary min-h-11 !px-5"><Ico d={ICONS.plus} size={18} />Nouvelle recette</Link>} />
      {error && <ErrorNote>{error}</ErrorNote>}
      {!list ? <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="aspect-[4/3] !rounded-[28px]" />)}</div>
        : list.length === 0 ? <EmptyState icon={ICONS.book} title="Aucune recette">Écris la première : ingrédients, portions, étapes. Les valeurs sont calculées à partir de la liste d&apos;aliments.</EmptyState>
        : (
          <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {list.map(({ card: r, isActive }) => (
              <li key={r.food.id}>
                <PhotoCard compact href={`/admin/recettes/${r.food.id}`} image={r.food.imageUrl} tone={TONES[r.food.id % 5]} icon={ICONS.book} title={r.food.name}
                  tags={[isActive ? "Publiée" : "Brouillon", ...(r.prepMinutes ? [`${r.prepMinutes} min`] : [])]}
                  meta={[{ icon: ICONS.flame, text: `${nf0.format(r.food.kcal)} kcal / portion` }, { icon: ICONS.check, text: `${nf0.format(r.food.proteinG)} g de protéines` }]} />
              </li>
            ))}
          </ul>
        )}
    </>
  );
}
