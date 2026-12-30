"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { WorkoutPlanEditor } from "@/components/training/WorkoutPlanEditor";
import { ApiError, proApi, type Client, type LinkStatus } from "@/lib/api";
import { planSize } from "@/components/pro/ProPlans";
import { WatchList } from "@/components/pro/WatchList";
import { longDate, shortDate, todayISO } from "@/lib/day";
import {
  FEELING_LABEL, doseText, loadText, proPlansApi, proTrainingApi, trainingApi,
  type ClientTraining, type ExerciseMeasure, type ProPlan, type ProgramCard, type ProTrainingPlan, type ProTrainingSummary, type SetDone,
} from "@/lib/training";
import type { UnitSystem } from "@/lib/api";
import { Card, ErrorNote, ICONS, Ico, Sheet, Spinner, nf0 } from "../app/ui";

const why = (e: unknown, fallback: string) => (e instanceof ApiError ? e.message : fallback);

/** The training week a pro writes in a client's file, then sends. After that, every change shows right away in the client's app. */
export function TrainingWeek({ client }: { client: Client }) {
  const T = useMemo(() => proTrainingApi(client.id), [client.id]);
  const [list, setList] = useState<ProTrainingSummary[] | null>(null);
  const [cur, setCur] = useState<ProTrainingPlan | null>(null);
  const [link, setLink] = useState<LinkStatus | null>(null);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [said, setSaid] = useState<string | null>(null);
  const [armed, setArmed] = useState(false);

  const open = useCallback((id: string) => T.get(id).then((p) => { setCur(p); setSaid(null); setArmed(false); }), [T]);
  useEffect(() => {
    T.list().then((l) => { setList(l); if (l[0]) open(l[0].id); }).catch(() => { setList([]); setError("Impossible de charger les plans d'entraînement."); });
    proApi.link(client.id).then(setLink).catch(() => {});
  }, [T, open, client.id]);

  async function run(p: () => Promise<ProTrainingPlan>, then?: string) {
    setError(null); setSaid(null);
    try { const r = await p(); setCur(r); T.list().then(setList).catch(() => {}); if (then) setSaid(then); }
    catch (e) { setError(why(e, "Impossible d'enregistrer. Réessaie.")); }
  }
  async function remove() {
    if (!cur) return;
    if (!armed) { setArmed(true); return; }
    try {
      await T.remove(cur.plan.id);
      const l = await T.list();
      setList(l); setCur(null); setArmed(false);
      if (l[0]) open(l[0].id);
    } catch (e) { setError(why(e, "Impossible de supprimer le plan.")); }
  }

  if (!list) return <Spinner />;
  const name = client.firstName;
  const reached = link?.status === "linked" && link.training;
  return (
    <div className="flex flex-col gap-4">
      {link && <Scope link={link} client={client} onChange={setLink} />}
      {error && <ErrorNote>{error}</ErrorNote>}
      {list.length === 0 ? (
        <Card className="text-center">
          <p className="font-display text-xl font-bold">Aucun plan d&apos;entraînement pour {name}</p>
          <p className="mx-auto mt-2 max-w-md text-spruce/70">Monte sa semaine, jour par jour. {name} ne la voit pas avant que tu l&apos;envoies.</p>
          <button type="button" onClick={() => setStarting(true)} className="btn-primary mt-5 min-h-11 !px-5"><Ico d={ICONS.plus} size={18} />Monter sa semaine</button>
        </Card>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-2">
            {list.length > 1 && (
              <select aria-label="Choisir un plan" value={cur?.plan.id ?? ""} onChange={(e) => open(e.target.value)} className="h-11 min-w-0 max-w-full rounded-xl border border-spruce/15 bg-white px-3 font-semibold">
                {list.map((p) => <option key={p.id} value={p.id}>{p.name}{p.sentAt ? "" : " (brouillon)"}</option>)}
              </select>
            )}
            <button type="button" onClick={() => setStarting(true)} className="btn-ghost min-h-11 border-spruce/15 bg-white !px-4"><Ico d={ICONS.plus} size={18} />Nouveau plan</button>
          </div>
          {!cur ? <Spinner /> : (
            <Card>
              <div className="flex flex-wrap items-end justify-between gap-3">
                <Editable key={`n${cur.plan.id}`} label="Nom du plan" value={cur.plan.name} max={150} onSave={(v) => v.trim() && run(() => T.update(cur.plan.id, { name: v.trim() }))} big />
                <div className="flex flex-wrap items-center gap-2">
                  {cur.sentAt
                    ? <button type="button" onClick={() => run(() => T.send(cur.plan.id), reached ? `${name} est au courant du changement.` : `${name} verra le plan dès que son compte sera lié.`)} className="btn-ghost min-h-11 border-spruce/15 bg-white !px-5">Prévenir d&apos;un changement</button>
                    : <button type="button" onClick={() => run(() => T.send(cur.plan.id), reached ? `Envoyé. ${name} voit son plan dans l'app.` : `C'est prêt. ${name} verra le plan dès que son compte sera lié.`)} className="btn-primary min-h-11 !px-5">Envoyer à {name}</button>}
                </div>
              </div>
              <p className="mt-1 text-sm text-spruce/65">{cur.sentAt ? `Envoyé le ${new Date(cur.sentAt).toLocaleDateString("fr-CA", { day: "numeric", month: "long" })}. Tes changements paraissent tout de suite dans son app.` : `Brouillon : ${name} ne le voit pas encore.`}</p>
              {said && <p role="status" className="mt-3 rounded-2xl bg-sprout-2 px-4 py-3 text-sm font-semibold">{said}</p>}
              <div className="mt-4"><Editable key={`m${cur.plan.id}`} label={`Ton mot pour ${name}`} value={cur.plan.notes ?? ""} max={600} placeholder="Ex. on commence doucement, je t'ajuste ça chaque semaine." onSave={(v) => run(() => T.update(cur.plan.id, { notes: v.trim() }))} /></div>
              <div className="mt-5">
                <WorkoutPlanEditor key={cur.plan.id} plan={cur.plan} setPlan={(plan) => { setCur({ ...cur, plan }); setSaid(null); }} rows={T.rows} loads={client.unitSystem} />
              </div>
              {cur.plan.days.some((d) => d.items.length > 0) && <Keep key={`k${cur.plan.id}`} keep={() => proPlansApi.keep({ clientId: client.id, workoutPlanId: cur.plan.id })} />}
              <button type="button" onClick={remove} className={`mt-4 min-h-11 rounded-full px-5 text-sm font-semibold ${armed ? "bg-[#a3321f] text-white" : "text-[#a3321f] ring-1 ring-[#e7b4ac]"}`}>
                {armed ? "Confirmer : supprimer ce plan" : "Supprimer ce plan"}
              </button>
            </Card>
          )}
        </>
      )}
      <Sheet open={starting} onClose={() => setStarting(false)} title="Nouveau plan d'entraînement">
        {starting && <Start onPick={(c) => { setStarting(false); run(() => T.create(c)); }} />}
      </Sheet>
    </div>
  );
}

