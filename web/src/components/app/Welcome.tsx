import Link from "next/link";
import { Card, ICONS, Ico } from "./ui";

/** Shown on tracking pages while the profile is not filled in. */
export function Welcome() {
  return (
    <Card className="mx-auto max-w-xl text-center">
      <span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-sprout text-leaf"><Ico d={ICONS.profile} size={26} /></span>
      <h1 className="mt-4 font-display text-3xl font-extrabold text-spruce">Bienvenue!</h1>
      <p className="mt-2 text-spruce/70">Complète ton profil en 5 courtes étapes : on calcule tes besoins, puis ton journal et ton suivi sont prêts.</p>
      <Link href="/app/profil" className="btn-primary mt-6 min-h-12 !px-7">Compléter mon profil</Link>
    </Card>
  );
}
