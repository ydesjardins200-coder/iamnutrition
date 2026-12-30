"use client";

import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { PlanEditor } from "@/components/app/PlanEditor";
import { Card, ErrorNote, ICONS, Ico, Sheet, Spinner, fmtWeight, nf0, nf1, useActiveInView } from "@/components/app/ui";
import { WeightChart } from "@/components/app/WeightChart";
import { ClientForm } from "@/components/pro/ClientForm";
import { ClientJournal, LinkCard, SupplementsCard } from "@/components/pro/LinkCards";
import { Keep, TrainingSessions, TrainingWeek } from "@/components/pro/ProTraining";
import { QuestionnaireForm } from "@/components/pro/QuestionnaireForm";
import { proApi, type Client, type MealPlan, type PlanKind, type PlanSummary, type ProNote, type Questionnaire, type QuestionnaireTemplate, type WeightPoint } from "@/lib/api";
import { dayOf, fromISO, shortDate, todayISO } from "@/lib/day";
import { proPlansApi } from "@/lib/training";
import { cmToFeetInches, kgToLb, lbToKg } from "@/lib/format";
import { ACTIVITY_LABEL, GOAL_LABEL } from "@/lib/labels";

/** Every view of the file, and the tab it is under. Nutrition and Exercice have two views each: what the pro prepares, what the client does. */
type Tab = "apercu" | "evaluation" | "plans" | "journal" | "exercice" | "seances" | "suivi" | "notes";
const TABS: { label: string; views: [Tab, string][] }[] = [
  { label: "Aperçu", views: [["apercu", "Aperçu"]] },
  { label: "Évaluation", views: [["evaluation", "Évaluation"]] },
  { label: "Nutrition", views: [["plans", "Plans de repas"], ["journal", "Son journal"]] },
  { label: "Exercice", views: [["exercice", "Sa semaine"], ["seances", "Ses séances"]] },
  { label: "Suivi", views: [["suivi", "Suivi"]] },
  { label: "Notes", views: [["notes", "Notes"]] },
];

