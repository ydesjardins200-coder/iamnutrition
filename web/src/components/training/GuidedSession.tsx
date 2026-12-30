"use client";

import Link from "next/link";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ErrorNote, ICONS, Ico, Spinner, nf0, useMounted } from "@/components/app/ui";
import { LockLink } from "@/components/app/PremiumPrompts";
import { useMe } from "@/components/MeProvider";
import { api, can } from "@/lib/api";
import { upgradeHref } from "@/lib/carry";
import { shortDate, todayISO } from "@/lib/day";
import {
  clock, restOf, closeRow, current, keepSession, loadToKg, nextFelt, recordText, savedSession, sendLeftovers, sentFelt, sessionApi, setDone, setFelt, setsText, settled, showLoad, start, suggested, undo, unitOf,
  type GuidedSession as Session, type LoggedSet, type SessionItem, type SessionState,
} from "@/lib/session";
import { FeelingPicker } from "./Feeling";
import "./session.css";
import { MUSCLE_LABEL, EQUIPMENT_LABEL, doseText, type TrainingDay, trainingApi } from "@/lib/training";

const TROPHY = "M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0V4ZM7 6H4v1a4 4 0 0 0 4 4M17 6h3v1a4 4 0 0 1-4 4";
const SOUND = "iam_seance_son";
const plural = (n: number, one: string, many = one + "s") => `${nf0.format(n)} ${n > 1 ? many : one}`;

/** The screen stays lit while training, where the browser allows it. Asked again after each return to the page. */
function useAwake(on: boolean) {
  useEffect(() => {
    if (!on || !("wakeLock" in navigator)) return;
    let lock: WakeLockSentinel | null = null, gone = false;
    const ask = () => { if (document.visibilityState === "visible") navigator.wakeLock.request("screen").then((l) => { if (gone) l.release().catch(() => {}); else lock = l; }).catch(() => {}); };
    ask();
    document.addEventListener("visibilitychange", ask);
    return () => { gone = true; document.removeEventListener("visibilitychange", ask); lock?.release().catch(() => {}); };
  }, [on]);
}

/** Seconds left until a time, read from the clock four times a second. onEnd once, only if the page saw it end (not on a late return). */
function useCountdown(until: number | null, onEnd: (late: boolean) => void) {
  const [now, setNow] = useState(() => Date.now());
  const end = useRef(onEnd);
  useEffect(() => { end.current = onEnd; });
  // Before the paint: never a frame with the time of a moment ago.
  useLayoutEffect(() => {
    if (until === null) return;
    let done = false;
    const tick = () => { const t = Date.now(); setNow(t); if (!done && t >= until) { done = true; end.current(t - until > 3000); } };
    tick();
    const timer = setInterval(tick, 250);
    document.addEventListener("visibilitychange", tick);
    return () => { clearInterval(timer); document.removeEventListener("visibilitychange", tick); };
  }, [until]);
  return until === null ? 0 : Math.max(0, Math.ceil((until - now) / 1000));
}

/** The big button stays in the same place from screen to screen: a double tap must not note a set that was not done. */
function useSettled() {
  const [ok, setOk] = useState(false);
  useEffect(() => { const t = setTimeout(() => setOk(true), 450); return () => clearTimeout(t); }, []);
  return ok;
}

