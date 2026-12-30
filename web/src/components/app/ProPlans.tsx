"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { linkApi, type SharedPlanSummary } from "@/lib/api";
import { upgradeHref } from "@/lib/carry";
import { referralApi } from "@/lib/referrals";
import { sharedTrainingApi, type SharedTraining } from "@/lib/training";
import { ICONS, Ico } from "./ui";

export const TRAINING_HREF = (id: string) => `/app/entrainement/partage?id=${id}`;
const s = (n: number) => (n > 1 ? "s" : "");
export const trainingSize = (p: Pick<SharedTraining, "days" | "exercises">) => `${p.days.length} jour${s(p.days.length)} par semaine · ${p.exercises} exercice${s(p.exercises)}`;
export const mealSize = (p: SharedPlanSummary) => (p.kind === "Weekly" ? `${p.filledDays ?? 0} jour${s(p.filledDays ?? 0)} de repas` : "Une journée de repas");

/** Put aside on this phone until the pro changes the plan. Erased at sign-out with the rest of "iam.off.". */
const KEY = "iam.off.plan-pro-vu";
const mark = (p: { id: string; updatedAt: string }) => `${p.id}@${p.updatedAt}`;
const readSeen = (): string[] => { try { const v = JSON.parse(localStorage.getItem(KEY) ?? "[]"); return Array.isArray(v) ? v : []; } catch { return []; } };

/**
 * "Marie Roy t'a préparé un plan": what a linked pro sent and the member has not started. Free members see that it is ready; following it
 * is Premium. On Aujourd'hui it can be put aside (dismissible).
 */
export function ProPlanCard({ dismissible = false }: { dismissible?: boolean }) {
  const [training, setTraining] = useState<SharedTraining[]>([]);
  const [meals, setMeals] = useState<SharedPlanSummary[]>([]);
  const [seen, setSeen] = useState<string[]>([]);
  useEffect(() => {
    if (dismissible) setSeen(readSeen());
    sharedTrainingApi.list().then(setTraining).catch(() => {});
    if (dismissible) linkApi.sharedPlans().then(setMeals).catch(() => {});
  }, [dismissible]);

  // The latest training plan not followed; for meals, only what is locked: an open meal plan has its place in Plans.
  const t = training.some((p) => p.followed) ? undefined : training[0];
  const m = meals.find((p) => p.locked && (p.filledDays ?? 0) > 0);
  const items = [t, m].filter((p) => !!p).filter((p) => !seen.includes(mark(p)));
  if (items.length === 0) return null;
  const locked = items.some((p) => p.locked);
  const href = t && items.includes(t) ? TRAINING_HREF(t.id) : "/app/plans/partage";
  const close = () => { const next = [...new Set([...readSeen(), ...items.map(mark)])].slice(-20); setSeen(next); try { localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* storage blocked: it comes back next time */ } };
  return (
    <section aria-label="Plan de ton professionnel" className="app-rise mb-5 rounded-[28px] bg-[#1d4f7a] p-5 text-white">
      <p className="text-sm text-white/80">Préparé par <b className="text-white">{items[0].proName}</b></p>
      <h2 className="mt-0.5 font-display text-[1.45rem] font-bold leading-tight">Ton plan est prêt</h2>
      <ul className="mt-3 divide-y divide-white/15 border-y border-white/15 text-sm">
        {t && items.includes(t) && <li className="py-2.5"><b className="block">{t.name}</b><span className="text-white/80">{trainingSize(t)}</span></li>}
        {m && items.includes(m) && <li className="py-2.5"><b className="block">{m.name}</b><span className="text-white/80">{mealSize(m)}</span></li>}
      </ul>
      <div className="mt-4 flex flex-wrap gap-2">
        <Link href={locked ? upgradeHref("plan-pro", href) : href} style={{ color: "#12372a" }} className="app-press inline-flex min-h-12 flex-auto items-center justify-center whitespace-nowrap rounded-full bg-[#cefa8c] px-5 font-bold">{locked ? "Le suivre avec Premium" : "Voir mon plan"}</Link>
        {dismissible && <button type="button" onClick={close} className="min-h-12 flex-auto rounded-full px-5 font-semibold text-white ring-1 ring-white/35">Plus tard</button>}
      </div>
    </section>
  );
}

/** A plan that is ready but not open to this member: what it is, the pro's word, and what Premium adds. */
export function LockedProPlan({ name, proName, size, notes, back, what }: { name: string; proName: string; size: string; notes?: string | null; back: string; what: string }) {
  // Said again where the member is about to pay (only when a pro really can earn something).
  const [earns, setEarns] = useState<string | null>(null);
  useEffect(() => { referralApi.mine().then((r) => setEarns(r.earns?.subscription ? r.proName : null)).catch(() => {}); }, []);
  return (
    <section aria-label="Plan de ton professionnel" className="app-rise mx-auto max-w-xl overflow-hidden rounded-[28px] bg-white ring-1 ring-spruce/[0.06]">
      <div className="bg-[#1d4f7a] p-5 text-white sm:p-6">
        <p className="text-sm text-white/80">Préparé par <b className="text-white">{proName}</b></p>
        <h1 className="mt-0.5 font-display text-[1.7rem] font-bold leading-tight">{name}</h1>
        <p className="mt-2 font-semibold">{size}</p>
        {notes && <p className="mt-3 rounded-2xl bg-white/12 px-4 py-3 text-sm"><b>Son mot :</b> {notes}</p>}
      </div>
      <div className="p-5 sm:p-6">
        <h2 className="font-display text-xl font-bold">Suis-le avec Premium</h2>
        <p className="mt-1 text-spruce/75">{what}</p>
        <Link href={upgradeHref("plan-pro", back)} className="btn-primary mt-4 min-h-12 w-full justify-center"><Ico d={ICONS.lock} size={18} />Voir les forfaits</Link>
        <p className="mt-3 text-sm text-spruce/65">Ton journal, tes cibles et tes propres plans d&apos;entraînement restent gratuits.{earns ? ` ${earns} peut recevoir une ristourne sur ton abonnement.` : ""}</p>
      </div>
    </section>
  );
}
