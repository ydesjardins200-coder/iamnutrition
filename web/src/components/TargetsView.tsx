import type { NutritionTargets } from "@/lib/api";
import { factor, grams, kcal, liters } from "@/lib/format";
import { MACRO_COLORS, MacroPlate } from "./MacroPlate";

function Range({ label, min, max, color }: { label: string; min: number; max: number; color: string }) {
  return (
    <div className="flex flex-col gap-1 border-t border-white/10 pt-3">
      <span className="flex items-center gap-2 text-sm text-sprout/80"><span className="h-2 w-2 rounded-full" style={{ background: color }} />{label}</span>
      <span className="font-display text-2xl font-bold tabular-nums">{grams(min)} à {grams(max)}</span>
    </div>
  );
}

export function TargetsView({ t }: { t: NutritionTargets }) {
  return (
    <div className="flex flex-col gap-4">
      <div className="grid items-center gap-8 rounded-[28px] bg-spruce p-6 text-white sm:grid-cols-[auto_1fr] sm:p-8">
        <MacroPlate proteinG={t.proteinRefG} carbG={t.carbG.mid} fatG={t.fatG.mid} size={200} stroke={22} className="mx-auto text-white">
          <span className="font-display text-4xl font-extrabold tabular-nums">{new Intl.NumberFormat("fr-CA", { maximumFractionDigits: 0 }).format(t.targetKcal)}</span>
          <span className="text-xs text-sprout/80">calories par jour</span>
        </MacroPlate>
        <div className="flex flex-col gap-3">
          <Range label="Protéines" min={t.proteinG.min} max={t.proteinG.max} color={MACRO_COLORS.protein} />
          <Range label="Glucides" min={t.carbG.min} max={t.carbG.max} color={MACRO_COLORS.carb} />
          <Range label="Lipides" min={t.fatG.min} max={t.fatG.max} color={MACRO_COLORS.fat} />
          <p className="pt-1 text-xs text-sprout/70">
            Métabolisme de base {kcal(t.bmrKcal)} × {factor(t.activityFactor)}
            {t.exerciseKcal > 0 && <> + exercices {kcal(t.exerciseKcal)}</>}
            {t.goalAdjustmentPct ? <> · ajusté de {t.goalAdjustmentPct > 0 ? "+" : "−"}{Math.round(Math.abs(t.goalAdjustmentPct) * 100)} % pour ton objectif</> : null}
          </p>
        </div>
      </div>
      {t.lowKcalAlert && (
        <div role="alert" className="flex gap-3 rounded-2xl border border-[#e9a23b]/40 bg-[#fcefd6] p-4 text-sm text-[#5c3a0a]">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" className="mt-0.5 shrink-0" aria-hidden><path d="M12 9v4M12 17h.01M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z" /></svg>
          <p><strong>Cible très basse.</strong> Elle est sous le seuil d&apos;alerte de {kcal(1200)} pour les femmes et {kcal(1500)} pour les hommes. Choisis un rythme plus graduel ou parle à un professionnel de la santé avant de la suivre.</p>
        </div>
      )}
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="card"><div className="text-sm text-muted">Eau</div><div className="font-display text-2xl font-bold">{liters(t.waterL)}</div><div className="text-xs text-muted">environ {Math.round(t.waterCups)} tasses de 250 ml</div></div>
        <div className="card"><div className="text-sm text-muted">Fibres</div><div className="font-display text-2xl font-bold">{grams(t.fibreG)}</div><div className="text-xs text-muted">par jour</div></div>
        <div className="card"><div className="text-sm text-muted">Sommeil</div><div className="font-display text-2xl font-bold">{t.sleepHours.min} à {t.sleepHours.max} h</div><div className="text-xs text-muted">par nuit</div></div>
      </div>
    </div>
  );
}
