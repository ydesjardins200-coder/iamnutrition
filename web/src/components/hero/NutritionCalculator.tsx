"use client";

import { useState } from "react";
import type { ActivityLevel, NutritionTargets, Sex } from "@/lib/api";
import { calcWithFallback } from "@/lib/calc";
import { MacroOrbit } from "./MacroOrbit";
import { feetInches, GlassCard, Lift, nf0, Segmented, SelectField, Slider, useDebouncedEffect, useHeroProfile, useTween } from "./shared";

const LEVELS: { id: ActivityLevel; label: string }[] = [
  { id: "Sedentary", label: "Sédentaire" },
  { id: "LightlyActive", label: "Peu actif" },
  { id: "Active", label: "Actif" },
  { id: "VeryActive", label: "Très actif" },
  { id: "ExtraActive", label: "Extrêmement actif" },
];

const HEIGHTS = Array.from({ length: 80 - 56 + 1 }, (_, i) => 56 + i);

// Displayed if the API does not answer: man, 35 years, 180 lb, 5'10", sedentary (real engine values).
const EXAMPLE = { kcal: 2109, p: 122, c: 290, f: 64 };

/** Slide 1: calculator using the real engine (/api/calc, Mifflin-St Jeor). */
export function NutritionCalculator() {
  const { profile, setProfile } = useHeroProfile();
  const [t, setT] = useState<NutritionTargets | null>(null);
  const [offline, setOffline] = useState(false);

  useDebouncedEffect(async (signal) => {
    try {
      const r = await calcWithFallback({
        age: profile.age, sex: profile.sex, activityLevel: profile.level, goal: "Maintain",
        weightLb: profile.lb, heightFeet: Math.floor(profile.heightIn / 12), heightInches: profile.heightIn % 12,
      });
      if (!signal.aborted) { setT(r); setOffline(false); }
    } catch { if (!signal.aborted) setOffline(true); }
  }, [profile.age, profile.sex, profile.level, profile.lb, profile.heightIn], 150);

  const v = t ? { kcal: t.targetKcal, p: t.proteinRefG, c: t.carbG.mid, f: t.fatG.mid } : EXAMPLE;

  return (
    <GlassCard title="Calcule tes besoins nutritionnels">
      <div className="grid gap-6 sm:grid-cols-[1fr_auto] sm:items-center">
        <form className="flex flex-col gap-3" onSubmit={(e) => e.preventDefault()} aria-label="Calculateur nutritionnel">
          <Segmented<Sex> label="Sexe" value={profile.sex} onChange={(sex) => setProfile({ sex })}
            options={[{ id: "F", label: "Femme" }, { id: "M", label: "Homme" }]} />
          <Slider label="Âge" value={profile.age} min={18} max={80} display={`${profile.age} ans`} onChange={(age) => setProfile({ age })} />
          <Slider label="Poids (lb)" value={profile.lb} min={90} max={330} display={`${profile.lb} lb`} onChange={(lb) => setProfile({ lb })} />
          <div className="grid grid-cols-2 gap-3">
            <SelectField label="Taille" value={String(profile.heightIn)} onChange={(v) => setProfile({ heightIn: Number(v) })}>
              {HEIGHTS.map((h) => <option key={h} value={h}>{feetInches(h)}</option>)}
            </SelectField>
            <SelectField label="Activité" value={profile.level} onChange={(v) => setProfile({ level: v as ActivityLevel })}>
              {LEVELS.map((l) => <option key={l.id} value={l.id}>{l.label}</option>)}
            </SelectField>
          </div>
        </form>
        <Lift className="flex justify-center">
          <div className="rounded-full bg-[radial-gradient(circle_at_40%_30%,rgba(255,255,255,.75),rgba(255,255,255,.28)_70%)] p-2.5 shadow-[inset_0_2px_8px_rgba(18,55,42,.14),inset_0_-1px_0_rgba(255,255,255,.8),0_24px_34px_-18px_rgba(18,55,42,.5)]">
          <MacroOrbit kcal={v.kcal} proteinG={v.p} carbG={v.c} fatG={v.f} size={200} />
          </div>
        </Lift>
      </div>
      <Lift level={2}>
      <div className="mt-5 grid grid-cols-3 gap-2.5">
        <MacroTile label="Protéines" grams={v.p} cls="bg-[#e3f2df] text-[#235c26] ring-[#3e8e41]/25" icon={<LeafIcon />} />
        <MacroTile label="Glucides" grams={v.c} cls="bg-[#fcefd6] text-[#7a4c0c] ring-[#e9a23b]/30" icon={<GrainIcon />} />
        <MacroTile label="Lipides" grams={v.f} cls="bg-[#efe6f2] text-[#5a3b65] ring-[#7d5a86]/25" icon={<DropIcon />} />
      </div>
      </Lift>
      <p className="mt-3 text-center text-xs text-spruce/75" aria-live="polite">
        {offline || !t ? "Exemple : homme de 35 ans, 180 lb, 5′ 10″, sédentaire." : "Valeurs moyennes pour maintenir ton poids."}
      </p>
    </GlassCard>
  );
}

function MacroTile({ label, grams, cls, icon }: { label: string; grams: number; cls: string; icon: React.ReactNode }) {
  const g = useTween(grams);
  return (
    <div className={`flex items-center gap-2 rounded-2xl px-3 py-2.5 ring-1 shadow-[0_16px_28px_-18px_rgba(18,55,42,.55),inset_0_1px_0_rgba(255,255,255,.75)] ${cls}`}>
      <span className="hidden shrink-0 sm:block" aria-hidden>{icon}</span>
      <p className="m-0 min-w-0">
        <span className="block font-display text-xl font-bold tabular-nums leading-tight">{nf0.format(g)} g</span>
        <span className="block text-xs">{label}</span>
      </p>
    </div>
  );
}

const ico = { width: 22, height: 22, viewBox: "0 0 24 24", fill: "currentColor" } as const;
const LeafIcon = () => <svg {...ico}><path d="M5 20c0-9 6-14 15-15-.5 9-5.5 14-15 15Z" opacity=".85" /></svg>;
const GrainIcon = () => <svg {...ico}><path d="M12 22V9M12 9c-2-1-3-3-3-5 2 0 3 2 3 5Zm0 0c2-1 3-3 3-5-2 0-3 2-3 5Zm0 5c-2-1-3.5-2.5-3.5-4.5 2 .3 3.5 2 3.5 4.5Zm0 0c2-1 3.5-2.5 3.5-4.5-2 .3-3.5 2-3.5 4.5Zm0 5c-2-1-3.5-2.5-3.5-4.5 2 .3 3.5 2 3.5 4.5Zm0 0c2-1 3.5-2.5 3.5-4.5-2 .3-3.5 2-3.5 4.5Z" /></svg>;
const DropIcon = () => <svg {...ico}><path d="M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11Z" opacity=".85" /></svg>;
