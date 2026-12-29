"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { api, type PremiumPrompt, type PromptPreference } from "@/lib/api";
import { upgradeHref } from "@/lib/carry";
import { todayISO } from "@/lib/day";
import { Card, CardTitle, ICONS, Ico } from "./ui";

/** Counting never gets in the way of the member: a failure is ignored. */
const note = (key: string, what: "view" | "click" | "dismiss") => { api.notePrompt(key, what, todayISO()).catch(() => {}); };

/** What is really behind each one, in plain words. The title comes from the server. */
const DETAIL: Record<string, string> = {
  "first-meal": "Avec Premium, pars d'un plan type ajusté à tes cibles, puis change ce que tu veux.",
  "three-days": "Compose tes menus. Ta liste d'épicerie se prépare à partir de tes repas.",
  "first-activity": "Avec Premium, suis les programmes préparés par l'équipe, une séance à la fois.",
  "seven-days": "Avec Premium, ton bilan de la semaine inclut tes vitamines et minéraux.",
};

/**
 * Today page: at most one invitation to Premium, chosen by the server (rarely, and never after a no). A card in the page, never a
 * window over it; it takes no room until it is known, and counts as seen only once it is on screen.
 */
export function PremiumPromptCard({ date }: { date: string }) {
  const [prompt, setPrompt] = useState<PremiumPrompt | null>(null);
  const [stopped, setStopped] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => { api.nextPrompt(date).then((p) => setPrompt(p ?? null)).catch(() => {}); }, [date]);
  useEffect(() => {
    const el = box.current;
    if (!prompt || !el) return;
    const seen = new IntersectionObserver(([e]) => { if (e.isIntersecting) { note(prompt.key, "view"); seen.disconnect(); } }, { threshold: 0.6 });
    seen.observe(el);
    return () => seen.disconnect();
  }, [prompt]);

  if (stopped) return <p role="status" className="mt-4 rounded-2xl bg-sprout-2 px-4 py-3 text-sm text-spruce">C&apos;est noté. Tu peux les ramener dans <Link href="/app/compte" className="font-semibold underline">Compte</Link>.</p>;
  if (!prompt) return null;
  async function never() {
    note(prompt!.key, "dismiss");
    try { await api.setPromptPreference(false); setStopped(true); } catch { setPrompt(null); }
  }
  return (
    <div ref={box} className="mt-4" data-prompt={prompt.key}>
      <Card>
        <CardTitle icon={ICONS.sparkle} tone="citrus" title={prompt.text} sub={DETAIL[prompt.key]}
          action={<button type="button" aria-label="Fermer cette suggestion" onClick={() => { note(prompt.key, "dismiss"); setPrompt(null); }} className="-mr-2 -mt-2 grid h-11 w-11 shrink-0 place-items-center rounded-full text-spruce/60 hover:bg-spruce/5"><Ico d="M6 6l12 12M18 6 6 18" size={18} /></button>} />
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <Link href={upgradeHref(prompt.wanted, prompt.back)} onClick={() => note(prompt.key, "click")} className="btn-primary min-h-11 !px-5">Voir Premium</Link>
          <button type="button" onClick={never} className="min-h-11 rounded-full px-4 text-sm font-semibold text-spruce/70 hover:bg-spruce/5">Ne plus me proposer</button>
        </div>
      </Card>
    </div>
  );
}

/** The way to Premium from a locked feature the member opened. The lock is always there; it is only counted, for the admin's figures. */
export function LockLink({ moment, href, className, children }: { moment: "micronutrients" | "meal-planning" | "create-program" | "guided-session"; href: string; className: string; children: React.ReactNode }) {
  useEffect(() => { note(moment, "view"); }, [moment]);
  return <Link href={href} className={className} onClick={() => note(moment, "click")}>{children}</Link>;
}

/** Account page: bring the suggestions back, or stop them. Hidden while the team has not turned them on. */
export function PremiumPromptsSetting() {
  const [p, setP] = useState<PromptPreference | null>(null);
  const [error, setError] = useState(false);
  useEffect(() => { api.promptPreference().then(setP).catch(() => {}); }, []);
  if (!p?.enabled) return null;
  const on = p.on;
  async function toggle() {
    setP({ on: !on, enabled: true }); setError(false);
    try { await api.setPromptPreference(!on); } catch { setP({ on, enabled: true }); setError(true); }
  }
  return (
    <Card>
      <CardTitle icon={ICONS.sparkle} title="Suggestions Premium" sub="De temps en temps, une suggestion sur la page Aujourd'hui, selon ce que tu fais dans l'app." />
      <div className="mt-4 flex items-center justify-between gap-4">
        <span className="text-sm text-spruce/75">{on ? "Tu peux aussi les fermer une à la fois." : "Aucune suggestion ne s'affiche."}</span>
        <button type="button" role="switch" aria-checked={on} aria-label="Suggestions Premium" onClick={toggle}
          className={`relative h-8 w-14 shrink-0 rounded-full transition-colors ${on ? "bg-leaf-dark" : "bg-spruce/20"}`}>
          <span aria-hidden className={`absolute top-1 h-6 w-6 rounded-full bg-white shadow transition-[left] ${on ? "left-7" : "left-1"}`} />
        </button>
      </div>
      {error && <p role="alert" className="mt-2 text-sm font-semibold text-[#8a2a20]">Le réglage n&apos;a pas été enregistré. Réessaie.</p>}
    </Card>
  );
}
