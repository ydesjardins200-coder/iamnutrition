"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useMe } from "@/components/MeProvider";
import { TargetsView } from "@/components/TargetsView";
import { api, type NutritionTargets, type Profile } from "@/lib/api";

export default function Dashboard() {
  const { me } = useMe();
  const [targets, setTargets] = useState<NutritionTargets | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);

  useEffect(() => {
    if (!me.hasProfile) return;
    api.getProfile().then(setProfile).catch(() => {});
    api.targets().then(setTargets).catch(() => {});
  }, [me.hasProfile]);

  if (!me.hasProfile) {
    return (
      <div className="card mx-auto flex max-w-lg flex-col items-start gap-4">
        <h1 className="text-2xl font-bold">Bienvenue!</h1>
        <p className="text-muted">Commence par compléter ton profil pour obtenir tes besoins personnalisés.</p>
        <Link href="/app/profil" className="btn-primary">Compléter mon profil</Link>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Bonjour {profile?.firstName ?? ""}</h1>
          <p className="text-sm text-muted">Tes besoins quotidiens</p>
        </div>
        {!me.premium && <Link href="/tarifs" className="btn-ghost">Passer à Premium</Link>}
      </div>
      {targets ? <TargetsView t={targets} /> : <div className="text-muted">Chargement…</div>}
    </div>
  );
}