export function GuidedSession() {
  const { me } = useMe();
  const allowed = can(me, "guided-session");
  const [date] = useState(todayISO);
  const [data, setData] = useState<Session | null>(null);
  const [state, setState] = useState<SessionState | null>(null);
  const [metric, setMetric] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const mounted = useMounted();

  const load = useCallback(() => {
    setError(null);
    sendLeftovers(date).then(() => sessionApi.get(date)).then((d) => { setData(d); setState((s) => s ?? savedSession(date)); }).catch(() => setError("Ta séance n'a pas pu être chargée. Vérifie ta connexion."));
  }, [date]);
  useEffect(() => { if (allowed) { load(); api.getProfile().then((p) => setMetric(p.unitSystem === "Metric")).catch(() => {}); } }, [allowed, load]);
  const change = useCallback((f: (s: SessionState) => SessionState) => setState((s) => { if (!s) return s; const n = f(s); keepSession(n); return n; }), []);

  // ---------- Saving: each finished row is sent once; no network, it waits and is sent again ----------
  const sending = useRef(false);
  const pending = state?.pending[0];
  const [offline, setOffline] = useState(false);
  const send = useCallback(async () => {
    if (!state || !pending || sending.current) return;
    sending.current = true;
    try {
      const r = await sessionApi.done(state.date, pending, state.sets[pending]);
      change((s) => ({ ...s, pending: s.pending.filter((x) => x !== pending), records: r.record ? { ...s.records, [pending]: r.record } : s.records }));
      setOffline(false);
    } catch (e) {
      if (settled(e)) change((s) => ({ ...s, pending: s.pending.filter((x) => x !== pending) }));
      else setOffline(true);
    } finally { sending.current = false; }
  }, [state, pending, change]);
  useEffect(() => { if (pending && !offline) send(); }, [pending, offline, send]);
  // How it felt: after a short pause, so that a word being written is one call and not one per letter.
  const feltId = state ? nextFelt(state) : undefined, felt = feltId ? state?.feels?.[feltId] : undefined, day = state?.date;
  useEffect(() => {
    if (!feltId || !felt || !day || offline) return;
    const t = setTimeout(() => {
      trainingApi.feel(day, feltId, felt.feeling, felt.note).then(() => change((s) => sentFelt(s, feltId, felt)))
        .catch((e) => { if (settled(e)) change((s) => sentFelt(s, feltId, felt)); else setOffline(true); });
    }, 700);
    return () => clearTimeout(t);
  }, [feltId, felt, day, offline, change]);
  useEffect(() => {
    if (!offline) return;
    const again = () => setOffline(false);
    const timer = setInterval(again, 20_000);
    window.addEventListener("online", again);
    return () => { clearInterval(timer); window.removeEventListener("online", again); };
  }, [offline]);

  // ---------- Sound: created on the member's own tap, as browsers require ----------
  const audio = useRef<AudioContext | null>(null);
  const [sound, setSound] = useState(true);
  useEffect(() => { try { setSound(localStorage.getItem(SOUND) !== "0"); } catch { /* on */ } }, []);
  const wake = () => { try { audio.current ??= new AudioContext(); audio.current.resume().catch(() => {}); } catch { /* no sound here */ } };
  const ring = useCallback(() => {
    navigator.vibrate?.([200, 100, 200]);
    const a = audio.current;
    if (!sound || !a) return;
    [0, 0.22, 0.44].forEach((at, i) => {
      const o = a.createOscillator(), g = a.createGain();
      o.frequency.value = i === 2 ? 990 : 740;
      g.gain.setValueAtTime(0.0001, a.currentTime + at);
      g.gain.exponentialRampToValueAtTime(0.35, a.currentTime + at + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, a.currentTime + at + 0.18);
      o.connect(g).connect(a.destination);
      o.start(a.currentTime + at); o.stop(a.currentTime + at + 0.2);
    });
  }, [sound]);

  useAwake(!!state && !state.endedAt);
  useEffect(() => { document.body.style.overflow = "hidden"; return () => { document.body.style.overflow = ""; }; }, []);

  const x = data && state ? current(data.items, state) : null;
  const total = data?.items.length ?? 0;
  const left = data ? data.items.filter((i) => !i.entryId && !state?.closed.includes(i.item.id)).length : 0;

  const body = () => {
    if (!me.hasProfile) return <Note title="Complète ton profil d'abord" text="Ta séance se calcule avec ton poids." href="/app" label="Compléter mon profil" />;
    if (!allowed) return <Locked />;
    if (error) return <div className="m-auto w-full max-w-md"><ErrorNote>{error}</ErrorNote><button type="button" onClick={load} className="btn-primary mt-4 min-h-12 w-full justify-center">Réessayer</button></div>;
    if (!data) return <div className="m-auto"><Spinner /></div>;
    if (!data.items.length) return <Note title="Rien de prévu aujourd'hui" text={data.planId ? "C'est un jour de repos dans ton plan." : "Suis un plan ou un programme, et sa séance du jour se fera ici."} href={data.planId ? "/app/entrainement" : "/app/entrainement?vue=plans"} label={data.planId ? "Voir ma journée" : "Choisir un plan"} />;
    if (state && (state.endedAt || !x)) return <Summary data={data} s={state} metric={metric} waiting={state.pending.length} change={change} onRetry={() => setOffline(false)} />;
    if (!state && left === 0) return <Note title="Séance terminée. Bravo!" text="Tout est déjà noté pour aujourd'hui." href="/app/entrainement" label="Voir ma journée" />;
    if (!state) return <Intro data={data} metric={metric} onStart={() => { wake(); const s = start(date, Date.now()); keepSession(s); setState(s); }} />;
    if (state.rest) return <Rest key={state.rest.until} s={state} x={x!} metric={metric} ring={ring} change={change} items={data.items} pro={data.feelingFor} />;
    return <SetScreen key={`${x!.item.id}-${state.sets[x!.item.id]?.length ?? 0}`} x={x!} s={state} metric={metric} ring={ring} items={data.items} change={(f) => { wake(); change(f); }} />;
  };

  if (!mounted) return null;
  // Over the whole page: no menu to touch by mistake between two sets. The way out stays in the corner.
  return createPortal(
    <div data-seance className="fixed inset-0 z-40 flex flex-col overflow-y-auto bg-[#0d2b20] text-white" style={{ ...FIXED, paddingTop: "env(safe-area-inset-top)", paddingBottom: "env(safe-area-inset-bottom)" }}>
      <header className="mx-auto flex w-full max-w-lg items-center gap-3 px-4 pt-3">
        <Link href="/app/entrainement" aria-label="Quitter la séance (elle reste en cours)" className="-ml-1 grid h-11 w-11 shrink-0 place-items-center rounded-full text-white/80 hover:bg-white/10"><Ico d="M6 6l12 12M18 6 6 18" size={22} /></Link>
        <div className="min-w-0 flex-1 text-center">
          <h1 className="truncate text-sm font-semibold text-white/80">{data?.planName ?? "Ma séance"}</h1>
          {state && total > 0 && <div role="progressbar" aria-label="Exercices terminés" aria-valuemin={0} aria-valuemax={total} aria-valuenow={total - left} className="mt-1.5 flex gap-1">
            {data!.items.map((i) => <span key={i.item.id} className={`h-1 flex-1 rounded-full ${i.entryId || state.closed.includes(i.item.id) ? "bg-[#a6dc8c]" : i === x ? "bg-[var(--now)]" : "bg-white/20"}`} />)}
          </div>}
        </div>
        <button type="button" aria-pressed={sound} aria-label="Son de la minuterie" onClick={() => { wake(); setSound(!sound); try { localStorage.setItem(SOUND, sound ? "0" : "1"); } catch { /* this session only */ } }}
          className={`-mr-1 grid h-11 w-11 shrink-0 place-items-center rounded-full hover:bg-white/10 ${sound ? "text-white" : "text-white/55"}`}>
          <Ico d={sound ? "M4 9v6h4l5 4V5L8 9H4ZM17 8.5a5 5 0 0 1 0 7M19.5 6a8.5 8.5 0 0 1 0 12" : "M4 9v6h4l5 4V5L8 9H4ZM17 9.5l5 5M22 9.5l-5 5"} size={21} />
        </button>
      </header>
      {offline && state && !state.endedAt && <p role="status" className="mx-auto mt-2 w-full max-w-lg px-4 text-center text-[13px] text-[#f5d9a8]">Pas de réseau. Ta séance est gardée sur ton téléphone et sera envoyée au retour du signal.</p>}
      <main className="mx-auto flex w-full max-w-lg flex-1 flex-col px-4 pb-6 pt-4">{body()}</main>
    </div>, document.body);
}