/** Not linked, or linked for nutrition only: say what the client will get, and fix it from here. */
function Scope({ link, client, onChange }: { link: LinkStatus; client: Client; onChange: (l: LinkStatus) => void }) {
  const [busy, setBusy] = useState(false);
  if (link.training && link.status !== "none") return null;
  if (link.status !== "linked") return (
    <p className="rounded-2xl bg-[#e3f0fa] px-4 py-3 text-sm text-[#143a5c]">
      {link.status === "pending" ? `Ton invitation à ${client.firstName} est pour la nutrition seulement. Refais-la dans Aperçu en choisissant l'exercice.` : `${client.firstName} n'a pas lié son compte. Invite-le ou invite-la dans Aperçu, en choisissant l'exercice : le plan sera dans son app.`}
    </p>
  );
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-[#e3f0fa] px-4 py-3 text-sm text-[#143a5c]">
      <span className="min-w-0 flex-1 basis-60">Tu suis {client.firstName} en nutrition seulement. Ajoute l&apos;exercice pour que ton plan paraisse dans son app.</span>
      <button type="button" disabled={busy} onClick={async () => { setBusy(true); try { await proApi.setScope(client.id, { nutrition: true, training: true }); onChange({ ...link, training: true }); } catch { setBusy(false); } }}
        className="min-h-11 rounded-full bg-[#1d4f7a] px-5 font-semibold text-white disabled:opacity-60">Ajouter l&apos;exercice</button>
    </div>
  );
}

