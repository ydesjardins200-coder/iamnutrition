"use client";

import Link from "next/link";
import { ProgramCard } from "@/components/plans/ProgramCard";
import { InstallCard } from "@/components/app/InstallCard";
import { WeekRecapCard } from "@/components/app/WeekRecap";
import { NotificationsPrompt } from "@/components/app/Notifications";
import { useCallback, useEffect, useState } from "react";
import { Card, ErrorNote, ICONS, Ico, MEAL_LABEL, MiniRing, Ring, Skeleton, fmtWeight, fmtWeightDelta, nf0, useCountUp } from "@/components/app/ui";
import { FoodStack, mealSummary } from "@/components/app/FoodVisual";
import { Welcome } from "@/components/app/Welcome";
import { useMe } from "@/components/MeProvider";
import { api, fridgeApi, linkApi, type Dashboard, type Habits, type JournalDay, type MealType, type SharedSupplement, type WeightHistory } from "@/lib/api";
import { addDays, longDate, todayISO } from "@/lib/day";

export default function TodayPage() {
  const { me } = useMe();
  const [d, setD] = useState<Dashboard | null>(null);
  const [yesterday, setYesterday] = useState<JournalDay | null>(null);
  const [error, setError] = useState<string | null>(null);
  const date = todayISO();

  const load = useCallback(() => api.dashboard(date).then(setD).catch(() => setError("Impossible de charger ta journée. Réessaie dans un instant.")), [date]);
  useEffect(() => {
    if (!me.hasProfile) return;
    load();
    api.journal(addDays(date, -1)).then(setYesterday).catch(() => {});
  }, [me.hasProfile, load, date]);

  if (!me.hasProfile) return <Welcome />;
  if (error) return <ErrorNote>{error}</ErrorNote>;
  if (!d) return <TodaySkeleton />;

  const t = d.targets;
  const sameAsYesterday = async (meal: MealType) => {
    await api.copyJournal({ fromDate: addDays(date, -1), fromMeal: meal, toDate: date }).catch(() => {});
    await load();
  };

  return (
    <>
      <div className="app-rise mb-5 flex flex-wrap items-end justify-between gap-3 sm:mb-7">
        <div>
          <p className="text-sm font-medium text-spruce/65 first-letter:uppercase sm:text-[15px]">{longDate(d.date)}</p>
          <h1 className="mt-0.5 font-display text-[2rem] font-extrabold leading-tight sm:text-[2.5rem]">Bonjour {d.firstName}</h1>
        </div>
        {d.streak > 0 && (
          <span className="inline-flex h-9 items-center gap-1.5 rounded-full border border-spruce/10 bg-white px-3 text-sm font-bold text-[#8a5410]">
            <FlameIcon />{d.streak} jour{d.streak > 1 ? "s" : ""}<span className="sr-only"> de suite</span>
          </span>
        )}
      </div>

      {t?.lowKcalAlert && (
        <p className="mb-5 rounded-2xl bg-[#fcefd6] px-4 py-3 text-sm text-[#5c3a0a]">Ta cible est basse. Avant de suivre un apport aussi bas, parles-en à un professionnel de la santé.</p>
      )}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)] lg:gap-5">
        <CaloriesCard d={d} />
        <WeightCard d={d} />

        <Card className="app-rise [animation-delay:.08s]">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-xl font-bold">Repas</h2>
            <Link href="/app/journal" className="text-sm font-semibold text-leaf hover:underline">Voir le journal</Link>
          </div>
          <ul className="mt-2 divide-y divide-spruce/[0.07]">
            {d.meals.map((m) => {
              const prevMeal = yesterday?.meals.find((x) => x.meal === m.meal);
              return (
                <li key={m.meal} className="flex items-center gap-3 py-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline gap-2">
                      <span className="font-bold">{MEAL_LABEL[m.meal]}</span>
                      {m.entries.length > 0 && <span className="text-sm tabular-nums text-spruce/65">{nf0.format(m.totals.kcal)} kcal</span>}
                    </div>
                    {m.entries.length > 0 ? (
                      <div className="mt-1.5 flex min-w-0 items-center gap-3">
                        <FoodStack foods={m.entries.map((e) => e.food)} />
                        <span className="truncate text-sm text-spruce/65">{mealSummary(m.entries.map((e) => e.food))}</span>
                      </div>
                    ) : prevMeal && prevMeal.entries.length > 0 ? (
                      <div className="mt-1.5 flex min-w-0 items-center gap-2">
                        <button type="button" onClick={() => sameAsYesterday(m.meal)}
                          className="app-press inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border border-dashed border-[#9fc28f] bg-[#f4f9f0] px-3 text-sm font-bold text-leaf-dark">
                          <Ico d={ICONS.redo} size={15} />Comme hier
                        </button>
                        <span className="truncate text-sm text-spruce/60">{mealSummary(prevMeal.entries.map((e) => e.food))}</span>
                      </div>
                    ) : <div className="text-sm text-spruce/55">Rien encore</div>}
                  </div>
                  <Link href={`/app/journal?repas=${m.meal}&ajouter=1`} aria-label={`Ajouter au ${MEAL_LABEL[m.meal].toLowerCase()}`}
                    className="app-press grid h-11 w-11 shrink-0 place-items-center rounded-full bg-sprout text-leaf-dark transition hover:bg-leaf hover:text-white"><Ico d={ICONS.plus} size={19} /></Link>
                </li>
              );
            })}
          </ul>
        </Card>

        <HabitsCard date={date} initial={d.habits} />
      </div>

      {me.premium && <ProgramCard unit={d.unitSystem} compact />}
      {[0, 1].includes(new Date().getDay()) && <WeekRecapCard unit={d.unitSystem} compact />}
      <FridgeNudge />
      <ProRecommendations />
      <InstallCard dismissible />
      <NotificationsPrompt />

      {!me.premium && (
        <p className="mt-6 text-center text-sm text-spruce/60">Planifie ta semaine selon tes cibles avec les <Link href="/app/plans" className="font-semibold text-spruce underline">plans de repas Premium</Link>.</p>
      )}
    </>
  );
}

const FlameIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="#e9a23b" stroke="#c97f15" strokeWidth="1.5" strokeLinejoin="round" aria-hidden>
    <path d="M12 2c1 3.5 5 6 5 11a5 5 0 0 1-10 0c0-2.2 1-3.6 2-4.8.3 1.6 1.2 2.6 2.2 2.8C10.5 8 11.2 4.6 12 2z" />
  </svg>
);

/** Calories left (ring + count-up), eaten vs goal, and the three macro rings. */
function CaloriesCard({ d }: { d: Dashboard }) {
  const t = d.targets;
  const left = t ? Math.round(t.targetKcal - d.consumed.kcal) : 0;
  const shown = useCountUp(Math.abs(left));
  return (
    <section aria-label="Calories et macronutriments" className="app-rise rounded-[28px] bg-spruce p-5 text-white shadow-[0_18px_40px_-18px_rgba(18,55,42,.55)] sm:p-7">
      {t ? (
        <div className="flex flex-col items-center gap-5 sm:flex-row sm:gap-8">
          <Ring value={d.consumed.kcal} target={t.targetKcal} size={200} stroke={16}>
            <div>
              <div className="font-display text-[3rem] font-extrabold leading-none tracking-tight tabular-nums">{nf0.format(Math.round(shown))}</div>
              <div className="mt-1 text-sm text-[#c9e3b8]">{left >= 0 ? "kcal restantes" : "kcal de plus"}</div>
              <span className="sr-only" aria-live="polite">{nf0.format(Math.abs(left))} {left >= 0 ? "kcal restantes" : "kcal de plus"}</span>
            </div>
          </Ring>
          <div className="w-full min-w-0 flex-1">
            <div className="grid grid-cols-2 gap-2.5">
              <div className="rounded-2xl bg-white/[0.07] px-4 py-3"><div className="text-[13px] text-[#c9e3b8]">Mangé</div><div className="font-display text-2xl font-extrabold tabular-nums">{nf0.format(d.consumed.kcal)}</div></div>
              <div className="rounded-2xl bg-white/[0.07] px-4 py-3"><div className="text-[13px] text-[#c9e3b8]">Objectif</div><div className="font-display text-2xl font-extrabold tabular-nums">{nf0.format(t.targetKcal)}</div></div>
            </div>
            <div className="mt-5 grid grid-cols-3 gap-2 border-t border-white/10 pt-5">
              <MiniRing label="Protéines" value={d.consumed.proteinG} target={t.proteinRefG} color="#9ad48f" />
              <MiniRing label="Glucides" value={d.consumed.carbG} target={t.carbG.mid} color="#f2b75a" />
              <MiniRing label="Lipides" value={d.consumed.fatG} target={t.fatG.mid} color="#cfa8da" />
            </div>
          </div>
        </div>
      ) : <p className="text-white/80">Tes cibles ne peuvent pas être calculées avec ton profil actuel.</p>}
    </section>
  );
}