/** This screen is dark in both themes. Colors named here are out of reach of the generated dark theme, which would lighten them. */
const FIXED = { "--on-lime": "#0d2b20", "--on-gold": "#2b1a02", "--now": "rgb(255 255 255 / .65)" } as React.CSSProperties;
const PRIMARY = "iam-go inline-flex min-h-14 w-full items-center justify-center gap-2 rounded-full bg-[#a6dc8c] px-6 text-lg font-bold text-[var(--on-lime)] hover:bg-[#b9e6a3] active:scale-[.98] transition";
const QUIET = "inline-flex min-h-11 items-center justify-center gap-1.5 rounded-full px-4 text-sm font-semibold text-white/80 hover:bg-white/10";

function Note({ title, text, href, label }: { title: string; text: string; href: string; label: string }) {
  return <div className="m-auto max-w-sm text-center"><h2 className="font-display text-3xl font-bold">{title}</h2><p className="mt-2 text-white/75">{text}</p><Link href={href} className={`${PRIMARY} mt-6`}>{label}</Link></div>;
}

/** A free member: what it is, and that their training stays free. */
function Locked() {
  return (
    <div className="m-auto max-w-sm text-center">
      <span className="mx-auto grid h-16 w-16 place-items-center rounded-3xl bg-white/10 text-[#a6dc8c]"><Ico d={ICONS.lock} size={28} /></span>
      <h2 className="mt-5 font-display text-3xl font-bold leading-tight">La séance guidée, avec Premium</h2>
      <ul className="mt-4 space-y-2 text-left text-white/85">
        {["Une série à la fois, sans rien chercher", "La minuterie de repos part toute seule", "Ce que tu as fait la dernière fois, sous tes yeux", "Tes records soulignés quand tu les bats"].map((t) => <li key={t} className="flex gap-2.5"><Ico d={ICONS.check} size={18} className="mt-0.5 shrink-0 text-[#a6dc8c]" />{t}</li>)}
      </ul>
      <LockLink moment="guided-session" href={upgradeHref("seance", "/app/entrainement/seance")} className={`${PRIMARY} mt-6`}>Voir Premium</LockLink>
      <Link href="/app/entrainement" className={`${QUIET} mt-2 w-full`}>Noter ma séance à la main, gratuitement</Link>
    </div>
  );
}

