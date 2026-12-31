"use client";

import { useEffect, useState } from "react";
import { api, type Food } from "@/lib/api";
import { unitOf } from "@/lib/format";
import { FoodTile } from "./FoodVisual";
import { nf0 } from "./ui";

export function Plate({ src, example = false }: { src: string; example?: boolean }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={src} alt={example ? "Exemple de repas vu de haut" : "Ta photo du repas"} className={example ? "h-48 w-full object-cover" : "max-h-56 w-full rounded-2xl bg-black/20 object-contain"} />
  );
}

export function PhotoCorrections({ initial, choose, close }: {
  initial: string; choose: (food: Food) => void; close: () => void;
}) {
  const [query, setQuery] = useState(initial);
  const [list, setList] = useState<Food[] | null>(null);
  const [error, setError] = useState(false);
  const term = query.trim();
  useEffect(() => {
    if (term.length < 2) return;
    let live = true;
    const timer = setTimeout(() => {
      api.searchFoods(term).then(result => { if (live) setList(result); })
        .catch(() => { if (live) setError(true); });
    }, 250);
    return () => { live = false; clearTimeout(timer); };
  }, [term]);

  return (
    <div className="mt-2 rounded-2xl bg-sprout p-3">
      <div className="flex items-center gap-2">
        <input type="search" aria-label="Chercher un aliment" autoFocus placeholder="Ex. huile d’olive"
          value={query} onChange={e => {
            if (term !== e.target.value.trim()) { setList(null); setError(false); }
            setQuery(e.target.value);
          }}
          className="min-h-12 w-full min-w-0 rounded-xl bg-white px-3 text-base ring-1 ring-spruce/15" />
        <button type="button" className="min-h-11 text-sm font-bold" onClick={close}>Annuler</button>
      </div>
      {term.length >= 2 && (error ? <p role="alert">Recherche indisponible. Réessaie dans un instant.</p>
        : !list?.length ? <p role="status" className="mt-2 text-sm">{list ? "Aucun résultat. Essaie un autre nom." : "Recherche…"}</p>
        : <ul className="mt-2 max-h-60 overflow-y-auto">
          {list.map(food => <li key={food.id}>
            <button type="button" onClick={() => choose(food)} className="flex min-h-14 w-full items-center gap-2 rounded-xl p-2 text-left hover:bg-white">
              <FoodTile group={food.group} image={food.imageUrl} size={36} />
              <span className="min-w-0 text-sm font-semibold [overflow-wrap:anywhere]">{food.name}
                <span className="block text-xs font-normal">{nf0.format(food.kcal)} kcal pour {food.portion} {unitOf(food)}</span>
              </span>
            </button>
          </li>)}
        </ul>)}
    </div>
  );
}