function ClientFile() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const params = useSearchParams();
  const asked = params.get("onglet");
  const group = TABS.find((t) => t.views.some(([k]) => k === asked)) ?? TABS[0];
  const tab: Tab = group.views.find(([k]) => k === asked)?.[0] ?? "apercu";
  const [client, setClient] = useState<Client | null>(null);
  // The tabs are only there once the file is loaded.
  const bar = useActiveInView(client ? group.label : "");
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);

  const load = useCallback(() => proApi.client(id).then(setClient).catch(() => setError("Dossier introuvable.")), [id]);
  useEffect(() => { load(); }, [load]);

  if (error) return <ErrorNote>{error}</ErrorNote>;
  if (!client) return <Spinner />;
  const go = (k: Tab) => router.replace(`/pro/clients/${id}${k === "apercu" ? "" : `?onglet=${k}`}`, { scroll: false });

  return (
    <>
      <Link href="/pro" className="mb-3 inline-flex min-h-10 items-center gap-1 text-sm font-semibold text-leaf print:hidden"><Ico d={ICONS.chevL} size={16} />Clients</Link>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-4">
          <span aria-hidden className="grid h-14 w-14 place-items-center rounded-full bg-sprout font-display text-lg font-bold text-[#235c26]">{client.firstName[0]}{client.lastName?.[0] ?? ""}</span>
          <div>
            <h1 className="font-display text-[1.9rem] font-extrabold leading-tight sm:text-[2.2rem]">{client.firstName} {client.lastName}</h1>
            <p className="text-spruce/65">{client.age} ans · {GOAL_LABEL[client.goal]}{client.contactEmail ? ` · ${client.contactEmail}` : ""}</p>
          </div>
        </div>
        <button type="button" onClick={() => setEditing(true)} className="btn-ghost min-h-11 border-spruce/15 bg-white !px-5">Modifier le dossier</button>
      </div>

      <nav ref={bar} aria-label="Dossier" className="relative -mx-4 mb-4 overflow-x-auto px-4 [scrollbar-width:none] sm:mx-0 sm:px-0">
        <div className="flex min-w-max gap-1 rounded-2xl bg-white/80 p-1 shadow-[0_10px_24px_-20px_rgba(18,55,42,.6)]">
          {TABS.map((t) => (
            <button key={t.label} type="button" aria-current={t === group ? "page" : undefined} onClick={() => go(t.views[0][0])}
              className={`min-h-11 rounded-xl px-4 text-sm font-semibold ${t === group ? (t.label === "Exercice" ? "bg-[#1d4f7a] text-white" : "bg-spruce text-white") : "text-spruce/65 hover:text-spruce"}`}>{t.label}</button>
          ))}
        </div>
      </nav>
      {group.views.length > 1 && (
        <div role="group" aria-label={group.label} className="mb-5 flex gap-1.5">
          {group.views.map(([k, l]) => (
            <button key={k} type="button" aria-pressed={tab === k} onClick={() => go(k)}
              className={`min-h-11 rounded-full px-4 text-sm font-semibold ${tab === k ? (group.label === "Exercice" ? "bg-[#e3f0fa] text-[#1d4f7a]" : "bg-sprout text-[#235c26]") : "text-spruce/65 hover:text-spruce"}`}>{l}</button>
          ))}
        </div>
      )}

      {tab === "apercu" && <Overview client={client} onGo={go} />}
      {tab === "evaluation" && <Evaluation id={id} />}
      {tab === "plans" && <Plans id={id} />}
      {tab === "suivi" && <FollowUp client={client} onWeight={load} />}
      {tab === "journal" && <ClientJournal clientId={id} onInvite={() => go("apercu")} />}
      {tab === "exercice" && <TrainingWeek client={client} />}
      {tab === "seances" && <TrainingSessions client={client} onGoPlan={() => go("exercice")} />}
      {tab === "notes" && <Notes id={id} />}

      <Sheet open={editing} onClose={() => setEditing(false)} title="Modifier le dossier">
        <ClientForm initial={client} submitLabel="Enregistrer" onSubmit={async (c) => { setClient(await proApi.updateClient(id, c)); setEditing(false); }} />
        <DeleteClient id={id} name={client.firstName} />
      </Sheet>
    </>
  );
}

