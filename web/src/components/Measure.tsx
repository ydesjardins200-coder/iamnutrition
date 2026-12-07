"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { MEASURE_ON, measured, measuring, readConsent, saveConsent, startMeasuring, type Consent } from "@/lib/measure";

/** The banner stays out of the way of a sign-up or a payment: no choice made there simply means no measurement. */
const QUIET = ["/inscription", "/connexion", "/mot-de-passe-oublie", "/reinitialiser", "/confirmer-courriel", "/boutique/caisse"];

/**
 * Audience measurement, opt-in. Renders nothing at all unless a Tag Manager container is configured.
 * - Loads Tag Manager only after the visitor accepted, and only on the public site and the pages of a purchase.
 * - Guard: if this page already runs Tag Manager and the visitor moves into the app, the pro portal or the admin,
 *   the page is loaded again, without it, so nothing there (health data) can be observed.
 * - The banner: accept, refuse (as easy as accepting), or choose. The footer's "Témoins" link opens it again.
 */
export function Measure() {
  const path = usePathname();
  const [consent, setConsent] = useState<Consent | null>(null);
  const [ready, setReady] = useState(false);
  const [open, setOpen] = useState(false);
  const [details, setDetails] = useState(false);
  const [analytics, setAnalytics] = useState(true);
  const [ads, setAds] = useState(false);

  useEffect(() => {
    if (!MEASURE_ON) return;
    const read = () => { setConsent(readConsent()); setReady(true); };
    const reopen = () => { const c = readConsent(); setAnalytics(c?.analytics ?? true); setAds(c?.ads ?? false); setDetails(true); setOpen(true); };
    read();
    window.addEventListener("iam-temoins", read);
    window.addEventListener("iam-temoins-ouvrir", reopen);
    return () => { window.removeEventListener("iam-temoins", read); window.removeEventListener("iam-temoins-ouvrir", reopen); };
  }, []);

  useEffect(() => {
    if (!MEASURE_ON || !ready) return;
    const wanted = !!consent && (consent.analytics || consent.ads);
    // Running here although it must not (a private page, or the consent was withdrawn): start this page over without it.
    if (measuring() && (!measured(path) || !wanted)) { window.location.reload(); return; }
    if (wanted && measured(path)) startMeasuring(consent!);
  }, [path, consent, ready]);

  if (!MEASURE_ON || !ready) return null;
  const asking = open || (consent === null && measured(path) && !path.startsWith("/app") && !QUIET.includes(path));
  if (!asking) return null;

  function choose(a: boolean, p: boolean) { saveConsent(a, p); setOpen(false); setDetails(false); }
  const btn = "inline-flex min-h-12 flex-1 items-center justify-center rounded-full px-5 text-[15px] font-semibold transition";

  return (
    <section role="dialog" aria-modal="false" aria-labelledby="temoins-titre" className="fixed inset-x-3 bottom-3 z-50 mx-auto max-w-[640px] rounded-[24px] border border-line bg-white p-5 text-spruce shadow-[0_24px_60px_-20px_rgba(18,55,42,.55)] sm:p-6">
      <h2 id="temoins-titre" className="font-display text-lg font-bold">Mesurer pour améliorer le site?</h2>
      <p className="mt-1.5 text-[15px] leading-relaxed text-[#33503f]">
        Avec ton accord, des témoins nous montrent quelles pages aident et où on perd les gens. Rien n&apos;est mesuré dans ton espace membre, là où sont tes données de santé. <Link href="/confidentialite" className="font-semibold text-leaf-dark underline">Politique de confidentialité</Link>
      </p>
      {details && (
        <fieldset className="mt-3 flex flex-col gap-1">
          <legend className="sr-only">Choisis les témoins que tu acceptes</legend>
          <label className="flex min-h-11 items-start gap-3 py-1.5 text-[15px]"><input type="checkbox" checked={analytics} onChange={(e) => setAnalytics(e.target.checked)} className="mt-1 h-5 w-5 accent-[#2f7232]" /><span><strong className="block">Mesure d&apos;audience</strong><span className="text-[#44604f]">Pages vues et étapes d&apos;un achat, sans ton nom ni ton courriel.</span></span></label>
          <label className="flex min-h-11 items-start gap-3 py-1.5 text-[15px]"><input type="checkbox" checked={ads} onChange={(e) => setAds(e.target.checked)} className="mt-1 h-5 w-5 accent-[#2f7232]" /><span><strong className="block">Publicité</strong><span className="text-[#44604f]">Savoir si nos annonces amènent des visites et des achats.</span></span></label>
        </fieldset>
      )}
      <div className="mt-4 flex flex-col gap-2 sm:flex-row">
        {details
          ? <button type="button" onClick={() => choose(analytics, ads)} className={`${btn} bg-leaf-dark text-white hover:bg-spruce`}>Enregistrer mon choix</button>
          : <button type="button" onClick={() => choose(true, true)} className={`${btn} bg-leaf-dark text-white hover:bg-spruce`}>Accepter</button>}
        <button type="button" onClick={() => choose(false, false)} className={`${btn} border border-[#b9c7b3] bg-white hover:border-leaf`}>Refuser</button>
        {!details && <button type="button" onClick={() => setDetails(true)} className={`${btn} text-leaf-dark underline hover:text-spruce`}>Choisir</button>}
      </div>
    </section>
  );
}

/** The footer's link to change the choice. Shown only when measurement is configured. */
export function ConsentLink({ className = "" }: { className?: string }) {
  if (!MEASURE_ON) return null;
  return <button type="button" onClick={() => window.dispatchEvent(new Event("iam-temoins-ouvrir"))} className={className}>Témoins</button>;
}
