"use client";

import Link from "next/link";
import { useCallback, useRef, useState } from "react";
import { api, ApiError, assistApi, type Dashboard, type JournalDay, type WeekRecap } from "@/lib/api";
import { addDays, dayLabel, todayISO } from "@/lib/day";
import { unitOf } from "@/lib/format";
import { dayIndexOf, doseText, trainingApi, type WorkoutDay } from "@/lib/training";
import { change, fingerprint, ideas, nextSession, type Idea } from "@/lib/coachIdeas";
import type { MainMeal } from "@/lib/todayMeals";
import { FoodStack } from "./FoodVisual";
import { MEAL_LABEL, Sheet, nf0, nf1 } from "./ui";
import "./coach.css";

export function CoachMeals({ d, next, reload }: { d: Dashboard; next: MainMeal; reload: () => void }) {
  const [open, setOpen] = useState(false);
  const [days, setDays] = useState<JournalDay[] | null>(null);
  const [choice, choose] = useState<Idea | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, notify] = useState("");
  const lock = useRef(false);
  const request = useRef(0);
  const refresh = useRef(false);
  const close = useCallback(() => {
    if (!lock.current) { request.current++; setOpen(false); if (refresh.current) { refresh.current = false; reload(); } }
  }, [reload]);
  const label = MEAL_LABEL[next].toLowerCase();
  async function show() {
    const ticket = ++request.current;
    setOpen(true); choose(null); setDays(null); notify("");
    const results = await Promise.allSettled(Array.from({ length: 7 }, (_, i) => api.journal(addDays(d.date, -1-i))));
    if (ticket !== request.current) return;
    setDays(results.flatMap(r => r.status === "fulfilled" ? [r.value] : []));
  }

  async function confirm(c: Idea) {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    try {
      const [source, current, plan] = await Promise.all([api.journal(c.date), api.journal(d.date), assistApi.planned(d.date)]);
      const meal = source.meals.find(m => m.meal === c.meal.meal);
      if (!navigator.onLine || todayISO() !== d.date || !meal || meal.entries.some(e => e.pending)
          || fingerprint(meal) !== fingerprint(c.meal) || current.meals.some(m => m.meal === next && m.entries.length)
          || plan.items.some(i => i.meal === next && !i.logged)) {
        notify("Le journal, le plan ou la connexion a changé. Vérifie ton repas avant de continuer.");
        return;
      }
      const result = await api.copyJournal({ fromDate: c.date, fromMeal: meal.meal, toDate: d.date, toMeal: next, onlyIfEmpty: true });
      notify(result.added === meal.entries.length ? "Repas ajouté à ton journal." : "Vérifie les portions dans ton journal.");
    } catch (error) {
      notify(error instanceof ApiError && error.status === 409 ? "Ce repas est déjà noté." : "Ajout non confirmé. Vérifie ton journal avant de réessayer.");
    } finally {
      lock.current = false; setBusy(false); refresh.current = true;
    }
  }
  const list = days && ideas(days, d, next);
  return <>
    <button className="iam-idea" type="button" onClick={show} aria-haspopup="dialog">Des idées pour mon {label} <span aria-hidden>↗</span></button>
    <Sheet open={open} onClose={close} title={`Idées pour ton ${label}`}>
      <div className="iam-choices">
        {notice ? <><p role="status">{notice}</p><Link className="btn-primary" onClick={close} href="/app/journal">Voir mon journal</Link></>
        : !list ? <p role="status">Je cherche dans tes sept derniers jours…</p>
        : choice ? <>
          <p>{MEAL_LABEL[choice.meal.meal]} · {dayLabel(choice.date)}</p>
          <ul>{choice.meal.entries.map(e => <li key={e.id}><span>{e.food.name}</span><b>{nf1.format(e.quantity)} {unitOf(e.food)}</b></li>)}</ul>
          <Totals idea={choice} />
          <p>Ajoute ces portions seulement si tu les as mangées. Tu pourras les modifier dans le journal.</p>
          <button className="btn-primary" type="button" disabled={busy} onClick={() => confirm(choice)}>{busy ? "Ajout…" : "Confirmer mon " + label}</button>
          <button type="button" className="iam-back" disabled={busy} onClick={() => choose(null)}>Retour aux idées</button>
        </> : <>
          {days && days.length < 7 && <p role="status">{days.length ? "Une partie du journal est indisponible." : "Journal indisponible. Réessaie plus tard."}</p>}
          {list.length > 0 ? <>
            <p>Selon tes sept derniers jours. Les {label}s passent en premier, puis les portions les plus proches de tes cibles restantes.</p>
            {list.map(c => <button className="iam-option" type="button" key={c.date + c.meal.meal} onClick={() => choose(c)}>
              <span className="iam-origin"><FoodStack foods={c.meal.entries.map(e => e.food)} size={27} />{MEAL_LABEL[c.meal.meal]} · {dayLabel(c.date)}</span>
              <strong>{c.meal.entries.map(e => e.food.name).join(" · ")}</strong>
              <Totals idea={c} /><b>Voir les portions →</b>
            </button>)}
          </> : days?.length ? <p>Aucun repas récent ne correspond aux calories restantes. Tu peux composer ton {label} dans le journal.</p> : null}
          <Link className="iam-back" href={`/app/journal?repas=${next}&ajouter=1`}>Choisir mes aliments</Link>
        </>}
      </div>
    </Sheet>
  </>;
}