function Overview({ client, onGo }: { client: Client; onGo: (t: Tab) => void }) {
  const t = client.targets;
  const fi = cmToFeetInches(client.heightCm);
  const [weights, setWeights] = useState<WeightPoint[] | null>(null);
  useEffect(() => { proApi.weights(client.id).then(setWeights).catch(() => setWeights([])); }, [client.id, client.weightKg]);
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <section className="rounded-[24px] bg-[radial-gradient(circle_at_85%_10%,#2f6e48,#12372a_60%)] p-5 text-white sm:p-6">
        <h2 className="font-display text-lg font-bold">Besoins quotidiens</h2>
        {t ? (
          <>
            <p className="mt-2"><span className="font-display text-4xl font-bold tabular-nums">{nf0.format(t.targetKcal)}</span> <span className="text-white/70">kcal par jour</span></p>
            <div className="mt-4 grid grid-cols-3 gap-2 text-center">
              {[["Protéines", t.proteinRefG], ["Glucides", t.carbG.mid], ["Lipides", t.fatG.mid]].map(([l, v]) => (
                <div key={l as string} className="rounded-2xl bg-white/10 px-2 py-3"><div className="font-display text-xl font-bold tabular-nums">{nf0.format(v as number)} g</div><div className="text-xs text-white/70">{l}</div></div>
              ))}
            </div>
            <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-1.5 text-sm text-white/80">
              <dt>Métabolisme de base</dt><dd className="text-right tabular-nums">{nf0.format(t.bmrKcal)} kcal</dd>
              <dt>Maintien</dt><dd className="text-right tabular-nums">{nf0.format(t.maintenanceKcal)} kcal</dd>
              <dt>Eau</dt><dd className="text-right tabular-nums">{nf1.format(t.waterL)} L ({nf0.format(t.waterCups)} verres)</dd>
              <dt>Fibres</dt><dd className="text-right tabular-nums">{nf0.format(t.fibreG)} g</dd>
            </dl>
            {t.lowKcalAlert && <p className="mt-3 rounded-xl bg-[#fcefd6] px-3 py-2 text-sm text-[#5c3a0a]">Cible basse : à valider avec le client.</p>}
          </>
        ) : <p className="mt-2 text-white/80">Cibles non calculables avec ce profil.</p>}
      </section>
      <Card>
        <h2 className="font-display text-lg font-bold">Profil</h2>
        <dl className="mt-3 grid grid-cols-2 gap-y-2 text-sm">
          <dt className="text-spruce/60">Né(e) le</dt><dd className="text-right">{fromISO(client.birthDate).toLocaleDateString("fr-CA", { day: "numeric", month: "long", year: "numeric" })}</dd>
          <dt className="text-spruce/60">Taille</dt><dd className="text-right">{fi.feet} pi {fi.inches} po ({nf0.format(client.heightCm)} cm)</dd>
          <dt className="text-spruce/60">Poids</dt><dd className="text-right">{nf1.format(kgToLb(client.weightKg))} lb ({nf1.format(client.weightKg)} kg)</dd>
          <dt className="text-spruce/60">Activité</dt><dd className="text-right">{ACTIVITY_LABEL[client.activityLevel]}</dd>
          <dt className="text-spruce/60">Objectif</dt><dd className="text-right">{GOAL_LABEL[client.goal]}</dd>
          <dt className="text-spruce/60">Entraînements</dt><dd className="text-right">{client.exercises.length ? `${client.exercises.reduce((a, e) => a + e.minutesPerDay, 0)} min/jour` : "Aucun"}</dd>
        </dl>
        <div className="mt-4 grid grid-cols-2 gap-2">
          <button type="button" onClick={() => onGo("exercice")} className="btn-primary min-h-11 justify-center !bg-[#1d4f7a] hover:!bg-spruce">Entraînement</button>
          <button type="button" onClick={() => onGo("plans")} className="btn-primary min-h-11 justify-center">Plan de repas</button>
        </div>
      </Card>
      <LinkCard clientId={client.id} hasEmail={!!client.contactEmail} onGoJournal={() => onGo("journal")} />
      <SupplementsCard clientId={client.id} />
      <Card className="lg:col-span-2">
        <div className="flex items-center justify-between"><h2 className="font-display text-lg font-bold">Progression du poids</h2><button type="button" onClick={() => onGo("suivi")} className="min-h-11 text-sm font-semibold text-leaf">Ajouter une pesée</button></div>
        {weights ? <WeightChart entries={weights} unit="Imperial" /> : <Spinner />}
      </Card>
    </div>
  );
}

function useTemplates() {
  const [t, setT] = useState<QuestionnaireTemplate[] | null>(null);
  useEffect(() => { proApi.templates().then(setT).catch(() => setT([])); }, []);
  return t;
}

function Evaluation({ id }: { id: string }) {
  const templates = useTemplates();
  const [list, setList] = useState<Questionnaire[] | null>(null);
  useEffect(() => { proApi.questionnaires(id).then(setList).catch(() => setList([])); }, [id]);
  if (!templates || !list) return <Spinner />;
  const template = templates.find((x) => x.kind === "Evaluation")!;
  const current = list.find((x) => x.kind === "Evaluation");
  return (
    <Card>
      <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="font-display text-xl font-bold">{template.title}</h2>
        {current && <span className="text-sm text-spruce/55">Mis à jour le {shortDate(dayOf(current.updatedAt))}</span>}
      </div>
      <QuestionnaireForm template={template} initial={current?.answers} submitLabel="Enregistrer l'évaluation"
        onSave={async (answers) => {
          const saved = current ? await proApi.updateQuestionnaire(id, current.id, "Evaluation", answers) : await proApi.addQuestionnaire(id, "Evaluation", answers);
          setList((l) => [saved, ...(l ?? []).filter((x) => x.id !== saved.id)]);
        }} />
    </Card>
  );
}

