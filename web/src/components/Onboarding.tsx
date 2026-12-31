"use client";

import { FoodInterests } from "@/components/app/FoodInterests";
import { SportCard } from "@/components/training/SportCard";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ICONS, Ico, Ring, nf0, useCountUp } from "./app/ui";
import { BodyForm, emptyBody, type BodyPart, type BodyValues } from "./BodyForm";
import { useMe } from "./MeProvider";
import { api, type NutritionTargets } from "@/lib/api";
import { calculatorAnswers, forgetCalculatorAnswers } from "@/lib/carry";
import { healthApi, type HealthQuestion } from "@/lib/health";
import { AvisLegal, YesNo } from "./AvisLegal";

const STEPS: { title: string; lead: string; parts?: BodyPart[]; health?: boolean }[] = [
  { title: "Parle-nous de toi", lead: "On commence par ton prénom et ta date de naissance." },
  { title: "Ton bilan de santé", lead: "Quelques questions, oui ou non. Elles servent à adapter tes conseils et tes exercices de façon sécuritaire.", health: true },
  { title: "Tes mensurations", lead: "Ton poids et ta taille servent à calculer ton métabolisme de base.", parts: ["measures"] },
  { title: "Ton activité et ton objectif", lead: "Ton niveau d'activité au quotidien, sans compter tes entraînements.", parts: ["activity", "goal"] },
  { title: "Ta routine d'entraînement", lead: "Tes activités d'une semaine normale : combien de fois, et combien de temps. Tu peux passer cette étape.", parts: ["exercises"] },
];

/** Age in full years on today's date (YYYY-MM-DD). */
function ageFrom(iso: string) {
  const b = new Date(iso + "T00:00:00");
  if (Number.isNaN(b.getTime())) return 0;
  const n = new Date();
  return n.getFullYear() - b.getFullYear() - (n.getMonth() < b.getMonth() || (n.getMonth() === b.getMonth() && n.getDate() < b.getDate()) ? 1 : 0);
}

/** First name and date of birth survive a reload of this tab. Health answers and body measures never leave the page before they are saved. */
const DRAFT = "iam_onboarding_v1";
/** Kept for the account that typed it: on a shared computer, the next one starts empty. */
const readDraft = (account: string): { firstName?: string; birthDate?: string } => {
  try { const d = JSON.parse(sessionStorage.getItem(DRAFT) ?? "{}"); return d?.account === account ? d : {}; } catch { return {}; }
};
const writeDraft = (d: { account: string; firstName: string; birthDate: string } | null) => {
  try { if (d) sessionStorage.setItem(DRAFT, JSON.stringify(d)); else sessionStorage.removeItem(DRAFT); } catch { /* private browsing */ }
};