/** A text saved when it is left. */
export function Editable({ label, value, max, placeholder, big = false, onSave }: { label: string; value: string; max: number; placeholder?: string; big?: boolean; onSave: (v: string) => void }) {
  const [v, setV] = useState(value);
  const commit = () => { if (big && !v.trim()) setV(value); else if (v.trim() !== value.trim()) onSave(v); };
  return (
    <label className="block min-w-0 flex-1 basis-64 text-sm font-bold">{label}
      {big
        ? <input value={v} maxLength={max} onChange={(e) => setV(e.target.value)} onBlur={commit} onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()} className="mt-1 block h-12 w-full rounded-xl border border-spruce/15 bg-white px-3 font-display text-lg font-bold outline-none focus:border-leaf" />
        : <textarea rows={2} value={v} maxLength={max} placeholder={placeholder} onChange={(e) => setV(e.target.value)} onBlur={commit} className="mt-1 block w-full rounded-xl border border-spruce/15 bg-white px-3 py-2.5 text-base font-normal outline-none focus:border-leaf" />}
    </label>
  );
}

/** Put a plan written for this client among "Mes plans", to share it with others. */
export function Keep({ keep }: { keep: () => Promise<ProPlan> }) {
  const [state, setState] = useState<"idle" | "busy" | { id: string } | { error: string }>("idle");
  if (typeof state === "object" && "id" in state) return <p role="status" className="mt-6 text-sm font-semibold">Gardé dans Mes plans. <Link href={`/pro/plans/${state.id}`} className="text-leaf underline">Le partager</Link></p>;
  return (
    <div className="mt-6">
      <button type="button" disabled={state === "busy"} onClick={async () => { setState("busy"); try { setState({ id: (await keep()).id }); } catch (e) { setState({ error: why(e, "Impossible de garder ce plan.") }); } }}
        className="btn-ghost min-h-11 border-spruce/15 bg-white !px-5"><Ico d={ICONS.copy} size={18} />Garder dans Mes plans</button>
      {typeof state === "object" && "error" in state && <p role="alert" className="mt-2 text-sm font-semibold text-[#8a2a20]">{state.error}</p>}
    </div>
  );
}

/** A blank week, a copy of one of the pro's own plans, or of a published program. */
function Start({ onPick }: { onPick: (c: { fromProgramId?: string; fromProPlanId?: string }) => void }) {
  const [mine, setMine] = useState<ProPlan[]>([]);
  useEffect(() => { proPlansApi.list().then((l) => setMine(l.filter((p) => p.exercises > 0))).catch(() => {}); }, []);
  const [programs, setPrograms] = useState<ProgramCard[] | null>(null);
  useEffect(() => { trainingApi.programs().then(setPrograms).catch(() => setPrograms([])); }, []);
  return (
    <div className="grid gap-2">
      <button type="button" onClick={() => onPick({})} className="min-h-16 rounded-2xl bg-white px-4 py-3 text-left ring-1 ring-spruce/10 hover:ring-[#1d4f7a]/40"><b className="block">Semaine vide</b><span className="text-sm text-spruce/65">Tu choisis chaque exercice.</span></button>
      {mine.length > 0 && (
        <>
          <h3 className="mt-3 font-display text-lg font-bold">Partir d&apos;un de mes plans</h3>
          {mine.map((p) => (
            <button key={p.id} type="button" onClick={() => onPick({ fromProPlanId: p.id })} className="min-h-16 rounded-2xl bg-white px-4 py-3 text-left ring-1 ring-spruce/10 hover:ring-[#1d4f7a]/40">
              <b className="block">{p.name}</b><span className="text-sm text-spruce/65">{planSize({ ...p, mealDays: 0 })}. Tu l&apos;ajustes ensuite.</span>
            </button>
          ))}
        </>
      )}
      {!programs ? <Spinner /> : programs.length > 0 && (
        <>
          <h3 className="mt-3 font-display text-lg font-bold">Partir d&apos;un programme I AM</h3>
          {programs.map((p) => (
            <button key={p.id} type="button" onClick={() => onPick({ fromProgramId: p.id })} className="min-h-16 rounded-2xl bg-white px-4 py-3 text-left ring-1 ring-spruce/10 hover:ring-[#1d4f7a]/40">
              <b className="block">{p.name}</b><span className="text-sm text-spruce/65">{p.sessionsPerWeek} séance{p.sessionsPerWeek > 1 ? "s" : ""} par semaine. Tu l&apos;ajustes ensuite.</span>
            </button>
          ))}
        </>
      )}
    </div>
  );
}

