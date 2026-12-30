"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { trainingApi } from "@/lib/training";
import { addDays, fromISO, longDate, shortDate, todayISO } from "@/lib/day";
import { nf0 } from "./ui";

const colors = ["#cefa92", "#ffbd83"];
const dates = (end: string) => Array.from({ length: 7 }, (_, i) => addDays(end, i - 6));
type Logs = (Set<string> | null)[];

function Stat({ log, end, index }: { log: Set<string> | null; end: string; index: number }) {
  const count = (to: string) => dates(to).filter(d => log?.has(d)).length;
  const days = count(end);
  return <div className="flex flex-wrap items-center gap-2">
    <svg aria-hidden width="54" height="54" viewBox="0 0 54 54" className="shrink-0">
      <circle cx="27" cy="27" r="23" fill="none" stroke="#ffffff24" strokeWidth="5" />
      {days > 0 && <circle cx="27" cy="27" r="23" fill="none" stroke={colors[index]} strokeWidth="5" strokeLinecap="round" transform="rotate(-90 27 27)" pathLength="7" strokeDasharray={days + " 7"} />}
      <text x="27" y="33" textAnchor="middle" fontSize="17" fontWeight="700" fill="white">{log ? days : "–"}<tspan fontSize="11" fill="#d4e8dd">/7</tspan></text>
    </svg>
    <div><p className="text-sm font-bold" style={{color:colors[index]}}>{index ? "Exercice" : "Nutrition"}</p>
    <p className="text-xs text-white/80">{log ? `Avant · ${count(addDays(end,-7))}/7` : "Indisponible"}</p></div>
  </div>;
}

function DayDetail({ date, logs }: { date: string; logs: Logs }) {
  const [food, setFood] = useState("Chargement…");
  const [exercise, setExercise] = useState("Chargement…");
  useEffect(() => {
    let live = true;
    if (logs[0]?.has(date)) api.journal(date).then(j => {
      if (!live) return;
      const meals = j.meals.filter(m => m.entries.length).length;
      setFood(!meals ? "Détail indisponible" : `${meals} repas · ${nf0.format(j.totals.kcal)} kcal · ${nf0.format(j.totals.proteinG)} g de protéines`);
    }).catch(() => { if (live) setFood("Détail indisponible"); });
    if (logs[1]?.has(date)) trainingApi.day(date).then(t => {
      if (!live) return;
      const n = t.entries.length;
      setExercise(`${n} exercice${n > 1 ? "s" : ""} · ${nf0.format(t.minutes)} min`);
    }).catch(() => { if (live) setExercise("Détail indisponible"); });
    return () => { live = false; };
  }, [date, logs]);
  return <div className="mt-3 rounded-[18px] bg-white/10 p-4 text-sm" aria-live="polite">
    <h3 className="mb-2 font-bold first-letter:uppercase">{longDate(date)}</h3>
    {logs.map((log,i) => <p key={i} className="mt-1 flex items-baseline gap-2">
      <span aria-hidden className="size-2 shrink-0 rounded-full" style={{background:colors[i]}} />
      <span><span className="sr-only">{i ? "Exercice" : "Nutrition"} · </span>
        {!log ? "Données indisponibles" : log.has(date) ? (i ? exercise : food) : i ? "Aucun exercice noté" : "Aucun repas noté"}</span>
    </p>)}
    <Link className="mt-1 inline-flex min-h-11 items-center font-bold underline underline-offset-4" href={`/app/journal?date=${date}`}>Ouvrir le journal du {shortDate(date)}</Link>
  </div>;
}

export function WeeklyRhythm() {
  const [end] = useState(todayISO);
  const [logs, setLogs] = useState<Logs>();
  const [selected, select] = useState("");
  const [retry, refresh] = useState(0);
  useEffect(() => {
    let live = true;
    const from = addDays(end, -13);
    Promise.all([api.journalDays(from, end), trainingApi.days(from, end)].map(p =>
      p.then(days => new Set(days)).catch(() => null)
    )).then(data => { if (live) setLogs(data); });
    return () => { live = false; };
  }, [end, retry]);

  const week = dates(end);
  return <section aria-labelledby="rhythm" className="app-rise mb-4 rounded-[28px] p-4 text-white shadow-sm sm:p-6"
    style={{background:"radial-gradient(ellipse at 100% 0%, #266448, transparent 65%), #092f27"}}>
    <p className="text-xs font-semibold tracking-wider text-white/80">{shortDate(week[0])} – {shortDate(end)}</p>
    <h2 id="rhythm" className="mt-1 font-display text-2xl font-bold">Tes 7 derniers jours</h2>
    {!logs ? <p role="status" className="py-6">Chargement de ta semaine…</p> : <>
      <div className="my-4 grid grid-cols-2 gap-2">{logs.map((log,i) => <Stat key={i} log={log} end={end} index={i} />)}</div>
      <p className="text-xs text-white/75">Jours avec une saisie, comparés aux 7 jours précédents.</p>
      <div className="mt-4 grid grid-cols-7 gap-1 border-t border-white/15 pt-3">
        {week.map(d => {
          const date = fromISO(d);
          const active = selected === d;
          const labels = logs.map((log,i) => (i ? "exercice" : "nutrition") + (log ? log.has(d) ? " avec saisie" : " sans saisie" : " indisponible"));
          return <button key={d} type="button" aria-label={[longDate(d),...labels].join(", ")} aria-expanded={active}
            onClick={() => select(active ? "" : d)} className={`flex flex-col items-center gap-1 rounded-2xl py-2 hover:bg-white/15 focus-visible:outline-white ${active ? "bg-white/20 ring-1 ring-white/60" : ""}`}>
            <span className="text-xs capitalize text-white/80">{date.toLocaleDateString("fr-CA",{weekday:"short"}).slice(0,3)}</span>
            <strong className="font-display text-lg">{date.getDate()}</strong>
            {logs.map((log,i) => <span key={i} className="h-1.5 w-3/4 rounded-full" style={{background:!log ? "transparent" : log.has(d) ? colors[i] : "#ffffff20", border:log ? undefined : "1px dashed #ffffff77"}} />)}
          </button>;
        })}
      </div>
      {selected ? <DayDetail key={selected} date={selected} logs={logs} /> :
        <p className="mt-3 text-center text-[13px] text-white/80">Choisis un jour pour voir le détail.</p>}
      {logs.includes(null) && <button type="button" className="min-h-11 font-semibold underline" onClick={() => { setLogs(undefined); refresh(n=>n+1); }}>Réessayer le chargement</button>}
    </>}
  </section>;
}