/** First profile: 5 short steps, then the dashboard. */
export function Onboarding() {
  const router = useRouter();
  const { me, reload } = useMe();
  const [step, setStep] = useState(0);
  const [firstName, setFirstName] = useState("");
  const [birthDate, setBirthDate] = useState("");
  const [consent, setConsent] = useState(false);
  const [legal, setLegal] = useState(false);
  const [questions, setQuestions] = useState<HealthQuestion[] | null>(null);
  const [answers, setAnswers] = useState<Record<string, boolean>>({});
  const [healthConsent, setHealthConsent] = useState(false);
  // null + not failed: on its way. An empty list is a failure too: no question asked is not a health check filled in.
  const [healthFailed, setHealthFailed] = useState(false);
  const [showMissing, setShowMissing] = useState(false);
  const loadQuestions = useCallback(() => {
    setHealthFailed(false);
    healthApi.questions().then((q) => { if (q.length) setQuestions(q); else setHealthFailed(true); }).catch(() => setHealthFailed(true));
  }, []);
  useEffect(loadQuestions, [loadQuestions]);
  useEffect(() => {
    const d = readDraft(me.id);
    if (typeof d.firstName === "string") setFirstName(d.firstName);
    if (typeof d.birthDate === "string") setBirthDate(d.birthDate);
  }, [me.id]);
  const [special, setSpecial] = useState(false);
  const [body, setBody] = useState<BodyValues>(emptyBody);
  // Came from the site's calculator: the same answers, already filled in (to check, not to retype).
  const [carried, setCarried] = useState<{ metric: boolean; customPace: boolean; goal: BodyValues["goal"] } | null>(null);
  useEffect(() => {
    const a = calculatorAnswers();
    if (!a) return;
    setBody({ sex: a.sex, heightCm: a.heightCm, weightKg: a.weightKg, activityLevel: a.activityLevel, goal: a.goal, exercises: a.exercises });
    setCarried({ metric: !a.imperial, customPace: !!a.customPace, goal: a.goal });
  }, []);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [targets, setTargets] = useState<NutritionTargets | null>(null);
  const last = step === STEPS.length - 1;
  const s = STEPS[step];
  const missing = (questions ?? []).filter((q) => answers[q.code] === undefined);
  // A long step leaves the page scrolled down: each new one starts at its title.
  const title = useRef<HTMLHeadingElement>(null);
  const goTo = (n: number) => { setError(null); setStep(n); };
  const shown = useRef(step);
  useEffect(() => {
    if (shown.current === step) return;
    shown.current = step;
    window.scrollTo({ top: 0, behavior: "instant" });
    title.current?.focus({ preventScroll: true });
  }, [step]);

  async function next(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (step === 0 && ageFrom(birthDate) < 18) {
      setError("Le calcul est offert à partir de 18 ans. Avant cet âge, un professionnel de la santé pourra t'accompagner.");
      return;
    }
    if (step === 0 && special) return;
    if (s.health && !questions) return; // still loading, or failed: the step has its own buttons
    if (s.health && missing.length) {
      setShowMissing(true);
      setError(missing.length === 1 ? "Il manque 1 réponse." : `Il manque ${missing.length} réponses.`);
      const first = document.getElementById(`bilan-${missing[0].code}`);
      first?.scrollIntoView({ block: "center" });
      first?.querySelector("button")?.focus({ preventScroll: true });
      return;
    }
    if (step === 0) writeDraft({ account: me.id, firstName, birthDate });
    if (!last) { goTo(step + 1); return; }
    setBusy(true);
    try {
      const { goalAdjustmentPct: _pace, ...profileBody } = body; void _pace;
      await api.saveProfile({ firstName, lastName: null, birthDate, ...profileBody });
      forgetCalculatorAnswers();
      writeDraft(null);
      await healthApi.acceptDisclaimer();
      if (questions?.length) await healthApi.save(answers);
      // The reveal: the member's numbers, then the dashboard.
      const t = await api.targets().catch(() => null);
      if (t) { setTargets(t); setBusy(false); return; }
      await reload();
      router.push("/app");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Impossible d'enregistrer ton profil.");
      setBusy(false);
    }
  }

  if (targets) return <Reveal firstName={firstName} t={targets} onGo={async () => { await reload(); router.push("/app"); }} />;

  return (
    <form onSubmit={next} className="mx-auto flex min-h-[calc(100dvh-140px)] max-w-xl flex-col gap-6 lg:min-h-0">
      <div className="flex gap-1.5" role="progressbar" aria-valuemin={1} aria-valuemax={STEPS.length} aria-valuenow={step + 1} aria-label={`Étape ${step + 1} sur ${STEPS.length}`}>
        {STEPS.map((_, i) => (
          <span key={i} className="h-2 flex-1 overflow-hidden rounded-full bg-spruce/[0.08]">
            <span className={`block h-full rounded-full bg-leaf transition-[width] duration-500 ease-out ${i <= step ? "w-full" : "w-0"}`} />
          </span>
        ))}
      </div>
      <div key={step} className="app-rise">
        <p className="text-[12px] font-bold uppercase tracking-[0.14em] text-spruce/60">Étape {step + 1} sur {STEPS.length}</p>
        <h1 ref={title} tabIndex={-1} className="mt-1.5 outline-none font-display text-[2.2rem] font-bold leading-[1.05] tracking-[-0.02em] sm:text-[2.6rem]">{s.title}</h1>
        <p className="mt-2 text-[15px] text-spruce/70 sm:text-base">{s.lead}</p>
      </div>

      <div key={`f${step}`} className="glass-card app-rise flex flex-col gap-5 !rounded-[28px] p-5 [animation-delay:.06s] sm:p-6">
        {step === 0 ? (
          <>
            <label className="field"><span>Prénom</span>
              <input className="input" required maxLength={100} autoComplete="given-name" value={firstName} onChange={(e) => setFirstName(e.target.value)} />
            </label>
            <label className="field"><span>Date de naissance</span>
              <input className="input" type="date" required value={birthDate} onChange={(e) => setBirthDate(e.target.value)} />
            </label>
            <label className="flex items-start gap-3 text-sm">
              <input type="checkbox" checked={special} onChange={(e) => setSpecial(e.target.checked)} className="mt-1 accent-[var(--leaf)]" />
              <span>Je suis enceinte ou j&apos;allaite, ou j&apos;ai une condition médicale qui touche mon alimentation.</span>
            </label>
            {special && (
              <div className="rounded-xl bg-[#fcefd6] p-4 text-sm text-[#5c3a0a]" role="status">
                Dans ta situation, les besoins sont différents : une nutritionniste ou ton médecin pourra établir des cibles adaptées.
                Nous ne calculons pas de cibles dans ce cas.
              </div>
            )}
            <label className="flex items-start gap-3 text-sm">
              <input type="checkbox" required checked={consent} onChange={(e) => setConsent(e.target.checked)} className="mt-1 accent-[var(--leaf)]" />
              <span>
                J&apos;accepte que mes renseignements de santé (poids, taille, activité, alimentation) servent à calculer mes recommandations,
                comme décrit dans la <a href="/confidentialite" target="_blank" className="underline">politique de confidentialité</a>.
              </span>
            </label>
            <div className="rounded-2xl bg-paper p-4 ring-1 ring-spruce/[0.07]">
              <p className="mb-2 text-[12px] font-bold uppercase tracking-[0.12em] text-spruce/60">Avis légal</p>
              <AvisLegal compact />
              <label className="mt-3 flex items-start gap-3 text-sm font-semibold">
                <input type="checkbox" required checked={legal} onChange={(e) => setLegal(e.target.checked)} className="mt-1 accent-[var(--leaf)]" />
                <span>J&apos;ai lu et j&apos;accepte l&apos;avis légal.</span>
              </label>
            </div>
          </>
        ) : s.health ? (
          <>
            {questions ? (
              <div className="flex flex-col gap-2">
                {questions.map((q) => <YesNo key={q.code} id={`bilan-${q.code}`} label={q.text} value={answers[q.code]} missing={showMissing && answers[q.code] === undefined}
                  onChange={(v) => { setAnswers((a) => ({ ...a, [q.code]: v })); setError(null); }} />)}
              </div>
            ) : healthFailed ? (
              <div role="alert" className="flex flex-col gap-3">
                <p className="text-[15px] leading-snug"><strong>Les questions ne se chargent pas.</strong> Vérifie ta connexion, puis réessaie. Ce que tu as déjà rempli est gardé.</p>
                <button type="button" onClick={loadQuestions} className="btn-primary min-h-12 justify-center">Réessayer</button>
                <button type="button" onClick={() => goTo(step + 1)} className="min-h-12 rounded-full px-5 font-semibold text-spruce/70 underline underline-offset-4 hover:text-spruce">Remplir mon bilan plus tard</button>
                <p className="text-[13px] text-spruce/65">Ton bilan restera à remplir dans Moi › Mon bilan de santé, avant ton premier entraînement.</p>
              </div>
            ) : <p role="status" className="text-sm text-spruce/60">Chargement des questions…</p>}
            {Object.values(answers).some(Boolean) && (
              <div className="rounded-xl bg-[#fcefd6] p-4 text-sm text-[#5c3a0a]" role="status">
                <strong>Merci, on va y aller en douceur.</strong> Parle à ton médecin avant de commencer un nouveau programme. Tes suggestions resteront
                prudentes, et un professionnel de la plateforme pourra t&apos;accompagner.
              </div>
            )}
            {questions && <label className="flex items-start gap-3 text-sm">
              <input type="checkbox" required checked={healthConsent} onChange={(e) => setHealthConsent(e.target.checked)} className="mt-1 accent-[var(--leaf)]" />
              <span>J&apos;accepte que ces réponses soient conservées pour adapter mes recommandations. Je peux les modifier ou les effacer en tout temps (Moi › Mon bilan de santé).</span>
            </label>}
          </>
        ) : (
          <>
            {carried && <p role="note" className="flex items-start gap-2 rounded-xl bg-sprout-2 px-3.5 py-2.5 text-sm text-spruce"><Ico d={ICONS.check} size={17} className="mt-0.5 shrink-0 text-leaf-dark" />Repris de ton calcul sur le site. Change ce qu&apos;il faut, puis continue.</p>}
            {s.parts?.includes("measures") && <SportCard view="signup" />}
            {s.parts?.includes("goal") && <FoodInterests />}
            <BodyForm value={body} onChange={setBody} parts={s.parts} metric={carried?.metric ?? false} />
            {s.parts?.includes("goal") && carried?.customPace && body.goal === carried.goal && (
              <p role="note" className="rounded-2xl bg-paper p-4 text-sm leading-relaxed text-spruce">
                <strong>Ton profil utilise le rythme recommandé.</strong> Tu avais essayé un autre rythme dans le calculateur. Ta cible de calories peut donc changer.
              </p>
            )}
          </>
        )}
      </div>

      {error && <div className="error" role="alert">{error}</div>}
      <div className="mt-auto flex flex-col-reverse items-stretch gap-2 pb-2 sm:flex-row sm:items-center sm:justify-between">
        {step > 0
          ? <button type="button" className="min-h-12 rounded-full px-5 font-semibold text-spruce/70 hover:text-spruce" onClick={() => goTo(step - 1)}>Retour</button>
          : <span className="hidden sm:block" />}
        <button className="btn-primary min-h-[54px] justify-center !px-8 text-[17px]" disabled={busy || (step === 0 && special) || (!!s.health && !questions)}>{busy ? "Calcul de tes besoins…" : last ? "Voir mes besoins" : "Continuer"}</button>
      </div>
    </form>
  );
}