/** Latest weight, change over 30 days and a small curve. */
function WeightCard({ d }: { d: Dashboard }) {
  const [hist, setHist] = useState<WeightHistory | null>(null);
  useEffect(() => { api.weight(30).then(setHist).catch(() => {}); }, []);
  const change = d.weightChange30dKg;
  return (
    <Card className="app-rise flex flex-col [animation-delay:.04s]">
      <div className="flex items-center justify-between">
        <h2 className="font-display text-xl font-bold">Poids</h2>
        <Link href="/app/progres" className="text-sm font-semibold text-leaf hover:underline">Voir mes progrès</Link>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2">
        <span className="font-display text-[2.5rem] font-extrabold leading-none tracking-tight tabular-nums">{d.latestWeightKg ? fmtWeight(d.latestWeightKg, d.unitSystem) : "—"}</span>
        {change !== null && change !== 0 && (
          <span className="inline-flex h-7 items-center gap-1 rounded-full bg-sprout-2 px-2.5 text-[13px] font-bold text-[#235c26]">
            <Ico d={change < 0 ? ICONS.down : ICONS.up} size={13} />{fmtWeightDelta(change, d.unitSystem).replace(/^[+−]/, "")} en 30 jours
          </span>
        )}
      </div>
      {hist && hist.entries.length >= 2 ? <Sparkline points={hist.entries.map((e) => e.weightKg)} /> : <div className="flex-1" />}
      <Link href="/app/progres?pesee=1" className="app-press btn-ghost mt-4 min-h-12 w-full justify-center border-spruce/15 bg-white"><Ico d={ICONS.scale} size={18} />Ajouter une pesée</Link>
    </Card>
  );
}

