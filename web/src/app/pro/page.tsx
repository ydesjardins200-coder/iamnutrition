"use client";

import Link from "next/link";
import { AppShell } from "@/components/AppShell";
import { MeProvider, useMe } from "@/components/MeProvider";

function ProHome() {
  const { me } = useMe();
  const allowed = me.roles.includes("pro") || me.roles.includes("admin");
  if (!allowed) {
    return (
      <div className="card mx-auto max-w-lg">
        <h1 className="text-xl font-bold">Accès réservé aux professionnels</h1>
        <p className="mt-2 text-sm text-muted">Ton compte n&apos;a pas l&apos;accès pro. Contacte l&apos;administrateur.</p>
        <Link href="/app" className="btn-ghost mt-4">Retour</Link>
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-2xl font-bold">Portail pro</h1>
      <div className="card text-sm text-muted">
        Phase 2 : dossiers clients, évaluation complète, questionnaires, plans de repas par client et export PDF.
      </div>
    </div>
  );
}

export default function ProPage() {
  return (
    <MeProvider>
      <AppShell><ProHome /></AppShell>
    </MeProvider>
  );
}
