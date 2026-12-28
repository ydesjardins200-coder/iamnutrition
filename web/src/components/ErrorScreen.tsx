"use client";

import { useEffect, useState } from "react";
import { reportError } from "@/lib/errorReport";

/**
 * Shown in place of a page that broke. Both buttons load a page from scratch: after a new version of the site, an old
 * tab breaks because its files are gone, and only a full load fixes that.
 */
export function ErrorScreen({ error, home, homeLabel }: { error?: unknown; home: string; homeLabel: string }) {
  const [offline, setOffline] = useState(false);
  useEffect(() => { setOffline(!navigator.onLine); if (error) reportError(error, true); }, [error]);
  return (
    <div role="alert" className="mx-auto grid min-h-[60dvh] max-w-md place-content-center justify-items-center px-5 py-14 text-center text-spruce">
      <p className="text-[0.78rem] font-bold uppercase tracking-[0.14em] text-leaf-dark">{offline ? "Pas de connexion" : "Petit pépin"}</p>
      <h1 className="mt-3 font-display text-[1.9rem] font-bold leading-[1.1]">{offline ? "Cette page a besoin d'internet." : "Cette page n'a pas pu s'afficher."}</h1>
      <p className="mt-3 text-[15px] text-spruce/75">
        {offline ? "Vérifie ta connexion, puis recharge la page." : "Le problème vient de nous, pas de toi. Recharge la page. Si ça continue, reviens un peu plus tard."}
      </p>
      <div className="mt-7 flex w-full flex-col gap-3 sm:w-auto sm:flex-row">
        <button type="button" onClick={() => location.reload()} className="btn-primary min-h-12 justify-center !px-7">Recharger la page</button>
        <button type="button" onClick={() => location.assign(home)} className="btn-ghost min-h-12 justify-center !px-7">{homeLabel}</button>
      </div>
    </div>
  );
}