function Intro({ data, metric, onStart }: { data: Session; metric: boolean; onStart: () => void }) {
  const rows = data.items.filter((i) => !i.entryId);
  const minutes = Math.round(rows.reduce((n, i) => n + i.item.minutes, 0));
  return (
    <>
      <div className="iam-cover"><p className="iam-kicker">Ta séance du jour</p>
      <h2 className="mt-1 font-display text-4xl font-bold leading-tight">{plural(rows.length, "exercice")}, environ {minutes} min</h2>
      <span>{plural(rows.reduce((sum, row) => sum + row.item.sets, 0), "série")} au programme</span></div>
      <ul className="iam-lineup mt-5 divide-y divide-white/10">
        {rows.map(({ item, last }) => (
          <li key={item.id} className="py-3"><div>
            <span className="flex items-baseline justify-between gap-3"><span className="font-semibold">{item.exercise.name}</span><span className="shrink-0 tabular-nums text-white/75">{doseText(item.exercise.measure, item.sets, item.amount)}</span></span>
            {last && <span className="block text-[13px] text-white/65">La dernière fois : {setsText(last.sets, item.exercise.measure, metric)}</span>}
          </div></li>
        ))}
      </ul>
      <div className="mt-auto pt-6">
        <button type="button" onClick={onStart} className={PRIMARY}>Commencer</button>
        <p className="mt-3 text-center text-[13px] text-white/65">Tu peux quitter et revenir : ta séance reste où tu l&apos;as laissée.</p>
      </div>
    </>
  );
}

type Change = (f: (s: SessionState) => SessionState) => void;