function Plans({ id }: { id: string }) {
  const P = useMemo(() => proApi.plans(id), [id]);
  const [plans, setPlans] = useState<PlanSummary[] | null>(null);
  const [plan, setPlan] = useState<MealPlan | null>(null);
  const open = useCallback((pid: string) => P.get(pid).then(setPlan), [P]);
  useEffect(() => { P.list().then((l) => { setPlans(l); if (l[0]) open(l[0].id); }).catch(() => setPlans([])); }, [P, open]);
  async function create(kind: PlanKind) { const p = await P.create(kind, kind === "Weekly" ? "Plan de la semaine" : "Plan par équivalences"); setPlans(await P.list()); setPlan(p); }
  if (!plans) return <Spinner />;
  if (plans.length === 0) return (
    <Card className="text-center">
      <p className="font-display text-xl font-bold">Aucun plan pour ce client</p>
      <p className="mx-auto mt-2 max-w-md text-spruce/70">Comme dans ta méthode : un plan de la semaine, ou un plan d&apos;une journée par équivalences.</p>
      <div className="mt-5 flex flex-wrap justify-center gap-2">
        <button type="button" onClick={() => create("Weekly")} className="btn-primary min-h-11 !px-5">Plan de la semaine</button>
        <button type="button" onClick={() => create("SingleDay")} className="btn-ghost min-h-11 border-spruce/15 bg-white !px-5">Plan d&apos;une journée</button>
      </div>
    </Card>
  );
  return (
    <>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        {plans.length > 1 && (
          <select aria-label="Choisir un plan" value={plan?.id ?? ""} onChange={(e) => open(e.target.value)} className="h-11 rounded-xl border border-spruce/15 bg-white px-3 font-semibold">
            {plans.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        )}
        <button type="button" onClick={() => create("Weekly")} className="btn-ghost min-h-11 border-spruce/15 bg-white !px-4"><Ico d={ICONS.plus} size={18} />Semaine</button>
        <button type="button" onClick={() => create("SingleDay")} className="btn-ghost min-h-11 border-spruce/15 bg-white !px-4"><Ico d={ICONS.plus} size={18} />Journée</button>
      </div>
      {!plan ? <Spinner /> : <PlanEditor key={plan.id} p={P} plan={plan} setPlan={setPlan} journal={false} printHref={`/pro/clients/${id}/plans/${plan.id}/imprimer`}
        onDeleted={async () => { const l = await P.list(); setPlans(l); setPlan(null); if (l[0]) open(l[0].id); }} />}
      {plan && plan.days.some((d) => d.totals.kcal > 0) && <Keep key={`k${plan.id}`} keep={() => proPlansApi.keep({ clientId: id, mealPlanId: plan.id })} />}
    </>
  );
}

function FollowUp({ client, onWeight }: { client: Client; onWeight: () => void }) {
  const templates = useTemplates();
  const [weights, setWeights] = useState<WeightPoint[] | null>(null);
  const [reviews, setReviews] = useState<Questionnaire[] | null>(null);
  const [lb, setLb] = useState("");
  const [date, setDate] = useState(todayISO());
  const [reviewing, setReviewing] = useState<Questionnaire | "new" | null>(null);
  const loadW = useCallback(() => proApi.weights(client.id).then(setWeights).catch(() => setWeights([])), [client.id]);
  useEffect(() => { loadW(); proApi.questionnaires(client.id).then((l) => setReviews(l.filter((x) => x.kind === "Review"))).catch(() => setReviews([])); }, [client.id, loadW]);
  const review = templates?.find((x) => x.kind === "Review");

  async function addWeight(e: React.FormEvent) {
    e.preventDefault();
    const kg = lbToKg(Number(lb.replace(",", ".")));
    if (!(kg >= 25 && kg <= 350)) return;
    await proApi.putWeight(client.id, date, kg); setLb(""); loadW(); onWeight();
  }

  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_1fr] lg:items-start">
      <Card>
        <h2 className="font-display text-lg font-bold">Pesées</h2>
        <form onSubmit={addWeight} className="mt-3 flex flex-wrap items-end gap-2">
          <label className="text-sm font-bold">Poids (lb)<input inputMode="decimal" value={lb} onChange={(e) => setLb(e.target.value)} className="mt-1 block h-11 w-28 rounded-xl border border-spruce/15 bg-white px-3 text-center font-bold outline-none focus:border-leaf" /></label>
          <label className="text-sm font-bold">Date<input type="date" value={date} max={todayISO()} onChange={(e) => setDate(e.target.value)} className="mt-1 block h-11 rounded-xl border border-spruce/15 bg-white px-3 outline-none focus:border-leaf" /></label>
          <button className="btn-primary min-h-11 !px-5">Ajouter</button>
        </form>
        {weights && <WeightChart entries={weights} unit="Imperial" />}
        {weights && weights.length > 0 && (
          <ul className="mt-3 max-h-64 divide-y divide-spruce/[0.07] overflow-y-auto">
            {[...weights].reverse().map((w) => (
              <li key={w.date} className="flex items-center gap-3 py-2 text-sm">
                <span className="flex-1 text-spruce/70">{shortDate(w.date)}</span><b className="tabular-nums">{fmtWeight(w.weightKg, "Imperial")}</b>
                <button type="button" aria-label={`Supprimer la pesée du ${shortDate(w.date)}`} onClick={async () => { await proApi.deleteWeight(client.id, w.date).catch(() => {}); loadW(); }} className="grid h-10 w-10 place-items-center rounded-full text-spruce/45 hover:bg-[#fbeceb] hover:text-[#a3321f]"><Ico d={ICONS.trash} size={16} /></button>
              </li>
            ))}
          </ul>
        )}
      </Card>
      <Card>
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-display text-lg font-bold">Révisions</h2>
          <button type="button" onClick={() => setReviewing("new")} className="btn-primary min-h-11 !px-4"><Ico d={ICONS.plus} size={18} />Nouvelle révision</button>
        </div>
        {!reviews ? <Spinner /> : reviews.length === 0 ? <p className="mt-3 text-sm text-spruce/65">Aucune révision. Le questionnaire de révision de ta méthode s&apos;utilise à chaque rencontre de suivi.</p> : (
          <ul className="mt-3 space-y-2">
            {reviews.map((r) => (
              <li key={r.id}>
                <button type="button" onClick={() => setReviewing(r)} className="flex min-h-14 w-full items-center gap-3 rounded-2xl border border-spruce/10 bg-white px-4 text-left hover:border-leaf/40">
                  <div className="flex-1"><div className="font-semibold">Révision du {shortDate(dayOf(r.createdAt))}</div><div className="truncate text-sm text-spruce/60">{r.answers.difficulties ?? r.answers.best_day ?? "Voir les réponses"}</div></div>
                  {r.answers.adherence && <span className="rounded-full bg-sprout px-2.5 py-1 text-sm font-bold text-[#235c26]">{r.answers.adherence} %</span>}
                </button>
              </li>
            ))}
          </ul>
        )}
      </Card>
      <Sheet open={reviewing !== null} onClose={() => setReviewing(null)} title={reviewing && reviewing !== "new" ? `Révision du ${shortDate(dayOf(reviewing.createdAt))}` : "Nouvelle révision"}>
        {review && reviewing && (
          <QuestionnaireForm key={reviewing === "new" ? "new" : reviewing.id} template={review} initial={reviewing === "new" ? undefined : reviewing.answers} submitLabel="Enregistrer la révision"
            onSave={async (answers) => {
              const saved = reviewing === "new" ? await proApi.addQuestionnaire(client.id, "Review", answers) : await proApi.updateQuestionnaire(client.id, reviewing.id, "Review", answers);
              setReviews((l) => [saved, ...(l ?? []).filter((x) => x.id !== saved.id)]);
              setReviewing(null);
            }} />
        )}
      </Sheet>
    </div>
  );
}

