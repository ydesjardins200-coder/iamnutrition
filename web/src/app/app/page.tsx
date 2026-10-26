"use client";

import Link from "next/link";
import { ProgramCard } from "@/components/plans/ProgramCard";
import { InstallCard } from "@/components/app/InstallCard";
import { WeekRecapCard } from "@/components/app/WeekRecap";
import { NotificationsPrompt } from "@/components/app/Notifications";
import { useCallback, useEffect, useState } from "react";
import { Card, ErrorNote, ICONS, Ico, MacroBar, MEAL_LABEL, PageHead, Ring, Spinner, fmtWeight, fmtWeightDelta, nf0 } from "@/components/app/ui";
import { Welcome } from "@/components/app/Welcome";
import { useMe } from "@/components/MeProvider";
import { api, linkApi, type Dashboard, type Habits, type SharedSupplement } from "@/lib/api";
import { longDate, todayISO } from "@/lib/day";

export default function TodayPage() {
  const { me } = useMe();
  const [d, setD] = useState<Dashboard | null>(null);
  const [error, setError] = useState<string | null>(null);
  const date = todayISO();

  const load = useCallback(() => api.dashboard(date).then(setD).catch(() => setError("Impossible de charger ta journée. Réessaie dans un instant.")), [date]);
  useEffect(() => { if (me.hasProfile) load(); }, [me.hasProfile, load]);

  if (!me.hasProfile) return <Welcome />;
  if (error) return <ErrorNote>{error}</ErrorNote>;
  if (!d) return <Spinner />;

  const t = d.targets;
  const left = t ? Math.round(t.targetKcal - d.consumed.kcal) : 0;

  return (
    <>
      <PageHead title={`Bonjour ${d.firstName}`} sub={<span className="first-letter:uppercase">{longDate(d.date)}</span>}
        action={d.streak > 0 ? <span className="inline-flex items-center gap-1.5 rounded-full bg-[#fcefd6] px-3 py-1.5 text-sm font-semibold text-[#7a4c0c]"><Ico d={ICONS.flame} size={16} />Série : {d.streak} jour{d.streak > 1 ? "s" : ""}</span> : undefined} />

      {t?.lowKcalAlert && (
        <p className="mb-5 rounded-2xl bg-[#fcefd6] px-4 py-3 text-sm text-[#5c3a0a]">Ta cible est basse. Avant de suivre un apport aussi bas, parles-en à un professionnel de la santé.</p>
      )}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
        {/* Calories & macros */}
        <section aria-label="Calories et macronutriments" className="rounded-[24px] bg-[radial-gradient(circle_at_85%_10%,#2f6e48,#12372a_60%)] p-5 text-white shadow-[0_30px_60px_-36px_rgba(6,24,17,.9)] sm:p-6">
          {t ? (
            <div className="flex flex-col items-center gap-6 sm:flex-row sm:items-center">
              <Ring value={d.consumed.kcal} target={t.targetKcal}>
                <div>
                  <div className="font-display text-[2.1rem] font-bold leading-none tabular-nums" aria-live="polite">{nf0.format(Math.abs(left))}</div>
                  <div className="mt-1 text-xs text-white/70">{left >= 0 ? "kcal restantes" : "kcal de plus"}</div>
                </div>
              </Ring>
              <div className="w-full flex-1 space-y-3.5">
                <div className="flex justify-between text-sm text-white/75"><span>Consommé</span><span className="tabular-nums"><b className="text-white">{nf0.format(d.consumed.kcal)}</b> / {nf0.format(t.targetKcal)} kcal</span></div>
                <MacroBar dark label="Protéines" value={d.consumed.proteinG} target={t.proteinRefG} color="#9fdc76" />
                <MacroBar dark label="Glucides" value={d.consumed.carbG} target={t.carbG.mid} color="#e9a23b" />
                <MacroBar dark label="Lipides" value={d.consumed.fatG} target={t.fatG.mid} color="#c9a7d4" />
              </div>
            </div>
          ) : <p className="text-white/80">Tes cibles ne peuvent pas être calculées avec ton profil actuel.</p>}
        </section>

        {/* Meals */}
        <Card>
          <div className="flex items-center justify-between">
            <h2 className="font-display text-xl font-bold">Repas</h2>
            <Link href="/app/journal" className="text-sm font-semibold text-leaf hover:underline">Voir le journal</Link>
          </div>
          <ul className="mt-3 divide-y divide-spruce/[0.07]">
            {d.meals.map((m) => (
              <li key={m.meal} className="flex items-center gap-3 py-2.5">
                <div className="min-w-0 flex-1">
                  <div className="font-semibold">{MEAL_LABEL[m.meal]}</div>
                  <div className="truncate text-sm text-spruce/60">{m.entries.length ? m.entries.map((e) => e.food.name).join(", ") : "Rien encore"}</div>
                </div>
                <span className="text-sm font-semibold tabular-nums">{nf0.format(m.totals.kcal)} kcal</span>
                <Link href={`/app/journal?repas=${m.meal}&ajouter=1`} aria-label={`Ajouter au ${MEAL_LABEL[m.meal].toLowerCase()}`}
                  className="grid h-10 w-10 place-items-center rounded-full bg-sprout text-leaf transition hover:bg-leaf hover:text-white"><Ico d={ICONS.plus} size={18} /></Link>
              </li>
            ))}
          </ul>
        </Card>

        <HabitsCard date={date} initial={d.habits} />

        {/* Weight */}
        <Card>
          <div className="flex items-center justify-between">
            <h2 className="font-display text-xl font-bold">Poids</h2>
            <Link href="/app/progres" className="text-sm font-semibold text-leaf hover:underline">Voir mes progrès</Link>
          </div>
          <div className="mt-4 flex items-end gap-3">
            <span className="font-display text-4xl font-bold tabular-nums">{d.latestWeightKg ? fmtWeight(d.latestWeightKg, d.unitSystem) : "—"}</span>
            {d.weightChange30dKg !== null && d.weightChange30dKg !== 0 && (
              <span className="mb-1 text-sm text-spruce/65">{fmtWeightDelta(d.weightChange30dKg, d.unitSystem)} en 30 jours</span>
            )}
          </div>
          <Link href="/app/progres?pesee=1" className="btn-ghost mt-5 min-h-11 border-spruce/15 bg-white !px-5"><Ico d={ICONS.scale} size={18} />Ajouter une pesée</Link>
        </Card>
      </div>

      {me.premium && <ProgramCard unit={d.unitSystem} compact />}
      {[0, 1].includes(new Date().getDay()) && <WeekRecapCard unit={d.unitSystem} compact />}
      <ProRecommendations />
      <InstallCard dismissible />
      <NotificationsPrompt />

      {!me.premium && (
        <p className="mt-6 text-center text-sm text-spruce/60">Planifie ta semaine selon tes cibles avec les <Link href="/app/plans" className="font-semibold text-spruce underline">plans de repas Premium</Link>.</p>
      )}
    </>
  );
}

