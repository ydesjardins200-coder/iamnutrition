import Link from "next/link";
import { SiteFooter, SiteHeader } from "@/components/SiteChrome";

export default function NotFound() {
  return (
    <>
      <SiteHeader />
      <main className="mx-auto flex w-full max-w-[1240px] flex-col items-center gap-4 px-5 pb-24 pt-14 text-center sm:px-8 lg:pb-32 lg:pt-20">
        <p className="fade-up text-[0.78rem] font-bold uppercase tracking-[0.14em] text-leaf-dark">Page introuvable</p>
        <p aria-hidden className="overflow-hidden font-display text-[7.5rem] font-bold leading-[0.95] text-sprout sm:text-[11rem]"><span className="line-up block">404</span></p>
        <h1 className="fade-up font-display text-[2rem] font-bold leading-[1.08] sm:text-[2.75rem]" style={{ "--d": "200ms" } as React.CSSProperties}>Cette page n&apos;est pas au menu.</h1>
        <p className="slide-up max-w-md text-lg text-[#33503f]">L&apos;adresse est peut-être erronée, ou la page a été déplacée.</p>
        <div className="fade-up mt-3 flex flex-col gap-3 sm:flex-row" style={{ "--d": "350ms" } as React.CSSProperties}>
          <Link href="/" className="home-sheen inline-flex min-h-[54px] items-center justify-center rounded-full bg-leaf-dark px-7 text-base font-semibold text-white transition hover:bg-spruce">Retour à l&apos;accueil</Link>
          <Link href="/calculateur" className="inline-flex min-h-[54px] items-center justify-center rounded-full border border-[#c9d6c2] bg-white px-7 text-base font-semibold text-spruce transition hover:border-leaf hover:text-leaf-dark">Calculer mes besoins</Link>
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