function Stepper({ label, value, onChange, step, unit, decimal }: { label: string; value: string; onChange: (v: string) => void; step: number; unit: string; decimal?: boolean }) {
  const n = Number(value.replace(",", ".")) || 0;
  const put = (v: number) => onChange(String(Math.max(0, Math.round(v * 2) / 2)).replace(".", ","));
  const b = "grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-white/10 text-2xl font-bold hover:bg-white/20 active:scale-95 transition";
  return (
    <div role="group" aria-label={label} className="rounded-3xl bg-white/[0.06] p-3">
      <span className="block text-center text-[13px] font-semibold text-white/70">{label}</span>
      <div className="mt-1 flex items-center justify-between gap-2">
        <button type="button" aria-label={`${label} : moins`} onClick={() => put(n - step)} className={b}>−</button>
        <label className="flex min-w-0 flex-1 items-baseline justify-center gap-1.5">
          <input aria-label={label} inputMode={decimal ? "decimal" : "numeric"} value={value} placeholder="–" onFocus={(e) => e.target.select()} onChange={(e) => onChange(e.target.value.replace(decimal ? /[^\d.,]/g : /\D/g, "").slice(0, 5))}
            className="w-24 bg-transparent text-center font-display text-5xl font-bold tabular-nums text-white outline-none placeholder:text-white/35 focus-visible:rounded-xl focus-visible:ring-2 focus-visible:ring-[#a6dc8c]" />
          <span className="text-white/65">{unit}</span>
        </label>
        <button type="button" aria-label={`${label} : plus`} onClick={() => put(n + step)} className={b}>+</button>
      </div>
    </div>
  );
}

function SetMeter({ index, count }: { index: number; count: number }) {
  const step = 100 / count;
  return <svg className="iam-meter" viewBox="0 0 100 100" aria-hidden="true">
    {Array.from({ length: count }, (_, i) => <circle key={i} cx="50" cy="50" r="43" pathLength="100"
      fill="none" strokeWidth="6" stroke={i < index ? "#d2fc8f" : i === index ? "#ffffff" : "#ffffff30"}
      transform={`rotate(${-90 + i * 360 / count} 50 50)`} strokeDasharray={`${step * .91} 100`} />)}
    <text x="50" y="60" textAnchor="middle" fill="white" fontWeight="700" fontSize="30">{index+1}<tspan fontSize="17" fill="#cfddda">/{count}</tspan></text>
  </svg>;
}

function effort(set: LoggedSet, item: SessionItem["item"], metric: boolean) {
  const weight = set.weightKg && item.exercise.measure === "Reps" && item.exercise.equipment !== "None"
    ? ` · ${showLoad(set.weightKg, metric).toLocaleString("fr-CA")} ${metric ? "kg" : "lb"}` : "";
  return `${set.amount} ${unitOf(item.exercise.measure)}${weight}`;
}