/** Water (+/−) and the habit checklist. Optimistic updates, saved right away. */
function HabitsCard({ date, initial }: { date: string; initial: Habits }) {
  const [h, setH] = useState(initial);
  const [error, setError] = useState(false);

  async function save(next: Habits) {
    const prev = h;
    setH(next); setError(false);
    try {
      setH(await api.putHabits(date, next.waterCups, next.habits.filter((x) => x.done && x.code !== "water").map((x) => x.code)));
    } catch { setH(prev); setError(true); }
  }
  const withWater = (cups: number): Habits => {
    const habits = h.habits.map((x) => (x.code === "water" ? { ...x, done: cups >= h.waterTargetCups } : x));
    return { ...h, waterCups: cups, habits, done: habits.filter((x) => x.done).length };
  };
  const toggle = (code: string): Habits => {
    const habits = h.habits.map((x) => (x.code === code ? { ...x, done: !x.done } : x));
    return { ...h, habits, done: habits.filter((x) => x.done).length };
  };

  return (
    <Card>
      <div className="flex items-center justify-between">
        <h2 className="font-display text-xl font-bold">Habitudes</h2>
        <span className="text-sm font-semibold text-spruce/60" aria-live="polite">{h.done} / {h.total}</span>
      </div>
      <div className="mt-4 flex items-center gap-3 rounded-2xl bg-[#eaf4fb] p-3">
        <span className="grid h-11 w-11 place-items-center rounded-xl bg-white text-[#2f7fb8]"><Ico d={ICONS.water} /></span>
        <div className="flex-1">
          <div className="font-semibold">Eau</div>
          <div className="text-sm text-spruce/65" aria-live="polite">{h.waterCups} / {h.waterTargetCups} verres</div>
        </div>
        <button type="button" onClick={() => save(withWater(Math.max(0, h.waterCups - 1)))} disabled={h.waterCups === 0} aria-label="Retirer un verre"
          className="grid h-11 w-11 place-items-center rounded-full bg-white text-xl font-bold text-spruce disabled:opacity-40">−</button>
        <button type="button" onClick={() => save(withWater(h.waterCups + 1))} aria-label="Ajouter un verre"
          className="grid h-11 w-11 place-items-center rounded-full bg-[#2f7fb8] text-xl font-bold text-white">+</button>
      </div>
      <ul className="mt-3 space-y-2">
        {h.habits.filter((x) => x.code !== "water").map((x) => (
          <li key={x.code}>
            <button type="button" role="checkbox" aria-checked={x.done} onClick={() => save(toggle(x.code))}
              className={`flex min-h-12 w-full items-center justify-between gap-3 rounded-2xl border px-4 text-left transition ${x.done ? "border-leaf/30 bg-sprout/60" : "border-spruce/10 bg-white hover:border-leaf/40"}`}>
              <span className="font-medium">{x.label}</span>
              <span className={`grid h-6 w-6 place-items-center rounded-full ${x.done ? "bg-leaf text-white" : "border-2 border-spruce/20"}`}>{x.done && <Ico d={ICONS.check} size={14} />}</span>
            </button>
          </li>
        ))}
      </ul>
      {error && <p role="alert" className="mt-3 text-sm text-[#8a2a20]">La sauvegarde n&apos;a pas fonctionné. Réessaie.</p>}
    </Card>
  );
}

/** Supplements recommended by a linked professional (shown only if there are some). */
function ProRecommendations() {
  const [list, setList] = useState<SharedSupplement[]>([]);
  useEffect(() => { linkApi.sharedSupplements().then(setList).catch(() => {}); }, []);
  if (list.length === 0) return null;
  return (
    <Card className="mt-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-display text-xl font-bold">Recommandé par {list[0].proName}</h2>
        <Link href="/app/plans" className="text-sm font-semibold text-leaf hover:underline">Voir mon plan</Link>
      </div>
      <ul className="mt-3 grid gap-2 sm:grid-cols-2">
        {list.map((s) => (
          <li key={s.productId + s.proName} className="rounded-2xl border border-spruce/10 bg-white px-4 py-3">
            <div className="font-semibold">{s.productName}</div>
            {s.note && <div className="text-sm text-spruce/65">{s.note}</div>}
          </li>
        ))}
      </ul>
      <Link href="/#supplements" className="mt-3 inline-flex min-h-10 items-center text-sm font-semibold text-leaf hover:underline">Voir les suppléments</Link>
    </Card>
  );
}
