"use client";

import { useEffect, useMemo, useState } from "react";
import { Card, ErrorNote, PageHead, Spinner, nf0 } from "@/components/app/ui";
import { BodyForm, emptyBody, type BodyValues } from "@/components/BodyForm";
import { useMe } from "@/components/MeProvider";
import { Onboarding } from "@/components/Onboarding";
import { api, type UnitSystem } from "@/lib/api";
import { compute } from "@/lib/engine";

function ageOn(iso: string) {
  const b = new Date(iso + "T00:00:00"), n = new Date();
  if (Number.isNaN(b.getTime())) return 0;
  return n.getFullYear() - b.getFullYear() - (n.getMonth() < b.getMonth() || (n.getMonth() === b.getMonth() && n.getDate() < b.getDate()) ? 1 : 0);
}

export default function ProfilePage() {
  const { me } = useMe();
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [birthDate, setBirthDate] = useState("1990-01-01");
  const [unit, setUnit] = useState<UnitSystem>("Imperial");
  const [body, setBody] = useState<BodyValues>(emptyBody);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!me.hasProfile) return;
    api.getProfile().then((p) => {
      setFirstName(p.firstName); setLastName(p.lastName ?? ""); setBirthDate(p.birthDate); setUnit(p.unitSystem ?? "Imperial");
      setBody({ sex: p.sex, heightCm: p.heightCm, weightKg: p.weightKg, activityLevel: p.activityLevel, goal: p.goal, exercises: p.exercises });
      setLoaded(true);
    }).catch(() => setError("Impossible de charger ton profil."));
  }, [me.hasProfile]);

  // Live preview with the local engine (same rules as the API).
  const preview = useMemo(() => {
    const age = ageOn(birthDate);
    if (age < 18 || age > 100) return null;
    try { return compute({ age, sex: body.sex, weightKg: body.weightKg, heightCm: body.heightCm, activityLevel: body.activityLevel, goal: body.goal }, body.exercises); }
    catch { return null; }
  }, [birthDate, body]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setError(null); setSaved(false);
    try {
      const { goalAdjustmentPct: _p, ...rest } = body; void _p;
      await api.saveProfile({ firstName, lastName: lastName || null, birthDate, unitSystem: unit, ...rest });
      setSaved(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "L'enregistrement n'a pas fonctionné.");
    } finally {
      setBusy(false);
    }
  }

  if (!me.hasProfile) return <Onboarding />;
  if (error && !loaded) return <ErrorNote>{error}</ErrorNote>;
  if (!loaded) return <Spinner />;

  const field = "mt-1.5 block h-12 w-full rounded-2xl border border-spruce/15 bg-white px-4 text-base outline-none focus:border-leaf focus:ring-4 focus:ring-leaf/15";
  return (
    <>
      <PageHead title="Profil" sub="Tes renseignements servent à calculer tes cibles. Elles se mettent à jour quand tu enregistres." />
      <form onSubmit={submit} className="grid gap-4 lg:grid-cols-[1fr_320px] lg:items-start">
        <div className="space-y-4">
          <Card>
            <h2 className="font-display text-lg font-bold">Toi</h2>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <label className="text-sm font-bold">Prénom<input className={field} required maxLength={100} autoComplete="given-name" value={firstName} onChange={(e) => setFirstName(e.target.value)} /></label>
              <label className="text-sm font-bold">Nom <span className="font-normal text-spruce/50">(facultatif)</span><input className={field} maxLength={100} autoComplete="family-name" value={lastName} onChange={(e) => setLastName(e.target.value)} /></label>
              <label className="text-sm font-bold">Date de naissance<input className={field} type="date" required value={birthDate} onChange={(e) => setBirthDate(e.target.value)} /></label>
              <fieldset>
                <legend className="text-sm font-bold">Unités</legend>
                <div className="mt-1.5 grid h-12 grid-cols-2 gap-1 rounded-2xl bg-spruce/[0.05] p-1">
                  {([["Imperial", "lb, pi-po"], ["Metric", "kg, cm"]] as const).map(([u, l]) => (
                    <button key={u} type="button" aria-pressed={unit === u} onClick={() => setUnit(u)}
                      className={`rounded-xl text-sm font-semibold ${unit === u ? "bg-white text-spruce shadow" : "text-spruce/60"}`}>{l}</button>
                  ))}
                </div>
              </fieldset>
            </div>
          </Card>
          <Card>
            <h2 className="mb-3 font-display text-lg font-bold">Corps, activité et objectif</h2>
            <BodyForm value={body} onChange={setBody} metric={unit === "Metric"} unitToggle={false} />
          </Card>
        </div>

        <Card className="lg:sticky lg:top-8">
          <h2 className="font-display text-lg font-bold">Tes cibles</h2>
          {preview ? (
            <>
              <p className="mt-2"><span className="font-display text-4xl font-bold tabular-nums">{nf0.format(preview.targetKcal)}</span> <span className="text-spruce/60">kcal par jour</span></p>
              <ul className="mt-4 grid grid-cols-3 gap-2 text-center">
                {([["Protéines", preview.proteinRefG, "bg-[#e3f2df] text-[#235c26]"], ["Glucides", preview.carbG.mid, "bg-[#fcefd6] text-[#7a4c0c]"], ["Lipides", preview.fatG.mid, "bg-[#efe6f2] text-[#5a3b65]"]] as const).map(([l, v, c]) => (
                  <li key={l} className={`rounded-2xl px-2 py-3 ${c}`}><div className="font-display text-xl font-bold tabular-nums">{nf0.format(v)} g</div><div className="text-xs">{l}</div></li>
                ))}
              </ul>
              <p className="mt-3 text-sm text-spruce/60">Eau : {nf0.format(preview.waterCups)} verres · Fibres : {nf0.format(preview.fibreG)} g</p>
              {preview.lowKcalAlert && <p className="mt-3 rounded-xl bg-[#fcefd6] px-3 py-2 text-sm text-[#5c3a0a]">Cible basse : parles-en à un professionnel de la santé.</p>}
            </>
          ) : <p className="mt-2 text-sm text-spruce/65">Le calcul est offert à partir de 18 ans.</p>}
          {error && <div className="mt-4"><ErrorNote>{error}</ErrorNote></div>}
          {saved && <p role="status" className="mt-4 rounded-xl bg-sprout px-3 py-2 text-sm font-semibold text-[#235c26]">Profil enregistré.</p>}
          <button className="btn-primary mt-5 min-h-12 w-full justify-center" disabled={busy}>{busy ? "Enregistrement…" : "Enregistrer"}</button>
        </Card>
      </form>
    </>
  );
}
