import Link from "next/link";
import { MacroPlate } from "@/components/MacroPlate";
import { SiteFooter, SiteHeader } from "@/components/SiteChrome";

export default function NotFound() {
  return (
    <>
      <SiteHeader />
      <main className="container-site flex flex-col items-center gap-6 py-24 text-center">
        <MacroPlate proteinG={0} carbG={0} fatG={0} size={150} stroke={18}>
          <span className="font-display text-3xl font-extrabold">404</span>
        </MacroPlate>
        <h1 className="text-4xl font-bold">Cette page n&apos;est pas au menu.</h1>
        <p className="max-w-md text-muted">L&apos;adresse est peut-être erronée, ou la page a été déplacée.</p>
        <div className="flex gap-3">
          <Link href="/" className="btn-primary">Retour à l&apos;accueil</Link>
          <Link href="/calculateur" className="btn-ghost">Calculer mes besoins</Link>
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
