import { ArrowDown, Dumbbell, Utensils } from "lucide-react";

export function PlanByline({ author, sport = false }: { author?: string; sport?: boolean }) {
  const Icon = sport ? Dumbbell : Utensils;
  return (
    <div className="my-4 flex flex-wrap items-center justify-between gap-2">
      <div className="flex min-w-0 items-center gap-3">
        <span className="grid size-11 shrink-0 place-items-center rounded-full bg-spruce text-[#d2fc8f]"><Icon aria-hidden size={20} /></span>
        <div className="min-w-0">
          <p className="text-[11px] font-bold uppercase tracking-[.14em] text-spruce/70">{sport ? "Entraînement" : "Nutrition"}</p>
          <p className="font-display font-bold leading-tight [overflow-wrap:anywhere]">{author?.trim() || "I AM NUTRITION"}</p>
        </div>
      </div>
      <a href="#detail-plan" className="inline-flex min-h-11 items-center gap-1 rounded-full px-2 text-sm font-bold text-leaf-dark hover:underline">
        {sport ? "Voir les séances" : "Voir les repas"} <ArrowDown aria-hidden size={16} />
      </a>
    </div>
  );
}