function SetScreen({ x, s, metric, ring, change, items }: { x: SessionItem; s: SessionState; metric: boolean; ring: () => void; change: Change; items: SessionItem[] }) {
  const { item, last } = x;
  const m = item.exercise.measure;
  const done = s.sets[item.id] ?? [];
  const [first] = useState(() => suggested(x, done));
  const [amount, setAmount] = useState(String(first.amount));
  const [load, setLoad] = useState(first.weightKg ? String(showLoad(first.weightKg, metric)).replace(".", ",") : "");
  const [until, setUntil] = useState<number | null>(null);
  const [bad, setBad] = useState(false);
  // The unit arrives with the profile, sometimes after the first screen.
  useEffect(() => { setLoad(first.weightKg ? String(showLoad(first.weightKg, metric)).replace(".", ",") : ""); }, [metric, first.weightKg]);
  const n = Number(amount) || 0;
  const timed = m !== "Reps";
  const seconds = useCountdown(until, (late) => { if (!late) ring(); finish(n); });
  const ready = useSettled();
  const withLoad = m === "Reps" && item.exercise.equipment !== "None";

  function finish(value: number) {
    const w = Number(load.replace(",", ".")) || 0;
    if (value < 1 || value > 600 || (withLoad && w > (metric ? 500 : 1100))) { setBad(true); return; }
    const set: LoggedSet = { amount: value, weightKg: withLoad && w > 0 ? loadToKg(w, metric) : null };
    change((st) => setDone(items, st, set, Date.now()));
  }
  return (
    <>
      <div className="iam-current">
        <div><p className="iam-kicker">{MUSCLE_LABEL[item.exercise.muscle]} · {EQUIPMENT_LABEL[item.exercise.equipment]}</p>
        <h2 className="font-display text-3xl font-bold leading-tight">{item.exercise.name}</h2>
        <p className="iam-phase">Série {done.length + 1} sur {item.sets}{restOf(item) > 0 && <span> · Repos {clock(restOf(item))}</span>}</p></div>
        <SetMeter index={done.length} count={item.sets} />
      </div>
      {withLoad && !!item.weightKg && <p className="mt-2 text-center">Cible du plan · <strong>{effort({ amount: item.amount, weightKg: item.weightKg }, item, metric)}</strong></p>}
      {item.note && <p className="mt-1.5 text-center text-white/75">{item.note}</p>}
      <p className="mt-2 text-center text-[15px] text-white/75">{last ? <>La dernière fois : <strong className="text-white">{setsText(last.sets, m, metric)}</strong> <span className="whitespace-nowrap">({shortDate(last.date)})</span></> : withLoad ? "Première fois. Prends le temps de trouver la bonne charge." : "Première fois. Vas-y à ton rythme."}</p>

      {done.length > 0 && <details className="iam-history"><summary>Séries faites ({done.length}) <strong>{effort(done[done.length - 1], item, metric)}</strong></summary>
        {done.map((set, i) => <p key={i}>Série {i + 1}<span>{effort(set, item, metric)}</span></p>)}
      </details>}
      <div className="my-auto flex flex-col gap-3 py-5">
        {until !== null ? (
          <div className="text-center"><p role="timer" className="font-display text-8xl font-bold tabular-nums">{clock(seconds)}</p><p className="mt-1 text-white/70">Tiens bon!</p></div>
        ) : (
          <>
            <Stepper label={m === "Reps" ? "Répétitions" : m === "Seconds" ? "Secondes" : "Minutes"} unit={unitOf(m)} value={amount} onChange={(v) => { setAmount(v); setBad(false); }} step={m === "Seconds" ? 5 : 1} />
            {withLoad && <Stepper label="Charge" unit={metric ? "kg" : "lb"} value={load} onChange={(v) => { setLoad(v); setBad(false); }} step={metric ? 2.5 : 5} decimal />}
          </>
        )}
        {bad && <p role="alert" className="text-center text-sm font-semibold text-[#ffc9bd]">Vérifie les chiffres de cette série.</p>}
      </div>

      {until !== null
        ? <button type="button" className={PRIMARY} onClick={() => { const did = n * (m === "Minutes" ? 60 : 1) - seconds; setUntil(null); finish(Math.max(1, m === "Minutes" ? Math.round(did / 60) : did)); }}>Arrêter ici</button>
        : timed ? <button type="button" disabled={!ready} className={PRIMARY} onClick={() => (n < 1 || n > 600 ? setBad(true) : setUntil(Date.now() + n * (m === "Minutes" ? 60 : 1) * 1000))}><Ico d={ICONS.clock} size={20} />Démarrer</button>
        : <button type="button" disabled={!ready} className={PRIMARY} onClick={() => finish(n)}><Ico d={ICONS.check} size={20} />Série faite</button>}
      <div className="mt-2 flex flex-wrap justify-center gap-x-1">
        {timed && until === null && <button type="button" onClick={() => finish(n)} className={QUIET}>C&apos;est déjà fait</button>}
        {done.length > 0 && until === null && <button type="button" onClick={() => change((st) => undo(items, st))} className={QUIET}><Ico d={ICONS.redo} size={16} />Reprendre la série {done.length}</button>}
        {until === null && <button type="button" onClick={() => change((st) => closeRow(items, st, Date.now()))} className={QUIET}>{done.length ? "Arrêter cet exercice" : "Passer cet exercice"}</button>}
      </div>
      {item.exercise.instructions && until === null && (
        <details className="mt-3 rounded-3xl bg-white/[0.06] p-4"><summary className="cursor-pointer font-semibold">Comment le faire</summary><ol className="mt-3 list-decimal space-y-1.5 pl-5 text-[15px] text-white/85">{item.exercise.instructions.split("\n").filter(Boolean).map((l) => <li key={l}>{l}</li>)}</ol></details>
      )}
    </>
  );
}

