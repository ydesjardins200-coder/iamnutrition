"use client";

import { useEffect, useState } from "react";
import { assistApi, type Equivalent, type Equivalents, type Food, type FoodGroup } from "@/lib/api";
import { unitOf } from "@/lib/format";
import { FoodTile, splitFoodName } from "./FoodVisual";
import { Skeleton, nf0, nf1 } from "./ui";

const KEY: Record<FoodGroup, string> = { Protein: "protéines", Carb: "glucides", Fat: "lipides" };

/**
 * "Remplacer": foods of the same group that bring as much of the key macro (protein, carbs or fat), with the
 * quantity already worked out and the calorie difference. One tap picks one.
 */
export function SwapList({ food, quantity, group, onPick, busy = false }: {
  food: Food; quantity: number; group?: FoodGroup; busy?: boolean;
  onPick: (e: Equivalent) => void;
}) {
  const [data, setData] = useState<Equivalents | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    setData(null); setFailed(false);
    assistApi.equivalents(food.id, quantity, group).then(setData).catch(() => setFailed(true));
  }, [food.id, quantity, group]);

  if (failed) return <p className="text-sm text-spruce/65">Impossible de trouver des équivalents pour le moment.</p>;
  if (!data) return <div className="space-y-2" role="status" aria-label="Chargement">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-[64px] !rounded-2xl" />)}</div>;
  const g = data.group;
  return (
    <div>
      <p className="text-sm text-spruce/70">
        Même apport en {KEY[g]} : <b className="text-spruce tabular-nums">{nf1.format(data.keyMacroG)} g</b> · {nf0.format(data.original.kcal)} kcal maintenant
      </p>
      {data.items.length === 0 ? (
        <p className="mt-3 rounded-2xl bg-white px-4 py-4 text-sm text-spruce/65">Aucun équivalent assez proche dans la liste. Cherche un autre aliment.</p>
      ) : (
        <ul className="mt-3 overflow-hidden rounded-[20px] bg-white ring-1 ring-spruce/[0.05]">
          {data.items.map((e) => {
            const n = splitFoodName(e.food.name);
            const diff = Math.round(e.nutrients.kcal - data.original.kcal);
            return (
              <li key={e.food.id} className="border-b border-spruce/[0.06] last:border-0">
                <button type="button" disabled={busy} onClick={() => onPick(e)}
                  aria-label={`${e.food.name}, ${nf1.format(e.quantity)} ${unitOf(e.food)}, ${nf0.format(e.nutrients.kcal)} kcal`}
                  className="flex min-h-[64px] w-full items-center gap-3 px-3.5 py-2.5 text-left transition-colors hover:bg-sprout/30 disabled:opacity-60">
                  <FoodTile group={e.food.group} image={e.food.imageUrl} size={40} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className="truncate font-bold">{n.title}</span>
                      {e.usual && <span className="shrink-0 rounded-full bg-[#eef5fb] px-1.5 py-0.5 text-[11px] font-bold text-[#1d4f7a]">Habituel</span>}
                    </div>
                    <div className="truncate text-[13px] text-spruce/60">{nf1.format(e.quantity)} {unitOf(e.food)}{n.detail && ` · ${n.detail}`}</div>
                  </div>
                  <div className="shrink-0 text-right">
                    <div className="font-bold tabular-nums">{nf0.format(e.nutrients.kcal)}</div>
                    <div className={`text-[11.5px] font-bold tabular-nums ${Math.abs(diff) < 15 ? "text-spruce/45" : diff < 0 ? "text-leaf" : "text-[#a5631a]"}`}>
                      {Math.abs(diff) < 15 ? "≈ pareil" : `${diff > 0 ? "+" : "−"}${nf0.format(Math.abs(diff))} kcal`}
                    </div>
                  </div>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
