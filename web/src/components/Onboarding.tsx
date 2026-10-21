"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { BodyForm, emptyBody, type BodyPart, type BodyValues } from "./BodyForm";
import { useMe } from "./MeProvider";
import { api } from "@/lib/api";

const STEPS: { title: string; lead: string; parts?: BodyPart[] }[] = [
  { title: "Parle-nous de toi", lead: "On commence par ton prénom et ta date de naissance." },
  { title: "Tes mensurations", lead: "Ton poids et ta taille servent à calculer ton métabolisme de base.", parts: ["measures"] },
  { title: "Ton activité et ton objectif", lead: "Ton niveau d'activité au quotidien, sans compter tes entraînements.", parts: ["activity", "goal"] },
  { title: "Tes entraînements", lead: "Indique tes minutes par jour, en moyenne. Tu peux passer cette étape.", parts: ["exercises"] },
];

/** First profile: 4 short steps, then the dashboard. */
export function Onboarding() {
  const router = useRouter();
  const { reload } = useMe();
  const [step, setStep] = useState(0);
  const [firstName, setFirstName] = useState("");
  const [birthDate, setBirthDate] = useState("");
  const [consent, setConsent] = useState(false);
  const [body, setBody] = useState<BodyValues>(emptyBody);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const last = step === STEPS.length - 1;
  const s = STEPS[step];

  async function next(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!last) { setStep(step + 1); return; }
    setBusy(true);
    try {
      await api.saveProfile({ firstName, lastName: null, birthDate, ...body });
      await reload();
      router.push("/app");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Impossible d'enregistrer ton profil.");
      setBusy(false);
    }
  }

  return (
    <form onSubmit={next} className="mx-auto flex max-w-xl flex-col gap-6">
      <div className="flex gap-1.5" aria-label={`Étape ${step + 1} sur ${STEPS.length}`}>
        {STEPS.map((_, i) => <span key={i} className={`h-1.5 flex-1 rounded-full ${i <= step ? "bg-leaf" : "bg-line"}`} />)}
      </div>
      <div>
        <p className="text-sm text-muted">Étape {step + 1} sur {STEPS.length}</p>
        <h1 className="mt-1 text-4xl font-extrabold">{s.title}</h1>
        <p className="mt-2 text-muted">{s.lead}</p>
      </div>

      <div className="card flex flex-col gap-5 !p-6">
        {step === 0 ? (
          <>
            <label className="field"><span>Prénom</span>
              <input className="input" required maxLength={100} autoComplete="given-name" value={firstName} onChange={(e) => setFirstName(e.target.value)} />
            </label>
            <label className="field"><span>Date de naissance</span>
              <input className="input" type="date" required value={birthDate} onChange={(e) => setBirthDate(e.target.value)} />
            </label>
            <label className="flex items-start gap-3 text-sm">
              <input type="checkbox" required checked={consent} onChange={(e) => setConsent(e.target.checked)} className="mt-1 accent-[var(--leaf)]" />
              <span>
                J&apos;accepte que mes renseignements de santé (poids, taille, activité, alimentation) servent à calculer mes recommandations,
                comme décrit dans la <a href="/confidentialite" target="_blank" className="underline">politique de confidentialité</a>.
              </span>
            </label>
          </>
        ) : (
          <BodyForm value={body} onChange={setBody} parts={s.parts} />
        )}
      </div>

      {error && <div className="error" role="alert">{error}</div>}
      <div className="flex items-center justify-between gap-3">
        {step > 0
          ? <button type="button" className="btn-ghost" onClick={() => setStep(step - 1)}>Retour</button>
          : <span />}
        <button className="btn-primary !px-7" disabled={busy}>{busy ? "Calcul de tes besoins…" : last ? "Voir mes besoins" : "Continuer"}</button>
      </div>
    </form>
  );
}