export function MonthRhythm() {
  const [today] = useState(todayISO);
  const current = today.slice(0, 7) + "-01";
  const [first, setFirst] = useState(current);
  const [selected, select] = useState("");
  const [logs, setLogs] = useState<Logs>();
  const [retry, refresh] = useState(0);
  const next = addDays(first, 31).slice(0, 7) + "-01";
  const last = addDays(next, -1);
  const end = last > today ? today : last;
  const days = Array.from({length: fromISO(last).getDate()}, (_, i) => addDays(first, i));
  useEffect(() => {
    let live = true;
    Promise.all([api.journalDays(first, end), trainingApi.days(first, end)].map(p =>
      p.then(d => new Set(d)).catch(() => null)
    )).then(data => { if (live) setLogs(data); });
    return () => { live = false; };
  }, [first, end, retry]);
  function go(date: string) {
    select("");
    setLogs(undefined);
    setFirst(date);
  }
  const month = fromISO(first).toLocaleDateString("fr-CA",{month:"long", year:"numeric"});
  return <section className="mx-auto mb-4 max-w-2xl rounded-[28px] p-4 text-white sm:p-6" aria-label="Bilan mensuel"
    style={{background:"radial-gradient(ellipse at 90% 0%, #27694c, transparent 62%), #092f27"}}>
    <div className="flex items-center justify-between">
      <button type="button" aria-label="Mois précédent" className="size-11 rounded-full bg-white/10 text-2xl" onClick={()=>go(addDays(first,-1).slice(0,7)+"-01")}>‹</button>
      <h2 aria-live="polite" className="font-display text-xl font-bold capitalize">{month}</h2>
      <button type="button" aria-label="Mois suivant" disabled={first===current} className="size-11 rounded-full bg-white/10 text-2xl disabled:opacity-30" onClick={()=>go(next)}>›</button>
    </div>
    {!logs ? <p className="p-5" role="status">Chargement…</p> : <>
      <div className="my-4 grid grid-cols-2 gap-2">
        {logs.map((log,i) => <div key={i} className="rounded-2xl bg-white/10 p-3">
          <h3 className="text-sm font-bold" style={{color:colors[i]}}>{i ? "Exercice" : "Nutrition"}</h3>
          <p className="mt-1 font-display text-2xl font-bold">{log ? days.filter(d=>d<=end && log.has(d)).length : "–"}<span className="text-sm font-normal text-white/80"> / {fromISO(end).getDate()} j</span></p>
        </div>)}
      </div>
      <div className="grid grid-cols-7 gap-1 text-center">
        {["Lu","Ma","Me","Je","Ve","Sa","Di"].map(d=><span key={d} className="text-xs text-white/75">{d}</span>)}
        {days.map((d,i)=><button type="button" key={d} disabled={d>today} aria-expanded={selected===d}
          style={{gridColumnStart:i===0 ? (fromISO(first).getDay()+6)%7+1 : undefined}}
          aria-label={[longDate(d), ...logs.map((log,k)=>(k?"exercice":"nutrition")+(log ? log.has(d)?" avec saisie":" sans saisie":" indisponible"))].join(", ")}
          onClick={()=>select(selected===d?"":d)}
          className={`flex min-h-11 flex-col items-center justify-center gap-1 rounded-xl text-sm font-semibold disabled:opacity-30 ${selected===d?"bg-white/20 ring-1 ring-white":d===today?"bg-white/10":"hover:bg-white/10"}`}>
          {i+1}
          <span className="flex gap-1">{logs.map((log,k)=><span key={k} className="size-1.5 rounded-full" style={{background:log?.has(d)?colors[k]:"transparent"}} />)}</span>
        </button>)}
      </div>
      {selected ? <DayDetail key={selected} logs={logs} date={selected}/> : <p className="mt-3 text-center text-xs text-white/80">Chaque point indique une saisie. Choisis un jour.</p>}
      {logs.includes(null) && <button type="button" className="min-h-11 underline" onClick={()=>{setLogs(undefined);refresh(n=>n+1);}}>Données incomplètes · Réessayer</button>}
      {first!==current && <button type="button" className="mx-auto mt-2 block min-h-11 text-sm underline" onClick={()=>go(current)}>Revenir au mois en cours</button>}
    </>}
  </section>;
}
