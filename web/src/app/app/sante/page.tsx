"use client";

import { useEffect, useState } from "react";
import { AvisLegal, YesNo } from "@/components/AvisLegal";
import { ErrorNote, PageHead, Spinner, Toast } from "@/components/app/ui";
import { Welcome } from "@/components/app/Welcome";
import { useMe } from "@/components/MeProvider";
import { ApiError } from "@/lib/api";
import { AREA_LABEL, healthApi, type HealthArea, type HealthCheck } from "@/lib/health";

/** "Mon bilan de santé": the yes/no answers, updatable, with the dated consent; and Dom's legal notice. */
export default function HealthPage() {
  const { me } = useMe();
  const [hc, setHc] = useState<HealthCheck | null>(null);
  const [answers, setAnswers] = useState<Record<string, boolean>>({});
  const [consent, setConsent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  useEffect(() => {
    if (!me.hasProfile) return;
    healthApi.get().then((h) => { setHc(h); setAnswers(h.answers ?? {}); }).catch(() => setError("Impossible de charger ton bilan."));
  }, [me.hasProfile]);
  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(null), 2500); return () => clearTimeout(t); }, [toast]);
  if (!me.hasProfile) return <Welcome />;

  async function save() {
    setError(null);
    try { const h = await healthApi.save(answers); setHc(h); setConsent(false); setToast("Bilan enregistré"); }
    catch (e) { setError(e instanceof ApiError ? e.message : "Impossible d'enregistrer."); }
  }
  async function withdraw() {
    if (!confirm("Effacer tes réponses? Tes suggestions resteront prudentes tant que le bilan n'est pas rempli.")) return;
    await healthApi.withdraw().catch(() => {});
    setAnswers({}); setHc((h) => h && { ...h, answers: null, checkedAt: null, exerciseCaution: false, nutritionCaution: false });
    setToast("Réponses effacées");
  }

  const complete = !!hc && hc.questions.every((q) => answers[q.code] !== undefined);
  const anyYes = Object.values(answers).some(Boolean);
  return (
    <>
      <PageHead title="Mon bilan de santé" sub="Oui ou non. Tes réponses adaptent tes conseils et tes exercices, et restent confidentielles." />
      {error && <div className="mb-4"><ErrorNote>{error}</ErrorNote></div>}
      {!hc ? <Spinner /> : (
        <div className="flex max-w-2xl flex-col gap-5">
          {hc.checkedAt
            ? <p className="text-sm text-spruce/65">Dernière mise à jour : {new Date(hc.checkedAt).toLocaleDateString("fr-CA", { day: "numeric", month: "long", year: "numeric" })}.</p>
            : <p className="rounded-2xl bg-[#e3f0fa] px-4 py-3 text-sm text-[#143a5c]">Tu n&apos;as pas encore rempli ton bilan. Ça prend une minute.</p>}
          {(["Exercise", "Nutrition"] as HealthArea[]).map((area) => (
            <section key={area}>
              <h2 className="mb-2 font-display text-lg font-bold">{AREA_LABEL[area]}</h2>
              <div className="flex flex-col gap-2">
                {hc.questions.filter((q) => q.area === area).map((q) => <YesNo key={q.code} label={q.text} value={answers[q.code]} onChange={(v) => setAnswers((a) => ({ ...a, [q.code]: v }))} />)}
              </div>
            </section>
          ))}
          {anyYes && (
            <p role="status" className="rounded-xl bg-[#fcefd6] p-4 text-sm text-[#5c3a0a]">
              <strong>Parle à ton médecin avant de commencer un nouveau programme.</strong> Nous ne faisons pas de plan adapté à une maladie :
              tes suggestions restent prudentes, et un professionnel de la plateforme peut t&apos;accompagner.
            </p>
          )}
          <label className="flex items-start gap-3 text-sm">
            <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} className="mt-0.5 h-5 w-5 shrink-0 accent-[var(--leaf)]" />
            <span>J&apos;accepte que ces réponses soient conservées pour adapter mes recommandations.</span>
          </label>
          <div className="flex flex-wrap gap-2">
            <button type="button" disabled={!complete || !consent} onClick={save} className="btn-primary min-h-12">Enregistrer mon bilan</button>
            {hc.checkedAt && <button type="button" onClick={withdraw} className="btn-ghost min-h-12 !text-[#a3321f]">Effacer mes réponses</button>}
          </div>
          <section className="mt-4 rounded-[24px] bg-white p-5 text-[14.5px] text-spruce/80 ring-1 ring-spruce/[0.06]">
            <h2 className="mb-3 font-display text-lg font-bold text-spruce">Avis légal</h2>
            <AvisLegal />
            {hc.disclaimerAcceptedAt
              ? <p className="mt-3 text-[13px] text-spruce/55">Accepté le {new Date(hc.disclaimerAcceptedAt).toLocaleDateString("fr-CA", { day: "numeric", month: "long", year: "numeric" })}.</p>
              : <button type="button" className="btn-primary mt-4 min-h-11" onClick={async () => {
                  try { const r = await healthApi.acceptDisclaimer(); setHc((h) => h && { ...h, disclaimerAcceptedAt: r.disclaimerAcceptedAt }); setToast("Avis légal accepté"); }
                  catch { setError("Impossible d'enregistrer."); }
                }}>J&apos;ai lu et j&apos;accepte l&apos;avis légal</button>}
          </section>
        </div>
      )}
      {toast && <Toast>{toast}</Toast>}
    </>
  );
}
