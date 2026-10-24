/** Macro split as a stacked bar (protein = leaf, carbs = citrus, fat = plum), with labels. */
export function SplitBar({ protein, carb, fat, labels = true, className = "" }: { protein: number; carb: number; fat: number; labels?: boolean; className?: string }) {
  return (
    <div className={className}>
      <div className="flex h-2 overflow-hidden rounded-full bg-spruce/[0.08]" role="img" aria-label={`Protéines ${protein} %, glucides ${carb} %, lipides ${fat} %`}>
        <span style={{ width: `${protein}%` }} className="bg-leaf" />
        <span style={{ width: `${carb}%` }} className="bg-citrus" />
        <span style={{ width: `${fat}%` }} className="bg-plum" />
      </div>
      {labels && (
        <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-0.5 text-xs text-spruce/65" aria-hidden>
          <span>Protéines {protein} %</span><span>Glucides {carb} %</span><span>Lipides {fat} %</span>
        </div>
      )}
    </div>
  );
}

/** Share of calories per macro for given grams (rounded %). */
export function splitOf(proteinG: number, carbG: number, fatG: number) {
  const kcal = proteinG * 4 + carbG * 4 + fatG * 9;
  if (kcal <= 0) return { protein: 0, carb: 0, fat: 0 };
  return { protein: Math.round((proteinG * 400) / kcal), carb: Math.round((carbG * 400) / kcal), fat: Math.round((fatG * 900) / kcal) };
}