/**
 * End of onboarding: the member's daily target counts up, the three macros fill their rings, then the first
 * three things to do. The moment people decide to stay.
 */
function Reveal({ firstName, t, onGo }: { firstName: string; t: NutritionTargets; onGo: () => void }) {
  const kcal = useCountUp(t.targetKcal, 1400);
  const gap = Math.round(t.maintenanceKcal - t.targetKcal);
  const [going, setGoing] = useState(false);
  const pace = gap > 20 ? `Soit ${nf0.format(gap)} kcal de moins que ton maintien (${nf0.format(t.maintenanceKcal)}) : une perte graduelle.`
    : gap < -20 ? `Soit ${nf0.format(-gap)} kcal de plus que ton maintien (${nf0.format(t.maintenanceKcal)}) : de quoi bâtir du muscle.`
    : "Pour garder ton poids, avec de l'énergie pour ta journée.";
  const macros = [
    { label: "Protéines", g: t.proteinRefG, color: "#9ad48f" },
    { label: "Glucides", g: t.carbG.mid, color: "#f2b75a" },
    { label: "Lipides", g: t.fatG.mid, color: "#cfa8da" },
  ];
  const steps = [
    { icon: ICONS.barcode, text: "Note ton prochain repas : cherche-le ou scanne le code-barres." },
    { icon: ICONS.check, text: "Coche tes habitudes : eau, sommeil, légumes." },
    { icon: ICONS.flame, text: "Dimanche soir, ta semaine t'attend en story." },
  ];
  return createPortal(
    <div role="dialog" aria-modal="true" aria-labelledby="reveal-title" className="fixed inset-0 z-50 overflow-y-auto bg-spruce text-white">
      <div aria-hidden className="pointer-events-none absolute -right-24 -top-24 h-80 w-80 rounded-full bg-[#2f7232] opacity-60 blur-3xl" />
      <div className="relative mx-auto flex min-h-full max-w-md flex-col px-6 pb-[calc(24px+env(safe-area-inset-bottom))] pt-[calc(40px+env(safe-area-inset-top))]">
        <p className="app-rise text-[13px] font-bold uppercase tracking-[0.14em] text-[#b6e59e]">Tes besoins sont prêts</p>
        <h1 id="reveal-title" className="app-rise mt-2 font-display text-[2.4rem] font-bold leading-[1.02] tracking-[-0.02em] [animation-delay:.08s]">{firstName}, voici ton plan.</h1>

        <div className="app-rise mt-8 [animation-delay:.2s]">
          <p className="font-display text-[4.2rem] font-bold leading-none tracking-[-0.04em] tabular-nums">{nf0.format(Math.round(kcal))}</p>
          <p className="mt-1 text-lg font-semibold text-[#c9e3b8]">kcal par jour</p>
          <p className="mt-3 text-[15px] leading-snug text-white/80">{pace}</p>
        </div>

        <div className="app-rise mt-8 grid grid-cols-3 gap-3 [animation-delay:.45s]">
          {macros.map((m) => (
            <div key={m.label} className="flex flex-col items-center gap-2 text-center">
              <Ring value={m.g} target={m.g} size={88} stroke={8} color={m.color}>
                <span className="font-display text-xl font-bold tabular-nums">{nf0.format(m.g)}<span className="text-xs font-semibold text-[#c9e3b8]"> g</span></span>
              </Ring>
              <span className="text-[13px] text-[#c9e3b8]">{m.label}</span>
            </div>
          ))}
        </div>

        <div className="app-rise mt-6 grid grid-cols-3 gap-2 text-center [animation-delay:.6s]">
          <div className="rounded-2xl bg-white/[0.07] px-2 py-3"><b className="block text-lg tabular-nums">{Math.round(t.waterCups)}</b><span className="text-[12px] text-[#c9e3b8]">verres d&apos;eau</span></div>
          <div className="rounded-2xl bg-white/[0.07] px-2 py-3"><b className="block text-lg tabular-nums">{nf0.format(t.fibreG)} g</b><span className="text-[12px] text-[#c9e3b8]">de fibres</span></div>
          <div className="rounded-2xl bg-white/[0.07] px-2 py-3"><b className="block text-lg tabular-nums">{t.sleepHours.min}–{t.sleepHours.max} h</b><span className="text-[12px] text-[#c9e3b8]">de sommeil</span></div>
        </div>

        {t.lowKcalAlert && <p className="app-rise mt-5 rounded-2xl bg-[#fcefd6] px-4 py-3 text-sm text-[#5c3a0a]">Ta cible est basse. Avant de suivre un apport aussi bas, parles-en à un professionnel de la santé.</p>}

        <div className="app-rise mt-8 [animation-delay:.75s]">
          <p className="text-[13px] font-bold uppercase tracking-[0.14em] text-[#b6e59e]">Tes trois premiers pas</p>
          <ol className="mt-3 space-y-2.5">
            {steps.map((x, i) => (
              <li key={i} className="flex items-center gap-3">
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-white/10"><Ico d={x.icon} size={19} /></span>
                <span className="text-[15px] leading-snug">{x.text}</span>
              </li>
            ))}
          </ol>
        </div>

        <div className="mt-auto pt-10" />
        <button type="button" autoFocus disabled={going} onClick={() => { setGoing(true); onGo(); }}
          className="app-rise app-press inline-flex min-h-[56px] w-full items-center justify-center gap-2 rounded-full bg-[#b6e59e] text-[17px] font-extrabold text-spruce [animation-delay:.9s]">
          {going ? "Un instant…" : <>C&apos;est parti<Ico d={ICONS.chevR} size={20} /></>}
        </button>
        <p className="mt-3 text-center text-[12px] text-white/50">Tes cibles se mettent à jour quand ton poids ou ton activité changent.</p>
      </div>
    </div>,
    document.body,
  );
}