function Sparkline({ points }: { points: number[] }) {
  const w = 320, h = 70, pad = 6;
  const min = Math.min(...points), max = Math.max(...points), span = max - min || 1;
  const xy = points.map((v, i) => [pad + (i * (w - 2 * pad)) / (points.length - 1), pad + ((max - v) / span) * (h - 2 * pad - 8)] as const);
  const line = xy.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`).join(" ");
  const last = xy[xy.length - 1];
  return (
    <svg viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" className="mt-4 block h-[70px] w-full flex-1 lg:min-h-[90px]" aria-hidden>
      <path d={`${line} L${last[0]} ${h} L${pad} ${h} Z`} fill="#e3f1dc" />
      <path d={line} fill="none" stroke="#3e8e41" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

function TodaySkeleton() {
  return (
    <div role="status" aria-label="Chargement">
      <Skeleton className="h-4 w-36" />
      <Skeleton className="mt-2 h-10 w-56" />
      <div className="mt-6 grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)] lg:gap-5">
        <Skeleton className="h-[420px] !rounded-[28px] sm:h-[260px]" />
        <Skeleton className="h-[220px] !rounded-[24px]" />
        <Skeleton className="h-[300px] !rounded-[24px]" />
        <Skeleton className="h-[300px] !rounded-[24px]" />
      </div>
    </div>
  );
}

/** Water (one tap per glass) and the habit checklist. Optimistic updates, saved right away. */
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
  const glasses = Math.max(h.waterTargetCups, h.waterCups);
  // Fasting is opt-in: not everyone fasts, so it only counts once the member adds it.
  async function setFasting(on: boolean) {
    setError(false);
    try { setH(await api.habitSettings(date, on)); } catch { setError(true); }
  }

  return (
    <Card className="app-rise [animation-delay:.12s]">
      <div className="flex items-center justify-between">
        <h2 className="font-display text-xl font-bold">Habitudes</h2>
        <span className="text-sm font-bold tabular-nums text-spruce/60" aria-live="polite">{h.done} / {h.total}</span>
      </div>
      <div className="mt-4 rounded-[18px] bg-[#eef5fb] p-3.5">
        <div className="flex items-center justify-between text-[#1d4f7a]">
          <span className="inline-flex items-center gap-2 font-bold"><Ico d={ICONS.water} size={18} />Eau</span>
          <span className="text-sm tabular-nums" aria-live="polite"><b>{h.waterCups}</b> / {h.waterTargetCups} verres</span>
        </div>
        <div className="mt-3 flex gap-[5px]">
          {Array.from({ length: glasses }, (_, i) => {
            const on = i < h.waterCups;
            return (
              <button key={i} type="button" aria-label={on && i === h.waterCups - 1 ? "Retirer un verre" : `${i + 1} verre${i ? "s" : ""}`}
                onClick={() => save(withWater(h.waterCups === i + 1 ? i : i + 1))}
                className={`app-press h-10 min-w-0 flex-1 overflow-hidden rounded-[10px] ${on ? "bg-[#2f7fc1]" : "bg-[#d9e8f4] hover:bg-[#c8dcee]"}`}>
                {on && <span className="app-pop block h-full w-full rounded-[10px] bg-[#2f7fc1]" />}
              </button>
            );
          })}
          <button type="button" aria-label="Ajouter un verre" onClick={() => save(withWater(h.waterCups + 1))}
            className="app-press grid h-10 w-10 shrink-0 place-items-center rounded-[10px] bg-white text-[#1d4f7a]"><Ico d={ICONS.plus} size={18} /></button>
        </div>
      </div>
      <ul className="mt-2.5 grid grid-cols-2 gap-2">
        {h.habits.filter((x) => x.code !== "water").map((x) => (
          <li key={x.code} className="min-w-0">
            <button type="button" role="checkbox" aria-checked={x.done} onClick={() => save(toggle(x.code))}
              className={`app-press flex min-h-14 w-full items-center gap-2.5 rounded-2xl border px-3 py-2 text-left text-sm font-semibold transition-colors ${x.done ? "border-[#b9dba8] bg-[#f1f8ec]" : "border-[#e2e9de] bg-white hover:border-leaf/40"}`}>
              {x.done
                ? <span key="on" className="app-pop grid h-6 w-6 shrink-0 place-items-center rounded-full bg-leaf text-white"><Ico d={ICONS.check} size={14} /></span>
                : <span key="off" className="h-6 w-6 shrink-0 rounded-full border-2 border-[#c5d3be]" />}
              <span className="leading-tight">{x.label}</span>
            </button>
          </li>
        ))}
      </ul>
      <button type="button" onClick={() => setFasting(!h.fastingEnabled)}
        className="mt-3 inline-flex min-h-10 items-center gap-1.5 text-sm font-semibold text-leaf hover:underline">
        {h.fastingEnabled ? "Retirer le jeûne de mes habitudes" : <><Ico d={ICONS.plus} size={16} />Tu fais du jeûne? Ajoute-le à tes habitudes</>}
      </button>
      {error && <p role="alert" className="mt-3 text-sm text-[#8a2a20]">La sauvegarde n&apos;a pas fonctionné. Réessaie.</p>}
    </Card>
  );
}

/** "Mon frigo": a banner when something expires within 2 days (nothing shown otherwise). */
function FridgeNudge() {
  const [names, setNames] = useState<string[]>([]);
  useEffect(() => {
    fridgeApi.get(todayISO()).then((f) => setNames(f.items.filter((i) => i.status === "expired" || i.status === "soon").map((i) => i.name))).catch(() => {});
  }, []);
  if (names.length === 0) return null;
  return (
    <Link href="/app/frigo" className="app-rise app-press mt-4 flex items-center gap-4 rounded-[24px] bg-[#fcefd6] p-5">
      <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-white text-[#8a5410]"><Ico d={ICONS.fridge} size={22} /></span>
      <span className="min-w-0 flex-1">
        <span className="block font-bold text-[#6b410c]">À utiliser bientôt</span>
        <span className="block truncate text-sm text-[#5c3a0a]">{names.join(", ")}</span>
      </span>
      <Ico d={ICONS.chevR} size={18} className="shrink-0 text-[#8a5410]" />
    </Link>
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