function Rest({ s, x, metric, ring, change, items, pro }: { s: SessionState; x: SessionItem; metric: boolean; ring: () => void; change: Change; items: SessionItem[]; pro?: string | null }) {
  const rest = s.rest!;
  const ready = useSettled();
  const over = () => change((st) => ({ ...st, rest: null }));
  // In the middle of a word for the pro, the end of the rest rings but leaves the screen there.
  const writing = useRef(false);
  const seconds = useCountdown(rest.until, (late) => { if (!late) ring(); if (!writing.current) over(); });
  const done = s.sets[x.item.id]?.length ?? 0;
  // The row just finished: its record, if the server found one.
  const before = done === 0 ? s.closed.at(-1) : undefined;
  const record = before ? s.records[before] : undefined;
  const broke = record && items.find((i) => i.item.id === before);
  const next = suggested(x, s.sets[x.item.id] ?? []);
  const previous = done ? x : items.find(i => i.item.id === before);
  const logged = previous && s.sets[previous.item.id]?.at(-1);
  const asks = !!pro && !!before && !!s.sets[before]?.length;
  const r = 108, c = 2 * Math.PI * r;
  return (
    <>
      <p className="text-center text-sm font-semibold uppercase tracking-[0.12em] text-[#a6dc8c]">Repos</p>
      <div className={`iam-rest relative mx-auto my-auto grid h-64 w-64 place-items-center py-4 ${asks ? "iam-rest-small" : ""}`}>
        <svg aria-hidden viewBox="0 0 240 240" className="absolute inset-0 -rotate-90"><circle cx="120" cy="120" r={r} fill="none" stroke="#fff" strokeOpacity=".12" strokeWidth="12" /><circle cx="120" cy="120" r={r} fill="none" stroke="#d2fc8f" strokeWidth="12" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - Math.min(1, seconds / rest.seconds))} className="transition-[stroke-dashoffset] duration-300 motion-reduce:transition-none" /></svg>
        <p role="timer" aria-label="Temps de repos restant" className="font-display text-6xl font-bold tabular-nums">{clock(seconds)}</p>
      </div>
      {previous && logged && <p className="iam-logged"><Ico d={ICONS.check} size={17}/> Série faite · {effort(logged, previous.item, metric)}</p>}
      {broke && <p role="status" className="mb-3 flex items-center gap-3 rounded-3xl bg-[#e9a23b] p-4 text-[var(--on-gold)]"><Ico d={TROPHY} size={26} className="shrink-0" /><span><strong className="block font-display text-lg leading-tight">Nouveau record!</strong>{broke.item.exercise.name} : {recordText(record, broke.item.exercise.measure, metric)}</span></p>}
      {asks && <div className="mb-4"><FeelingPicker night pro={pro} value={s.feels?.[before]?.feeling ?? null} note={s.feels?.[before]?.note ?? ""} onWriting={(on) => { writing.current = on; }} onChange={(feeling, note) => change((st) => setFelt(st, before, { feeling, note }))} /></div>}
      <div className="iam-next rounded-3xl bg-white/[0.06] p-4">
        <p className="iam-kicker">Ensuite</p>
        <p className="font-display text-xl font-bold">{x.item.exercise.name}</p>
        <p className="text-white/75">Série {done + 1} sur {x.item.sets} · {effort(next, x.item, metric)}</p>
      </div>
      <div className="mt-4 flex gap-2">
        <button type="button" onClick={() => change((st) => (st.rest ? { ...st, rest: { until: st.rest.until + 15_000, seconds: st.rest.seconds + 15 } } : st))} className="min-h-14 flex-1 rounded-full border border-white/25 font-bold hover:bg-white/10">+ 15 s</button>
        <button type="button" disabled={!ready} onClick={over} className={`${PRIMARY} !w-auto flex-[2]`}>Je suis prêt</button>
      </div>
      {done > 0 && <button type="button" onClick={() => change((st) => undo(items, st))} className={`${QUIET} mt-2 self-center`}><Ico d={ICONS.redo} size={16} />Corriger la série {done}</button>}
    </>
  );
}

