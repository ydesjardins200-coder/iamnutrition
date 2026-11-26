import type { Metadata } from "next";

export const metadata: Metadata = { title: "Hors ligne", robots: { index: false } };

/** Shown by the service worker when a page can't load without network. */
export default function OfflinePage() {
  return (
    <main className="app-bg grid min-h-dvh place-items-center p-6 text-center text-spruce">
      <div className="max-w-sm">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/icon.svg" alt="" width={64} height={64} className="mx-auto rounded-2xl" />
        <h1 className="mt-5 font-display text-3xl font-extrabold">Pas de connexion</h1>
        <p className="mt-2 text-spruce/70">Cette page a besoin d&apos;Internet. Sans réseau, tu peux quand même voir ta journée et noter tes repas : ils seront envoyés au retour du réseau.</p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <a href="/app/journal" className="btn-primary inline-flex min-h-12 !px-6">Noter un repas</a>
          <a href="/app" className="btn-ghost inline-flex min-h-12 !px-6">Ma journée</a>
        </div>
      </div>
    </main>
  );
}
