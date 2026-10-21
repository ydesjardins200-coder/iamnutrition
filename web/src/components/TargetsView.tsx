import type { NutritionTargets } from "@/lib/api";
import { factor, grams, kcal, liters } from "@/lib/format";

function MacroBar({ label, min, max, color }: { label: string; min: number; max: number; color: string }) {
  return (
    <div className="card flex flex-col gap-2">
      <div className="flex items-center gap-2 text-sm font-medium text-muted">
        <span className="h-2.5 w-2.5 rounded-full" style={{ background: color }} />
        {label}
      </div>
      <div className="text-2xl font-bold tabular-nums">
        {grams(min)} <span className="text-base font-medium text-muted">à</span> {grams(max)}
      </div>
      <div className="text-xs text-muted">par jour</div>
    </div>
  );
}

export function TargetsView({ t }: { t: NutritionTargets }) {
  return (
    <div className="flex flex-col gap-4">
      <div className="card flex flex-col gap-1 bg-brand text-white !border-brand">
        <div className="text-sm opacity-90">Apport calorique recommandé</div>
        <div className="text-4xl font-extrabold tabular-nums">{kcal(t.targetKcal)}</div>
        <div className="text-xs opacity-80">
          Métabolisme de base {kcal(t.bmrKcal)} × {factor(t.activityFactor)}
          {t.exerciseKcal > 0 && <> + exercices {kcal(t.exerciseKcal)}</>}
        </div>
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        <MacroBar label="Protéines" min={t.proteinG.min} max={t.proteinG.max} color="#2e7d32" />
        <MacroBar label="Glucides" min={t.carbG.min} max={t.carbG.max} color="#c9a227" />
        <MacroBar label="Lipides" min={t.fatG.min} max={t.fatG.max} color="#6d8f7a" />
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="card">
          <div className="text-sm text-muted">Eau</div>
          <div className="text-xl font-bold">{liters(t.waterL)}</div>
          <div className="text-xs text-muted">≈ {Math.round(t.waterCups)} tasses de 250 ml</div>
        </div>
        <div className="card">
          <div className="text-sm text-muted">Fibres</div>
          <div className="text-xl font-bold">{grams(t.fibreG)}</div>
          <div className="text-xs text-muted">par jour</div>
        </div>
        <div className="card">
          <div className="text-sm text-muted">Sommeil</div>
          <div className="text-xl font-bold">{t.sleepHours.min} à {t.sleepHours.max} h</div>
          <div className="text-xs text-muted">par nuit</div>
        </div>
      </div>
    </div>
  );
}