// ---------- Follow-up ----------

const setText = (m: ExerciseMeasure, s: SetDone, unit: UnitSystem) => (s.weightKg ? `${loadText(s.weightKg, unit)} × ${s.amount}` : doseText(m, null, s.amount) + (m === "Reps" ? " rép." : ""));

/** What the client gained between the first and the latest best set: load first, otherwise the amount. */
function gain(m: ExerciseMeasure, a: SetDone, b: SetDone, unit: UnitSystem) {
  const sign = (n: number) => (n > 0 ? "+" : n < 0 ? "−" : "");
  if (a.weightKg && b.weightKg) {
    const kg = b.weightKg - a.weightKg;
    if (Math.abs(kg) >= 0.3) return `${sign(kg)}${loadText(Math.abs(kg), unit)}`;
  } else if (!!a.weightKg !== !!b.weightKg) return "";
  const n = b.amount - a.amount;
  return n === 0 ? "" : `${sign(n)}${Math.abs(n)}${m === "Seconds" ? " s" : m === "Minutes" ? " min" : " rép."}`;
}

/** The sessions the client shares: the last four weeks, each exercise since the beginning, and the days one by one. */
export function TrainingSessions({ client, onGoPlan }: { client: Client; onGoPlan: () => void }) {
  const [data, setData] = useState<ClientTraining | null | undefined>(undefined);
  const [msg, setMsg] = useState<{ title: string; text: string } | null>(null);
  const name = client.firstName, unit = client.unitSystem;
  const load = useCallback(() => {
    proTrainingApi(client.id).sessions(todayISO()).then(setData).catch((e) => {
      setData(null);
      const s = e instanceof ApiError ? e.status : 0;
      setMsg(s === 403 ? { title: `${name} ne partage pas ses séances`, text: "C'est son choix, et ça se change en tout temps dans son app : Compte, puis Professionnels liés." }
        : s === 404 ? { title: `${name} n'a pas lié son compte`, text: "Invite ton client dans Aperçu, en choisissant l'exercice. Avec son accord, tu verras ici ses séances." }
        : s === 409 ? { title: `${name} n'a pas encore rempli son profil`, text: "Ses séances paraîtront ici ensuite." }
        : { title: "Impossible de charger ses séances", text: "Réessaie dans un instant." });
    });
  }, [client.id, name]);
  useEffect(() => { load(); }, [load]);

  if (data === undefined) return <Spinner />;
  if (!data) return <Card className="text-center"><p className="font-display text-xl font-bold">{msg?.title}</p><p className="mx-auto mt-2 max-w-md text-spruce/70">{msg?.text}</p></Card>;
  const planned = data.weeks.reduce((a, w) => a + (w.planned ?? 0), 0);
  const done = data.weeks.reduce((a, w) => a + w.done, 0);
  const doneOfPlanned = data.weeks.reduce((a, w) => a + (w.planned == null ? 0 : Math.min(w.done, w.planned)), 0);
  return (
    <div className="flex flex-col gap-4">
      <section aria-label="Quatre dernières semaines" className="rounded-[24px] bg-[#1d4f7a] p-5 text-white sm:p-6">
        <h2 className="font-display text-2xl font-bold">{planned > 0 ? `${doneOfPlanned} jour${doneOfPlanned > 1 ? "s" : ""} sur ${planned} prévus` : done === 0 ? "Rien de noté" : `${done} jour${done > 1 ? "s" : ""} d'entraînement`}</h2>
        <p className="mt-0.5 text-sm text-white/80">Quatre dernières semaines, celle-ci comprise.</p>
        <ul className="mt-4 grid grid-cols-4 gap-2 sm:gap-3">
          {data.weeks.map((w) => (
            <li key={w.start} className="min-w-0">
              <span aria-hidden className="flex gap-1">{Array.from({ length: Math.min(7, Math.max(w.planned ?? 0, w.done, 1)) }, (_, i) => <span key={i} className={`h-3 flex-1 rounded-full ${i < w.done ? "bg-[#b6e59e]" : "border-2 border-white/40"}`} />)}</span>
              <span className="mt-2 block text-sm font-bold">{w.planned == null ? w.done : `${w.done} sur ${w.planned}`}</span>
              <span className="block text-[12px] text-white/75">{shortDate(w.start)}</span>
            </li>
          ))}
        </ul>
        {data.missed && <p className="mt-4 rounded-2xl bg-white/12 px-4 py-3 text-sm font-semibold">{data.missed.done === 0 ? "Aucune séance" : `${data.missed.done} séance${data.missed.done > 1 ? "s" : ""} sur ${data.missed.planned}`} la semaine du {shortDate(data.missed.start)}. Prends de ses nouvelles : sa semaine est peut-être trop chargée.</p>}
      </section>
      <WatchList client={client} rows={data.watch} onDone={load} />
      {data.exercises.length === 0 ? (
        <Card className="text-center"><p className="font-display text-xl font-bold">Aucune séance notée</p><p className="mx-auto mt-2 max-w-md text-spruce/70">Dès que {name} note un exercice, ses charges et ses progrès paraissent ici.</p>
          <button type="button" onClick={onGoPlan} className="btn-primary mt-4 min-h-11 !px-5">Voir sa semaine</button></Card>
      ) : (
        <Card>
          <h2 className="font-display text-lg font-bold">Ses exercices</h2>
          <p className="text-sm text-spruce/65">Sa meilleure série : la première fois, puis la dernière.</p>
          <div className="-mx-2 mt-3 overflow-x-auto px-2">
            <table className="w-full min-w-[600px] text-left text-sm">
              <thead><tr className="text-spruce/65">{["Exercice", "Au début", "Maintenant", "Écart", "Ressenti", "Dernière fois"].map((h) => <th key={h} scope="col" className="border-b border-spruce/10 py-2 pr-3 font-semibold">{h}</th>)}</tr></thead>
              <tbody>{data.exercises.map((e) => (
                <tr key={e.id} className="border-b border-spruce/[0.07] last:border-0">
                  <th scope="row" className="py-3 pr-3 font-bold">{e.name}</th>
                  <td className="py-3 pr-3 tabular-nums">{setText(e.measure, e.first, unit)}</td>
                  <td className="py-3 pr-3 font-bold tabular-nums">{e.days > 1 ? setText(e.measure, e.latest, unit) : "—"}</td>
                  <td className="py-3 pr-3 tabular-nums">{(e.days > 1 && gain(e.measure, e.first, e.latest, unit)) || "—"}</td>
                  <td className={`py-3 pr-3 whitespace-nowrap ${e.feeling === "Hard" ? "font-bold text-[#8a5410]" : ""}`}>{e.feeling ? FEELING_LABEL[e.feeling] : "—"}</td>
                  <td className="py-3 whitespace-nowrap">{shortDate(e.lastOn)}</td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        </Card>
      )}
      {data.days.length > 0 && (
        <Card>
          <h2 className="font-display text-lg font-bold">Ses journées</h2>
          <ul className="mt-2 divide-y divide-spruce/[0.07]">
            {data.days.map((d) => (
              <li key={d.date} className="py-3">
                <p className="font-bold first-letter:uppercase">{longDate(d.date)}</p>
                <ul className="mt-1 space-y-0.5 text-sm text-spruce/80">
                  {d.exercises.map((e, i) => <li key={i}>{e.name} · {[doseText(e.measure, e.sets, e.amount), e.weightKg ? loadText(e.weightKg, unit) : ""].filter(Boolean).join(" à ") || `${nf0.format(e.minutes)} min`}{e.feeling && <> · <span className={e.feeling === "Hard" ? "font-semibold text-[#8a5410]" : "font-semibold"}>{FEELING_LABEL[e.feeling]}</span></>}{e.feelingNote && <span className="block text-spruce/65 [overflow-wrap:anywhere]">« {e.feelingNote} »</span>}</li>)}
                </ul>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}