function Summary({ data, s, metric, waiting, change, onRetry }: { data: Session; s: SessionState; metric: boolean; waiting: number; change: Change; onRetry: () => void }) {
  const [day, setDay] = useState<TrainingDay | null>(null);
  useEffect(() => { if (waiting === 0) { trainingApi.day(s.date).then(setDay).catch(() => {}); } }, [waiting, s.date]);
  const rows = data.items.filter((i) => s.sets[i.item.id]?.length);
  const sets = rows.reduce((n, i) => n + s.sets[i.item.id].length, 0);
  const records = rows.filter((i) => s.records[i.item.id]);
  const minutes = Math.max(1, Math.round(((s.endedAt ?? Date.now()) - s.startedAt) / 60_000));
  // Every row saved: nothing left to keep in the browser.
  const unfelt = s.unfelt?.length ?? 0, pro = data.feelingFor;
  useEffect(() => { if (waiting === 0 && unfelt === 0) keepSession(null); }, [waiting, unfelt]);
  return (
    <>
      <p className="mt-2 text-center text-sm font-semibold uppercase tracking-[0.12em] text-[#a6dc8c]">{rows.length ? "Séance terminée" : "Séance passée"}</p>
      <h2 className="mt-1 text-center font-display text-4xl font-bold leading-tight">{rows.length ? "Bravo!" : "Ce sera pour une autre fois."}</h2>
      {rows.length > 0 && (
        <dl className="mt-5 grid grid-cols-3 gap-2 text-center">
          {[[`${nf0.format(minutes)} min`, "du début à la fin"], [nf0.format(sets), sets > 1 ? "séries" : "série"], [day ? nf0.format(day.kcal) : "…", "kcal aujourd'hui, estimé"]].map(([v, k]) => (
            <div key={k} className="flex flex-col-reverse justify-end rounded-3xl bg-white/[0.06] p-3"><dt className="text-[12.5px] leading-tight text-white/70">{k}</dt><dd className="font-display text-2xl font-bold tabular-nums">{v}</dd></div>
          ))}
        </dl>
      )}
      {records.length > 0 && (
        <section aria-labelledby="records" className="mt-4 rounded-3xl bg-[#e9a23b] p-4 text-[var(--on-gold)]">
          <h3 id="records" className="flex items-center gap-2 font-display text-xl font-bold"><Ico d={TROPHY} size={22} />{records.length > 1 ? `${records.length} nouveaux records!` : "Nouveau record!"}</h3>
          <ul className="mt-2 space-y-1">{records.map((i) => <li key={i.item.id}><strong>{i.item.exercise.name}</strong> : {recordText(s.records[i.item.id], i.item.exercise.measure, metric)}</li>)}</ul>
        </section>
      )}
      <ul className="mt-4 divide-y divide-white/10">
        {rows.map((i) => <li key={i.item.id} className="flex items-baseline justify-between gap-3 py-2.5"><span className="font-semibold">{i.item.exercise.name}</span><span className="text-right tabular-nums text-white/80">{setsText(s.sets[i.item.id], i.item.exercise.measure, metric)}</span></li>)}
      </ul>
      {pro && rows.length > 0 && (
        <section aria-labelledby="ressenti" className="mt-5">
          <h3 id="ressenti" className="font-display text-xl font-bold">Dis à {pro} comment c&apos;était</h3>
          <div className="mt-3 space-y-5">
            {rows.map(({ item }) => <FeelingPicker key={item.id} night legend={item.exercise.name} pro={pro} value={s.feels?.[item.id]?.feeling ?? null} note={s.feels?.[item.id]?.note ?? ""} onChange={(feeling, note) => change((st) => setFelt(st, item.id, { feeling, note }))} />)}
          </div>
        </section>
      )}
      <div className="mt-auto pt-6">
        {waiting > 0 && <div role="status" className="mb-3 rounded-3xl bg-white/10 p-4 text-center text-sm"><p>{plural(waiting, "exercice")} à enregistrer. C&apos;est gardé sur ce téléphone.</p><button type="button" onClick={onRetry} className="mt-1 min-h-11 font-bold underline">Réessayer maintenant</button></div>}
        <Link href="/app/entrainement" className={PRIMARY}>Voir ma journée</Link>
      </div>
    </>
  );
}
