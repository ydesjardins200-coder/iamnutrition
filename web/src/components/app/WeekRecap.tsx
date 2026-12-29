"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { api, type UnitSystem, type WeekRecap } from "@/lib/api";
import { addDays, fromISO, shortDate, todayISO } from "@/lib/day";
import { unitLabel } from "@/lib/format";
import { MICRO_INFO } from "@/lib/micronutrients";
import { ICONS, Ico, fmtWeightDelta, nf0, nf1, useMounted } from "./ui";
import { upgradeHref } from "@/lib/carry";
import { LockLink } from "./PremiumPrompts";

/** The days of the week that count: all seven, or from the member's first day in a first week. */
const countable = (r: WeekRecap) => Array.from({ length: 7 }, (_, i) => addDays(r.from, i)).filter((d) => !r.since || d >= r.since);

/**
 * Weekly recap (last 7 days). compact = banner on the Today page (Sunday and Monday).
 * On the full card, each day is a button: touching it takes that day out of the averages (or puts it back),
 * e.g. to see the weekdays without the weekend. The weight and the tip stay those of the whole week.
 */
export function WeekRecapCard({ unit, compact = false }: { unit: UnitSystem; compact?: boolean }) {
  const [r, setR] = useState<WeekRecap | null>(null);
  const [logged, setLogged] = useState<Set<string> | null>(null);
  /** The days counted (null = the 7 days). */
  const [picked, setPicked] = useState<Set<string> | null>(null);
  const [failed, setFailed] = useState(false);
  const ask = useRef(0);
  useEffect(() => {
    api.weekRecap(todayISO()).then((x) => {
      setR(x);
      if (!compact) api.journalDays(x.from, x.to).then((l) => setLogged(new Set(l))).catch(() => {});
    }).catch(() => {});
  }, [compact]);
  if (!r) return null;

  function pick(next: Set<string> | null) {
    if (!r) return;
    const sel = next && next.size < countable(r).length ? next : null;
    setPicked(sel);
    setFailed(false);
    const n = ++ask.current; // only the last answer counts when several days are touched quickly
    api.weekRecap(r.to, sel ? [...sel] : undefined).then((x) => { if (ask.current === n) setR(x); }).catch(() => { if (ask.current === n) setFailed(true); });
  }
  function toggle(d: string) {
    const all = countable(r!);
    if (!all.includes(d)) return; // a day before the member arrived
    const next = new Set(picked ?? all);
    if (next.has(d)) { if (next.size === 1) return; next.delete(d); } else next.add(d);
    pick(next);
  }
  if (compact && r.daysLogged === 0) return null;

  if (compact) return (
    <section className="app-rise mt-4 flex flex-wrap items-center gap-4 rounded-[24px] bg-sprout-2 p-5 sm:p-6">
      <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-white text-leaf-dark"><Ico d={ICONS.progress} size={22} /></span>
      <div className="min-w-[220px] flex-1">
        <h2 className="font-display text-lg font-bold">Ton bilan de la semaine est prêt</h2>
        <p className="mt-0.5 text-sm text-spruce/75">{r.daysLogged} jour{r.daysLogged > 1 ? "s" : ""} noté{r.daysLogged > 1 ? "s" : ""} sur {r.since ? r.daysSelected : 7}. {r.tip}</p>
      </div>
      <Link href="/app/progres#bilan" className="app-press inline-flex min-h-11 items-center gap-1 rounded-full bg-spruce px-5 text-sm font-bold text-white hover:bg-spruce-2">Voir le bilan<Ico d={ICONS.chevR} size={16} /></Link>
    </section>
  );

  const days = Array.from({ length: 7 }, (_, i) => addDays(r.from, i));
  // A first week counts from the member's first day: the days before it stay on the strip, but outside the count.
  const mine = countable(r);
  const rows: { label: string; value: string; target?: string; pct: number; note?: string; color: string }[] = [];
  if (r.avgKcal !== null && r.targetKcal) rows.push({ label: "Calories, moyenne par jour", value: `${nf0.format(r.avgKcal)} kcal`, target: `cible ${nf0.format(r.targetKcal)}`, pct: r.avgKcal / r.targetKcal, note: `${r.daysOnTarget} jour${r.daysOnTarget > 1 ? "s" : ""} dans la cible`, color: "#3e8e41" });
  if (r.avgProteinG !== null && r.targetProteinG) rows.push({ label: "Protéines, moyenne par jour", value: `${nf0.format(r.avgProteinG)} g`, target: `cible ${nf0.format(r.targetProteinG)} g`, pct: r.avgProteinG / r.targetProteinG, note: r.daysProteinOk > 0 ? `Cible atteinte ${r.daysProteinOk} jour${r.daysProteinOk > 1 ? "s" : ""}` : "Cible pas encore atteinte cette semaine", color: "#2f7232" });
  rows.push({ label: "Eau, moyenne par jour", value: `${nf1.format(r.avgWaterCups)} verres`, target: `objectif ${nf0.format(r.waterTargetCups)}`, pct: r.waterTargetCups ? r.avgWaterCups / r.waterTargetCups : 0, color: "#2f7fc1" });
  rows.push({ label: "Habitudes cochées", value: `${r.habitsDone} / ${r.habitsPossible}`, pct: r.habitsPossible ? r.habitsDone / r.habitsPossible : 0, color: "#e9a23b" });

  return (
    <section aria-labelledby="bilan" className="app-rise mb-4 scroll-mt-24 overflow-hidden rounded-[28px] bg-white shadow-[0_1px_2px_rgba(18,55,42,.06),0_8px_24px_-16px_rgba(18,55,42,.28)]">
      <div className="bg-spruce px-5 pb-6 pt-5 text-white sm:px-7 sm:pt-6">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="bilan" className="font-display text-xl font-bold">{picked ? `Bilan de ${picked.size} jour${picked.size > 1 ? "s" : ""} sur ${mine.length}` : mine.length === 7 ? "Bilan des 7 derniers jours" : mine.length === 1 ? "Bilan de ta première journée" : `Bilan de tes ${mine.length} premiers jours`}</h2>
          <span className="text-sm text-[#c9e3b8]">{mine.length === 1 ? shortDate(r.to) : `${shortDate(mine[0])} au ${shortDate(r.to)}`}</span>
        </div>
        <div className="mt-4 flex flex-wrap items-end justify-between gap-4">
          <div>
            <div className="font-display text-[3rem] font-extrabold leading-none tracking-tight tabular-nums">{r.daysLogged} / {r.daysSelected}</div>
            <div className="mt-1 text-sm text-[#c9e3b8]">jours notés{r.streak > 1 ? ` · série de ${r.streak} jours` : ""}</div>
          </div>
          <ol className="flex gap-0.5" aria-label="Jours comptés dans le bilan">
            {days.map((d) => {
              const on = logged?.has(d) ?? false;
              const before = !mine.includes(d);
              const counted = !before && (picked ? picked.has(d) : true);
              return (
                <li key={d}>
                  <button type="button" aria-pressed={counted} aria-disabled={before || undefined} onClick={() => toggle(d)}
                    aria-label={`${fromISO(d).toLocaleDateString("fr-CA", { weekday: "long", day: "numeric" })}, ${before ? "avant ton inscription" : on ? "noté" : "non noté"}`}
                    className={`flex min-h-14 w-10 flex-col items-center justify-center gap-1 rounded-xl ${before ? "cursor-default opacity-45" : "app-press"}`}>
                    <span className={`grid h-9 w-9 place-items-center rounded-full text-xs font-bold ${before ? "text-white/60" : !counted ? "border border-dashed border-white/45 text-white/70" : on ? "bg-[#a6dc8c] text-spruce" : "bg-white/10 text-white/60"}`}>
                      {on ? <Ico d={ICONS.check} size={15} /> : fromISO(d).getDate()}
                    </span>
                    <span className="text-[11px] text-white/60" aria-hidden>{fromISO(d).toLocaleDateString("fr-CA", { weekday: "narrow" }).toUpperCase()}</span>
                  </button>
                </li>
              );
            })}
          </ol>
        </div>
        <p className="mt-3 flex min-h-11 flex-wrap items-center gap-x-3 text-sm text-[#c9e3b8]" aria-live="polite">
          {failed ? "Le calcul n'a pas fonctionné. Vérifie ta connexion." : picked
            ? <>Moyennes calculées sur {picked.size === 1 ? "le jour choisi" : `les ${picked.size} jours choisis`}.<button type="button" onClick={() => pick(null)} className="min-h-11 font-bold text-white underline">Toute la semaine</button></>
            : mine.length === 1 ? "Ton bilan commence aujourd'hui. Il s'étoffe à chaque jour noté."
            : mine.length < 7 ? "Compté depuis ton arrivée. Touche un jour pour l'enlever du calcul."
            : "Touche un jour pour l'enlever du calcul."}
        </p>
      </div>

      <div className="grid gap-x-8 gap-y-5 px-5 py-6 sm:grid-cols-2 sm:px-7">
        {rows.map((x) => <RecapRow key={x.label} {...x} />)}
        <div>
          <div className="text-sm text-spruce/65">Poids sur la semaine</div>
          {r.weightChangeKg !== null ? (
            <div className="mt-1 flex flex-wrap items-baseline gap-x-2">
              <span className="whitespace-nowrap font-display text-2xl font-extrabold tabular-nums">{fmtWeightDelta(r.weightChangeKg, unit)}</span>
              <span className="text-sm text-spruce/60">entre ta première et ta dernière pesée</span>
            </div>
          ) : <div className="mt-1 text-sm text-spruce/70">Pèse-toi au moins 2 fois dans la semaine pour voir la tendance.</div>}
        </div>
      </div>

      {r.sodium && <SodiumBlock s={r.sodium} />}
      {r.micros && <MicrosBlock m={r.micros} />}
      {r.microsLocked && (
        <div className="mx-5 mb-5 border-t border-spruce/[0.07] pt-5 sm:mx-7">
          <h3 className="font-display text-lg font-bold">Vitamines et minéraux</h3>
          <div className="mt-3 flex flex-wrap items-center gap-4 rounded-2xl border border-dashed border-spruce/20 bg-white/70 p-4">
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-sprout-2 text-leaf-dark"><Ico d={ICONS.lock} size={20} /></span>
            <p className="min-w-[200px] flex-1 text-sm text-spruce/75">Avec Premium, vois si tu manges assez de fer, de calcium, de vitamine D et des autres, et quels aliments ajouter quand il t&apos;en manque.</p>
            <LockLink moment="micronutrients" href={upgradeHref("vitamines", "/app/progres")} className="btn-primary min-h-11 !px-5">Voir Premium</LockLink>
          </div>
        </div>
      )}
      {r.glycemic && <GlycemicBlock g={r.glycemic} />}

      <div className="mx-5 mb-5 flex gap-3 rounded-2xl bg-[#fcefd6] p-4 sm:mx-7 sm:mb-7">
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-white text-[#8a5410]"><Ico d={ICONS.bulb} size={18} /></span>
        <div>
          <div className="text-sm font-bold text-[#6b410c]">Le conseil de la semaine</div>
          <p className="mt-0.5 text-sm text-[#5c3a0a]">{r.tip}</p>
        </div>
      </div>
    </section>
  );
}

/** Carbohydrates split by glycemic index band, and the high-GI foods that brought the most carbs. */
function GlycemicBlock({ g }: { g: NonNullable<WeekRecap["glycemic"]> }) {
  const bands = [
    { label: "IG bas", share: g.lowShare, color: "#3e8e41" },
    { label: "IG moyen", share: g.mediumShare, color: "#e9a23b" },
    { label: "IG élevé", share: g.highShare, color: "#c2453a" },
  ];
  return (
    <div className="mx-5 mb-5 border-t border-spruce/[0.07] pt-5 sm:mx-7">
      <h3 className="font-display text-lg font-bold">Indice glycémique</h3>
      <p className="mt-0.5 text-sm text-spruce/65">D&apos;où viennent tes glucides : les aliments à IG bas font monter le sucre sanguin moins vite.</p>
      <div className="mt-3 flex h-3 overflow-hidden rounded-full bg-spruce/[0.07]" role="img"
        aria-label={bands.map((b) => `${b.label} ${nf0.format(b.share * 100)} %`).join(", ")}>
        {bands.map((b) => <span key={b.label} style={{ width: `${b.share * 100}%`, background: b.color }} />)}
      </div>
      <ul className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-sm">
        {bands.map((b) => (
          <li key={b.label} className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full" style={{ background: b.color }} aria-hidden />
            {b.label} <b className="tabular-nums">{nf0.format(b.share * 100)} %</b>
          </li>
        ))}
      </ul>
      {g.topHigh.length > 0 && (
        <div className="mt-4">
          <div className="text-sm text-spruce/65">Les glucides à IG élevé viennent surtout de</div>
          <ol className="mt-1.5 space-y-1">
            {g.topHigh.map((c) => (
              <li key={c.name} className="flex items-baseline justify-between gap-3 text-sm">
                <span className="min-w-0 truncate font-semibold">{c.name}</span>
                <span className="shrink-0 tabular-nums text-spruce/70">{nf0.format(c.carbG)} g · IG {c.glycemicIndex}</span>
              </li>
            ))}
          </ol>
        </div>
      )}
      {g.coverage < 0.9 && (
        <p className="mt-3 text-[13px] text-spruce/60">Indice connu pour {nf0.format(g.coverage * 100)} % des glucides notés (les plats composés n&apos;en ont pas).</p>
      )}
      <p className="mt-2 text-[12px] text-spruce/50">Indices glycémiques : guide de LeNaturoPat.com. Bas ≤ 55, moyen 56 à 69, élevé ≥ 70.</p>
    </div>
  );
}

/** Vitamins and minerals vs Health Canada recommended intakes; the 2 lowest come with foods to add. */
function MicrosBlock({ m }: { m: NonNullable<WeekRecap["micros"]> }) {
  const fmt = (v: number) => (v < 10 ? nf1 : nf0).format(v);
  return (
    <div className="mx-5 mb-5 border-t border-spruce/[0.07] pt-5 sm:mx-7">
      <h3 className="font-display text-lg font-bold">Vitamines et minéraux</h3>
      <p className="mt-0.5 text-sm text-spruce/65">Moyenne par jour, comparée à l&apos;apport recommandé pour ton âge et ton sexe.</p>

      {m.low.map((l) => (
        <div key={l.code} className="mt-3 rounded-2xl bg-sprout-2 p-4">
          <p className="text-sm font-bold text-spruce">Peu de {l.name.charAt(0).toLowerCase() + l.name.slice(1)} cette semaine</p>
          {l.foods.length > 0 && (
            <>
              <p className="mt-0.5 text-sm text-spruce/75">Pour en ajouter :</p>
              <ul className="mt-1.5 space-y-1">
                {l.foods.map((f) => (
                  <li key={f.foodId} className="flex items-baseline justify-between gap-3 text-sm">
                    <span className="min-w-0 truncate font-semibold">{f.name}</span>
                    <span className="shrink-0 tabular-nums text-spruce/70">{fmt(f.amount)} {m.items.find((i) => i.code === l.code)?.unit} / {nf0.format(f.portion)} {unitLabel[f.unit]}</span>
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      ))}

      <ul className="mt-4 divide-y divide-spruce/[0.06]">
        {m.items.map((i) => {
          const low = m.low.some((l) => l.code === i.code);
          const info = MICRO_INFO[i.code];
          return (
            <li key={i.code}>
              <details className="group py-2">
                <summary className="flex cursor-pointer list-none items-center gap-3 [&::-webkit-details-marker]:hidden">
                  <span className="w-28 shrink-0 text-sm font-semibold">{i.name}</span>
                  <span className="h-2 min-w-0 flex-1 overflow-hidden rounded-full bg-spruce/[0.07]" role="progressbar" aria-label={i.name}
                    aria-valuenow={Math.round(i.pct * 100)} aria-valuemin={0} aria-valuemax={100}>
                    <span className="block h-full rounded-full" style={{ width: `${Math.min(i.pct, 1) * 100}%`, background: low ? "#e9a23b" : "#3e8e41" }} />
                  </span>
                  <span className="w-11 shrink-0 text-right text-sm font-bold tabular-nums">{nf0.format(i.pct * 100)} %</span>
                  <Ico d={ICONS.chevR} size={14} className="shrink-0 text-spruce/40 transition-transform group-open:rotate-90" />
                </summary>
                <div className="mt-2 rounded-xl bg-spruce/[0.03] p-3 text-[13px] text-spruce/75">
                  <p><b className="text-spruce">{fmt(i.avgPerDay)} {i.unit}</b> par jour en moyenne, pour {fmt(i.target)} {i.unit} recommandés.</p>
                  {info && <p className="mt-1.5"><b className="text-spruce">Son rôle :</b> {info.role}</p>}
                  {info && <p className="mt-1"><b className="text-spruce">Où le trouver :</b> {info.sources}</p>}
                </div>
              </details>
            </li>
          );
        })}
      </ul>
      {m.coverage < 0.5 ? (
        <p className="mt-3 text-[13px] text-spruce/60">Les vitamines et minéraux ne sont connus que pour {nf0.format(m.coverage * 100)} % des calories notées : pas assez pour te conseiller cette semaine.</p>
      ) : m.coverage < 0.9 && (
        <p className="mt-3 text-[13px] text-spruce/60">Connus pour {nf0.format(m.coverage * 100)} % des calories notées : tes apports réels sont probablement plus élevés.</p>
      )}
      <p className="mt-2 text-[12px] text-spruce/50">Apports nutritionnels de référence de Santé Canada. Rôles et sources : aide-mémoire de LeNaturoPat.com.</p>
    </div>
  );
}

/** Sodium and saturated fat vs Health Canada daily values, and the foods that brought the most sodium. */
function SodiumBlock({ s }: { s: NonNullable<WeekRecap["sodium"]> }) {
  const over = (v: number, dv: number) => v > dv;
  const note = (v: number, dv: number) => over(v, dv) ? `${nf0.format((v / dv - 1) * 100)} % au-dessus de la valeur quotidienne` : `${nf0.format((v / dv) * 100)} % de la valeur quotidienne`;
  return (
    <div className="mx-5 mb-5 border-t border-spruce/[0.07] pt-5 sm:mx-7">
      <h3 className="font-display text-lg font-bold">Sodium et gras saturés</h3>
      <div className="mt-3 grid gap-x-8 gap-y-5 sm:grid-cols-2">
        <RecapRow label="Sodium, moyenne par jour" value={`${nf0.format(s.avgSodiumMg)} mg`} target={`valeur quotidienne ${nf0.format(s.sodiumDailyValueMg)} mg`}
          pct={s.avgSodiumMg / s.sodiumDailyValueMg} note={note(s.avgSodiumMg, s.sodiumDailyValueMg)} color={over(s.avgSodiumMg, s.sodiumDailyValueMg) ? "#c2453a" : "#7a8c84"} />
        <RecapRow label="Gras saturés, moyenne par jour" value={`${nf1.format(s.avgSatFatG)} g`} target={`valeur quotidienne ${nf0.format(s.satFatDailyValueG)} g`}
          pct={s.avgSatFatG / s.satFatDailyValueG} note={note(s.avgSatFatG, s.satFatDailyValueG)} color={over(s.avgSatFatG, s.satFatDailyValueG) ? "#c2453a" : "#7a8c84"} />
      </div>
      {s.topSodium.length > 0 && (
        <div className="mt-4">
          <div className="text-sm text-spruce/65">Ce qui a apporté le plus de sodium</div>
          <ol className="mt-1.5 space-y-1">
            {s.topSodium.map((c) => (
              <li key={c.name} className="flex items-baseline justify-between gap-3 text-sm">
                <span className="min-w-0 truncate font-semibold">{c.name}</span>
                <span className="shrink-0 tabular-nums text-spruce/70">{nf0.format(c.sodiumMg)} mg</span>
              </li>
            ))}
          </ol>
        </div>
      )}
      {s.coverage < 0.9 && (
        <p className="mt-3 text-[13px] text-spruce/60">
          Le sodium est connu pour {nf0.format(s.coverage * 100)} % des calories notées : la moyenne réelle est probablement plus élevée.
        </p>
      )}
      <p className="mt-2 text-[12px] text-spruce/50">Valeurs quotidiennes de Santé Canada (étiquetage nutritionnel).</p>
    </div>
  );
}

function RecapRow({ label, value, target, pct, note, color }: { label: string; value: string; target?: string; pct: number; note?: string; color: string }) {
  const mounted = useMounted();
  const w = Math.max(0, Math.min(pct, 1)) * 100;
  return (
    <div>
      <div className="text-sm text-spruce/65">{label}</div>
      <div className="mt-1 flex flex-wrap items-baseline gap-x-2">
        <span className="font-display text-2xl font-extrabold tabular-nums">{value}</span>
        {target && <span className="text-sm text-spruce/60">{target}</span>}
      </div>
      <div className="mt-2 h-2 overflow-hidden rounded-full bg-spruce/[0.07]" role="progressbar" aria-label={label} aria-valuenow={Math.round(pct * 100)} aria-valuemin={0} aria-valuemax={100}>
        <div className="h-full rounded-full transition-[width] duration-[900ms] ease-[cubic-bezier(.2,.8,.2,1)]" style={{ width: `${mounted ? w : 0}%`, background: color }} />
      </div>
      {note && <div className="mt-1.5 text-[13px] text-spruce/60">{note}</div>}
    </div>
  );
}