function Totals({ idea }: { idea: Idea }) {
  const n = idea.meal.totals;
  return <span className="iam-totals"><b>{nf0.format(n.kcal)} kcal</b> · {nf1.format(n.proteinG)} g de protéines<br />{nf1.format(n.carbG)} g de glucides · {nf1.format(n.fatG)} g de lipides</span>;
}

export function CoachWeek({ week, premium }: { week: WeekRecap; premium: boolean }) {
  const [comparison, setComparison] = useState("");
  const [busy, setBusy] = useState(false);
  async function compare() {
    setBusy(true);
    try {
      const prev = await api.weekRecap(addDays(week.from, -1));
      const summary = change(week, prev);
      if (!summary) {
        setComparison("Il faut deux semaines complètes avec au moins trois jours notés chacune pour comparer.");
        return;
      }
      const protein = week.avgProteinG != null && prev.avgProteinG != null
        ? ` Protéines par jour noté : ${nf1.format(week.avgProteinG)} g, contre ${nf1.format(prev.avgProteinG)} g avant.`
        : "";
      setComparison(summary + protein);
    } catch { setComparison("Comparaison indisponible pour le moment."); }
    finally { setBusy(false); }
  }
  return <div className="iam-week">
    <Link href="/app/semaine"><strong>Mon bilan</strong><span>{week.daysLogged} / {week.daysSelected} jours notés →</span></Link>
    <p>{week.tip}</p>
    {premium && week.daysSelected === 7 && week.daysLogged >= 3 && !week.since &&
      (comparison ? <p role="status">{comparison}</p> : <button type="button" disabled={busy} onClick={compare}>{busy ? "Comparaison…" : "Comparer aux 7 jours précédents →"}</button>)}
  </div>;
}

export function UpcomingSession({ date, planId }: { date: string; planId: string }) {
  const [result, setResult] = useState<{ day: WorkoutDay; offset: number } | null>();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  async function preview() {
    setBusy(true);
    setFailed(false);
    try {
      const plan = await trainingApi.plan(planId);
      setResult(plan.followed ? nextSession(plan.days, dayIndexOf(date)) : null);
    } catch { setFailed(true); }
    finally { setBusy(false); }
  }
  return <div className="iam-upcoming">
    {result === undefined && <button type="button" className="iam-session" disabled={busy} onClick={preview}>
      {busy ? "Chargement…" : failed ? "Réessayer de voir la prochaine séance" : "Aperçu de ma prochaine séance ↓"}
    </button>}
    <div aria-live="polite">
      {failed && <p>Aperçu indisponible pour le moment.</p>}
      {result === null && <p>Aucune autre séance prévue dans ce plan.</p>}
      {result && <>
        <p><strong>{dayLabel(addDays(date, result.offset))}</strong>{result.day.minutes > 0 ? " · " + nf0.format(result.day.minutes) + " min" : ""}</p>
        <ul>{result.day.items.slice(0,3).map(i => <li key={i.id}>
          <span>{i.exercise.name}</span><b>{doseText(i.exercise.measure, i.sets, i.amount)}</b>
        </li>)}</ul>
        {result.day.items.length > 3 && <p>+ {result.day.items.length - 3} autre{result.day.items.length > 4 ? "s" : ""}</p>}
      </>}
    </div>
  </div>;
}
