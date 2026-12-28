"use client";

import Link from "next/link";
import type { NutritionTargets } from "@/lib/api";
import { FREE_FEATURES } from "@/lib/content";
import { MacroOrbit } from "../hero/MacroOrbit";
import { nf0, nf1, useTween } from "../hero/shared";
import { BrandPhone } from "../phone/BrandPhone";
import type { CalcInput } from "@/lib/calc";
import { EmailResults } from "./EmailResults";
import { referenceShares } from "./referenceShares";

const KCAL = { protein: 4, carb: 4, fat: 9 };

/**
 * Summary after a valid calculation. Every value comes from the engine (NutritionTargets):
 * target, BMR, daily expenditure, exercise, macro ranges, water, fibre. No made-up values.
 * Match the ring: share of the energy from the three references, independent of the daily target.
 */
export function CalculatorSummary({ t, stale, exerciseOn, onEdit, customPace = false, answers = null }: { t: NutritionTargets; stale: boolean; exerciseOn: boolean; onEdit: () => void; customPace?: boolean; answers?: CalcInput | null }) {
  const macros = [
    { key: "protein", label: "Protéines", g: t.proteinRefG, range: t.proteinG, kcal: t.proteinRefG * KCAL.protein, color: "#3e8e41", bg: "bg-[#e3f2df]", fg: "text-[#235c26]", icon: <LeafIcon /> },
    { key: "carb", label: "Glucides", g: t.carbG.mid, range: t.carbG, kcal: t.carbG.mid * KCAL.carb, color: "#e9a23b", bg: "bg-[#fcefd6]", fg: "text-[#7a4c0c]", icon: <GrainIcon /> },
    { key: "fat", label: "Lipides", g: t.fatG.mid, range: t.fatG, kcal: t.fatG.mid * KCAL.fat, color: "#7d5a86", bg: "bg-[#efe6f2]", fg: "text-[#5a3b65]", icon: <DropIcon /> },
  ];
  const shares = referenceShares(macros.map((m) => m.kcal));
  const adj = t.goalAdjustmentPct;
  const cups = Math.round(t.waterCups);

  return (
    <section aria-labelledby="bilan" className={`calc-in mt-14 transition-opacity ${stale ? "opacity-60" : ""}`}>
      <div className="relative rounded-[32px] p-5 sm:p-8">
        <span aria-hidden className="glass-3d-surface absolute inset-0 -z-10 rounded-[32px] [--glass-a:.62]" />
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2 id="bilan" className="font-display text-3xl font-bold text-spruce sm:text-4xl">Ton bilan personnalisé</h2>
            <p className="mt-1 text-spruce/75">Une estimation de tes besoins quotidiens, selon tes informations.</p>
          </div>
          <button type="button" onClick={onEdit} className="btn-ghost min-h-11 self-start bg-white/80 sm:self-auto">
            <PencilIcon /> Ajuster mes informations
          </button>
        </div>

        {t.lowKcalAlert && (
          <div role="alert" className="mt-5 flex gap-3 rounded-2xl border border-[#e9a23b]/40 bg-[#fcefd6] p-4 text-sm text-[#5c3a0a]">
            <WarnIcon />
            <p><strong>Cible très basse.</strong> Elle est sous le seuil d&apos;alerte (1 200 kcal pour les femmes, 1 500 kcal pour les hommes). Choisis un rythme plus graduel ou parle à un professionnel de la santé avant de la suivre.</p>
          </div>
        )}

        <div className="mt-6 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-12" aria-live="polite">
          {/* Energy */}
          <Card className="col-span-2 lg:col-span-4">
            <div className="flex items-center gap-3">
              <IconBubble className="bg-[#fcefd6] text-[#c46f12]"><FlameIcon /></IconBubble>
              <h3 className="font-semibold text-spruce">Calories par jour</h3>
            </div>
            <p className="mt-4 font-display text-5xl font-extrabold tabular-nums leading-none text-spruce"><Num v={t.targetKcal} /> <span className="text-2xl font-bold">kcal</span></p>
            <p className="mt-2 text-sm text-spruce/75">
              {adj === 0 ? "pour maintenir ton poids" : `ajusté de ${adj > 0 ? "+" : "−"}${Math.round(Math.abs(adj) * 100)} % pour ton objectif`}
            </p>
            <dl className="mt-5 space-y-2 border-t border-spruce/10 pt-4 text-sm">
              <Row label="Métabolisme de base" value={`${nf0.format(t.bmrKcal)} kcal`} />
              <Row label={`× niveau d'activité (${t.activityFactor.toLocaleString("fr-CA", { maximumFractionDigits: 3 })})`} value={`${nf0.format(t.bmrKcal * t.activityFactor)} kcal`} />
              {t.exerciseKcal > 0 && <Row label="+ exercice" value={`${nf0.format(t.exerciseKcal)} kcal`} />}
              <Row label="Dépense quotidienne" value={`${nf0.format(t.maintenanceKcal)} kcal`} strong />
            </dl>
          </Card>

          {/* Macros */}
          <Card className="col-span-2 lg:col-span-5">
            <h3 className="font-semibold text-spruce">Répartition indicative des macros</h3>
            <div className="mt-3 flex flex-col items-center gap-5 sm:flex-row">
              <div className="shrink-0 rounded-full bg-[radial-gradient(circle_at_40%_30%,rgba(255,255,255,.9),rgba(255,255,255,.35)_70%)] p-2.5 shadow-[inset_0_2px_8px_rgba(18,55,42,.14),0_20px_30px_-18px_rgba(18,55,42,.5)]">
                <MacroOrbit kcal={t.targetKcal} proteinG={t.proteinRefG} carbG={t.carbG.mid} fatG={t.fatG.mid} size={180} caption="kcal par jour" />
              </div>
              <ul className="w-full space-y-3">
                {macros.map((m, i) => (
                  <li key={m.key} className="grid grid-cols-[auto_1fr_auto] items-center gap-x-3">
                    <span className="h-3 w-3 rounded-full" style={{ background: m.color }} />
                    <span>
                      <span className="block font-semibold text-spruce">{m.label}</span>
                      <span className="block text-sm tabular-nums text-spruce/70">{nf0.format(m.g)} g · {nf0.format(m.kcal)} kcal</span>
                    </span>
                    <span className="font-display text-lg font-bold tabular-nums text-spruce">{shares[i]} %</span>
                  </li>
                ))}
              </ul>
            </div>
            <p className="mt-3 text-sm leading-snug text-spruce/75">Les pourcentages comparent les trois repères entre eux. Leur total en calories peut différer de ta cible.</p>
          </Card>

          {/* Water */}
          <Card className="col-span-2 lg:col-span-3">
            <div className="flex items-center gap-3">
              <IconBubble className="bg-[#e1f0f8] text-[#2f7fb0]"><WaterIcon /></IconBubble>
              <h3 className="font-semibold text-spruce">Eau</h3>
            </div>
            <p className="mt-4 font-display text-4xl font-extrabold tabular-nums text-spruce">{nf1.format(t.waterL)} L</p>
            <p className="text-sm text-spruce/75">environ {cups} verres de 250 ml par jour</p>
            <div className="mt-4 flex flex-wrap gap-1.5" aria-hidden>
              {Array.from({ length: Math.min(cups, 16) }, (_, i) => (
                <span key={i} className="relative h-8 w-5 overflow-hidden rounded-b-md rounded-t-sm border-2 border-[#7fb7d6]/70">
                  <span className="calc-fill absolute inset-x-0 bottom-0 h-[85%] bg-[linear-gradient(180deg,#9fd3ee,#4f9cc8)]" style={{ animationDelay: `${150 + i * 50}ms` }} />
                </span>
              ))}
            </div>
          </Card>

          {/* Macro tiles */}
          {macros.map((m) => (
            <Card key={m.key} className="col-span-1 lg:col-span-3" flat>
              <div className="flex items-center gap-3">
                <IconBubble className={`${m.bg} ${m.fg}`}>{m.icon}</IconBubble>
                <h3 className="font-semibold text-spruce">{m.label}</h3>
              </div>
              <p className="mt-3 font-display text-xl font-bold tabular-nums text-spruce sm:text-2xl">{nf0.format(m.range.min)} à {nf0.format(m.range.max)} g</p>
              <p className="text-sm text-spruce/70">par jour</p>
            </Card>
          ))}
          <Card className="col-span-1 lg:col-span-3" flat>
            {exerciseOn && t.exerciseKcal > 0 ? (
              <>
                <div className="flex items-center gap-3">
                  <IconBubble className="bg-sprout text-leaf"><RunIcon /></IconBubble>
                  <h3 className="font-semibold text-spruce">Dépense d&apos;exercice</h3>
                </div>
                <p className="mt-3 font-display text-xl font-bold tabular-nums text-spruce sm:text-2xl">≈ {nf0.format(t.exerciseKcal)} kcal</p>
                <p className="text-sm text-spruce/70">par jour, incluse dans ta dépense</p>
              </>
            ) : (
              <>
                <div className="flex items-center gap-3">
                  <IconBubble className="bg-sprout text-leaf"><FibreIcon /></IconBubble>
                  <h3 className="font-semibold text-spruce">Fibres</h3>
                </div>
                <p className="mt-3 font-display text-xl font-bold tabular-nums text-spruce sm:text-2xl">{nf0.format(t.fibreG)} g</p>
                <p className="text-sm text-spruce/70">par jour · sommeil : {t.sleepHours.min} à {t.sleepHours.max} h</p>
              </>
            )}
          </Card>
        </div>
        <p className="mt-4 text-center text-xs text-spruce/65">Estimation basée sur l&apos;équation de Mifflin-St Jeor. Ces recommandations générales ne remplacent pas l&apos;avis d&apos;un professionnel de la santé.</p>
      </div>

      {/* Call to action */}
      <div className="relative mt-8 overflow-hidden rounded-[32px] bg-spruce p-6 text-white shadow-[0_34px_60px_-36px_rgba(18,55,42,.7)] sm:p-10">
        <div className="grid items-center gap-8 lg:grid-cols-[1.2fr_auto_1fr]">
          <div>
            <p className="flex items-center gap-2 font-semibold text-[#9fdc76]"><LeafIcon /> Passe à l&apos;action</p>
            <h2 className="mt-2 font-display text-3xl font-bold leading-tight sm:text-4xl">Suis tes progrès au quotidien</h2>
            <p className="mt-3 max-w-lg text-sprout/85">Crée ton compte gratuit pour tenir ton journal alimentaire et suivre ton poids et tes habitudes.</p>
            {customPace && !stale && (
              <p className="mt-3 text-sm leading-relaxed text-white">Tu as essayé un rythme personnalisé. Ton profil utilisera le rythme recommandé pour ton objectif. Ta cible de calories pourrait changer.</p>
            )}
            <Link href="/inscription" className="btn-light mt-6 min-h-12 !px-6">Commencer gratuitement <Arrow /></Link>
            {answers && !stale && <EmailResults answers={answers} />}
          </div>
          {/* Phone with the user's real values */}
          <div aria-hidden className="mx-auto hidden [zoom:0.62] sm:block lg:[zoom:0.58]">
            <BrandPhone title="Aujourd'hui" subtitle="Tes cibles" tab="today">
              <div className="rounded-2xl bg-spruce p-3 text-white">
                <div className="font-display text-2xl font-bold">{nf0.format(t.targetKcal)} kcal</div>
                <div className="text-[10px] text-sprout/80">cible quotidienne</div>
              </div>
              {macros.map((m, i) => (
                <div key={m.key} className="rounded-xl bg-white px-3 py-2 ring-1 ring-spruce/5">
                  <div className="flex justify-between text-[11px]"><span className="font-semibold">{m.label}</span><span className="tabular-nums">{nf0.format(m.g)} g</span></div>
                  <div className="mt-1 h-1.5 rounded-full bg-spruce/10"><div className="h-full rounded-full" style={{ width: `${Math.min(100, shares[i] * 1.6)}%`, background: m.color }} /></div>
                </div>
              ))}
              <div className="rounded-xl bg-[#e1f0f8] px-3 py-2 text-[11px] font-semibold text-[#1d5a80]">Eau : {nf1.format(t.waterL)} L</div>
            </BrandPhone>
          </div>
          <ul className="space-y-2.5">
            {FREE_FEATURES.map((x) => (
              <li key={x} className="flex gap-3 text-sprout/90">
                <span className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-[#9fdc76] text-spruce"><svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="m5 12 5 5L20 7" /></svg></span>
                {x}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}

function Num({ v }: { v: number }) { const x = useTween(v, 700); return <>{nf0.format(x)}</>; }

function Card({ children, className = "", flat = false }: { children: React.ReactNode; className?: string; flat?: boolean }) {
  return (
    <div className={`rounded-[24px] border border-line p-4 sm:p-5 ${flat ? "bg-paper/70" : "bg-paper"} ${className}`}>
      {children}
    </div>
  );
}

function Row({ label, value, strong = false }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className={`flex justify-between gap-3 ${strong ? "border-t border-spruce/10 pt-2 font-semibold text-spruce" : "text-spruce/75"}`}>
      <dt>{label}</dt><dd className="tabular-nums">{value}</dd>
    </div>
  );
}

const IconBubble = ({ children, className }: { children: React.ReactNode; className: string }) => (
  <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-2xl ${className}`}>{children}</span>
);

const ic = { width: 20, height: 20, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round" as const, strokeLinejoin: "round" as const, "aria-hidden": true };
const FlameIcon = () => <svg {...ic}><path d="M12 21c-3.9 0-6.5-2.6-6.5-6 0-3.7 3-5.6 3.6-9.2 2 1.3 3 3.2 3 5 1-.6 1.7-1.6 1.9-2.8 2 1.6 4.5 4.2 4.5 7 0 3.4-2.6 6-6.5 6Z" /></svg>;
const WaterIcon = () => <svg {...ic}><path d="M12 3.5s6 6.4 6 10.5a6 6 0 0 1-12 0c0-4.1 6-10.5 6-10.5Z" /></svg>;
const LeafIcon = () => <svg {...ic} width={18} height={18}><path d="M5 19c0-8 5.5-13 14-14-.5 8.5-5.5 13.5-14 14Z" /><path d="M5 19c3-4 6-7 10-9" /></svg>;
const GrainIcon = () => <svg {...ic}><path d="M12 21V9M12 9c-2-1-3-3-3-5 2 0 3 2 3 5Zm0 0c2-1 3-3 3-5-2 0-3 2-3 5Zm0 5c-2-1-3.5-2.5-3.5-4.5 2 .3 3.5 2 3.5 4.5Zm0 0c2-1 3.5-2.5 3.5-4.5-2 .3-3.5 2-3.5 4.5Z" /></svg>;
const DropIcon = () => <svg {...ic}><path d="M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11Z" /></svg>;
const RunIcon = () => <svg {...ic}><circle cx="14" cy="4.5" r="1.8" /><path d="m6 21 3.5-5.5 3 2.5V22M9.5 15.5 11 10l-3 1-2 3M11 10l3.5 1 2 3.5 3 .5" /></svg>;
const FibreIcon = () => <svg {...ic}><path d="M12 21V8M8 12c0-3 2-5 4-6 2 1 4 3 4 6M6 17c1-2 3-3 6-3s5 1 6 3" /></svg>;
const PencilIcon = () => <svg {...ic} width={16} height={16}><path d="M4 20h4L19 9l-4-4L4 16Z" /><path d="m13.5 6.5 4 4" /></svg>;
const WarnIcon = () => <svg {...ic} className="mt-0.5 shrink-0"><path d="M12 9v4M12 17h.01M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z" /></svg>;
const Arrow = () => <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M5 12h14M13 6l6 6-6 6" /></svg>;
