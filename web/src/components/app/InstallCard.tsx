"use client";

import { useEffect, useState } from "react";
import { useInstall } from "../Pwa";
import { Card, ICONS, Ico } from "./ui";

const KEY = "iam-install-dismissed";
const SHARE = "M12 3v12M8 7l4-4 4 4M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7";

/** "Install the app" card. dismissible = Today page (hidden 30 days after "Plus tard"); otherwise Account page. */
export function InstallCard({ dismissible = false }: { dismissible?: boolean }) {
  const { mode, install } = useInstall();
  const [hidden, setHidden] = useState(dismissible);
  useEffect(() => {
    if (!dismissible) return;
    try { const t = Number(localStorage.getItem(KEY) ?? 0); setHidden(Date.now() - t < 30 * 864e5); } catch { setHidden(false); }
  }, [dismissible]);

  if (hidden || mode === "unsupported" || (dismissible && mode === "installed")) return null;
  const dismiss = () => { try { localStorage.setItem(KEY, String(Date.now())); } catch { /* storage unavailable */ } setHidden(true); };

  return (
    <Card className={dismissible ? "mt-4" : ""}>
      <div className="flex items-start gap-4">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/icons/icon-192.png" alt="" width={52} height={52} className="shrink-0 rounded-2xl" />
        <div className="min-w-0 flex-1">
          <h2 className="font-display text-lg font-bold">{mode === "installed" ? "L'app est installée" : "Installe l'app sur ton téléphone"}</h2>
          {mode === "installed" ? (
            <p className="mt-1 text-sm text-spruce/70">Tu l&apos;utilises en ce moment depuis ton écran d&apos;accueil.</p>
          ) : mode === "prompt" ? (
            <p className="mt-1 text-sm text-spruce/70">Une icône sur ton écran d&apos;accueil, en plein écran, qui s&apos;ouvre directement sur ta journée.</p>
          ) : (
            <ol className="mt-2 space-y-1.5 text-sm text-spruce/80">
              <li className="flex items-center gap-2"><span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-sprout text-xs font-bold text-leaf-dark">1</span>
                <span>Touche <Ico d={SHARE} size={16} className="inline -mt-0.5 text-[#0a64d6]" /> <b>Partager</b> dans la barre du navigateur</span></li>
              <li className="flex items-center gap-2"><span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-sprout text-xs font-bold text-leaf-dark">2</span>
                <span>Choisis <b>Sur l&apos;écran d&apos;accueil</b>, puis <b>Ajouter</b></span></li>
            </ol>
          )}
          {mode !== "installed" && (
            <div className="mt-3 flex flex-wrap items-center gap-2">
              {mode === "prompt" && <button type="button" onClick={install} className="btn-primary min-h-11 !px-5"><Ico d={ICONS.plus} size={18} />Installer</button>}
              {dismissible && <button type="button" onClick={dismiss} className="min-h-11 rounded-full px-4 text-sm font-semibold text-spruce/60 hover:text-spruce">Plus tard</button>}
            </div>
          )}
        </div>
      </div>
    </Card>
  );
}
