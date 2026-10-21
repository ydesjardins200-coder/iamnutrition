"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { BodyForm, emptyBody, type BodyValues } from "@/components/BodyForm";
import { useMe } from "@/components/MeProvider";
import { Onboarding } from "@/components/Onboarding";
import { api } from "@/lib/api";

export default function ProfilePage() {
  const router = useRouter();
  const { me, reload } = useMe();
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [birthDate, setBirthDate] = useState("1990-01-01");
  const [body, setBody] = useState<BodyValues>(emptyBody);
  const [loaded, setLoaded] = useState(!me.hasProfile);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!me.hasProfile) return;
    api.getProfile().then((p) => {
      setFirstName(p.firstName); setLastName(p.lastName ?? ""); setBirthDate(p.birthDate);
      setBody({ sex: p.sex, heightCm: p.heightCm, weightKg: p.weightKg, activityLevel: p.activityLevel, goal: p.goal, exercises: p.exercises });
      setLoaded(true);
    });
  }, [me.hasProfile]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setError(null); setSaved(false);
    try {
      await api.saveProfile({ firstName, lastName: lastName || null, birthDate, ...body });
      const first = !me.hasProfile;
      await reload();
      if (first) router.push("/app"); else setSaved(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erreur");
    } finally {
      setBusy(false);
    }
  }

  if (!me.hasProfile) return <Onboarding />;
  if (!loaded) return <div className="text-muted">Chargement…</div>;

  return (
    <form onSubmit={submit} className="card mx-auto flex max-w-xl flex-col gap-5">
      <h1 className="text-2xl font-bold">Mon profil</h1>
      <div className="grid grid-cols-2 gap-3">
        <label className="field"><span>Prénom</span>
          <input className="input" required maxLength={100} value={firstName} onChange={(e) => setFirstName(e.target.value)} />
        </label>
        <label className="field"><span>Nom</span>
          <input className="input" maxLength={100} value={lastName} onChange={(e) => setLastName(e.target.value)} />
        </label>
      </div>
      <label className="field"><span>Date de naissance</span>
        <input className="input" type="date" required value={birthDate} onChange={(e) => setBirthDate(e.target.value)} />
      </label>
      <BodyForm value={body} onChange={setBody} />
      {error && <div className="error">{error}</div>}
      {saved && <div className="rounded-xl bg-brand-soft px-3.5 py-2.5 text-sm text-brand-strong">Profil enregistré.</div>}
      <button className="btn-primary" disabled={busy}>{busy ? "Enregistrement…" : "Enregistrer"}</button>
    </form>
  );
}
