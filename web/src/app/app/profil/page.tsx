"use client";

import { FoodInterests } from "@/components/app/FoodInterests";
import { SportCard } from "@/components/training/SportCard";
import { useEffect, useMemo, useState } from "react";
import { Card, CardTitle, ErrorNote, ICONS, PageHead, Spinner, nf0 } from "@/components/app/ui";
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
      <SportCard view="profile" />
      <FoodInterests />
      <form onSubmit={submit} className="grid gap-4 lg:grid-cols-[1fr_320px] lg:items-start">
        <div className="space-y-4">
          <Card>
            <CardTitle icon={ICONS.user} title="Toi" />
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
            <div className="mb-4"><CardTitle icon={ICONS.activity} title="Corps, activité et objectif" /></div>
            <BodyForm value={body} onChange={setBody} metric={unit === "Metric"} unitToggle={false} />
          </Card>
        </div>

        <section aria-label="Tes cibles" className="rounded-[24px] bg-spruce p-5 text-white lg:sticky lg:top-8 sm:p-6">
          <h2 className="font-display text-lg font-bold">Tes cibles</h2>
          {preview ? (
            <>
              <p className="mt-2"><span className="font-display text-[2.6rem] font-extrabold leading-none tracking-tight tabular-nums">{nf0.format(preview.targetKcal)}</span> <span className="text-[#c9e3b8]">kcal par jour</span></p>
              <ul className="mt-4 grid grid-cols-3 gap-2 text-center">
                {([["Protéines", preview.proteinRefG, "#9ad48f"], ["Glucides", preview.carbG.mid, "#f2b75a"], ["Lipides", preview.fatG.mid, "#cfa8da"]] as const).map(([l, v, c]) => (
                  <li key={l} className="rounded-2xl bg-white/[0.07] px-2 py-3">
                    <span className="mx-auto mb-1.5 block h-1.5 w-6 rounded-full" style={{ background: c }} />
                    <div className="font-display text-xl font-bold tabular-nums">{nf0.format(v)} g</div><div className="text-xs text-[#c9e3b8]">{l}</div>
                  </li>
                ))}
              </ul>
              <p className="mt-3 text-sm text-[#c9e3b8]">Eau : {nf0.format(preview.waterCups)} verres · Fibres : {nf0.format(preview.fibreG)} g</p>
              {preview.lowKcalAlert && <p className="mt-3 rounded-xl bg-[#fcefd6] px-3 py-2 text-sm text-[#5c3a0a]">Cible basse : parles-en à un professionnel de la santé.</p>}
            </>
          ) : <p className="mt-2 text-sm text-[#c9e3b8]">Le calcul est offert à partir de 18 ans.</p>}
          <p className="mt-3 text-xs text-white/60">Aperçu en direct : tes cibles changent dès que tu enregistres.</p>
          {error && <div className="mt-4"><ErrorNote>{error}</ErrorNote></div>}
          {saved && <p role="status" className="mt-4 rounded-xl bg-[#a6dc8c] px-3 py-2 text-sm font-semibold text-spruce">Profil enregistré.</p>}
          <button className="app-press mt-5 inline-flex min-h-12 w-full items-center justify-center rounded-full bg-[#a6dc8c] text-[15px] font-bold text-spruce hover:bg-[#b8e5a2] disabled:opacity-60" disabled={busy}>{busy ? "Enregistrement…" : "Enregistrer"}</button>
        </section>
      </form>
    </>
  );
}