function Notes({ id }: { id: string }) {
  const [notes, setNotes] = useState<ProNote[] | null>(null);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => { proApi.notes(id).then(setNotes).catch(() => setNotes([])); }, [id]);
  async function add(e: React.FormEvent) {
    e.preventDefault();
    if (!text.trim()) return;
    setBusy(true);
    try { const n = await proApi.addNote(id, text.trim()); setNotes((l) => [n, ...(l ?? [])]); setText(""); } finally { setBusy(false); }
  }
  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_1.2fr] lg:items-start">
      <Card>
        <form onSubmit={add}>
          <label className="block text-sm font-bold">Nouvelle note
            <textarea rows={5} maxLength={4000} value={text} onChange={(e) => setText(e.target.value)} placeholder="Objectifs discutés, ajustements, prochaine rencontre…" className="mt-1.5 w-full rounded-2xl border border-spruce/15 bg-white p-4 text-base outline-none focus:border-leaf focus:ring-4 focus:ring-leaf/15" />
          </label>
          <button className="btn-primary mt-3 min-h-11 !px-5" disabled={busy || !text.trim()}>Ajouter la note</button>
        </form>
      </Card>
      <div className="space-y-3">
        {!notes ? <Spinner /> : notes.length === 0 ? <Card><p className="text-sm text-spruce/65">Aucune note pour l&apos;instant.</p></Card> : notes.map((n) => (
          <Card key={n.id} className="!p-4">
            <div className="flex items-start justify-between gap-3">
              <p className="whitespace-pre-wrap text-spruce/85">{n.text}</p>
              <button type="button" aria-label="Supprimer la note" onClick={async () => { await proApi.deleteNote(id, n.id).catch(() => {}); setNotes((l) => (l ?? []).filter((x) => x.id !== n.id)); }} className="grid h-10 w-10 shrink-0 place-items-center rounded-full text-spruce/45 hover:bg-[#fbeceb] hover:text-[#a3321f]"><Ico d={ICONS.trash} size={16} /></button>
            </div>
            <p className="mt-2 text-xs text-spruce/50">{new Date(n.createdAt).toLocaleString("fr-CA", { dateStyle: "long", timeStyle: "short" })}</p>
          </Card>
        ))}
      </div>
    </div>
  );
}

function DeleteClient({ id, name }: { id: string; name: string }) {
  const router = useRouter();
  const [armed, setArmed] = useState(false);
  return (
    <div className="mt-6 border-t border-spruce/10 pt-4">
      <button type="button" onClick={async () => { if (!armed) { setArmed(true); return; } await proApi.deleteClient(id); router.replace("/pro"); }}
        className={`min-h-11 w-full rounded-full text-sm font-semibold ${armed ? "bg-[#a3321f] text-white" : "text-[#a3321f] ring-1 ring-[#e7b4ac]"}`}>
        {armed ? `Confirmer : supprimer le dossier de ${name} et toutes ses données` : "Supprimer ce dossier"}
      </button>
    </div>
  );
}

export default function ClientPage() {
  return <Suspense fallback={<Spinner />}><ClientFile /></Suspense>;
}
