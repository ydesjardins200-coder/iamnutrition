"use client";

import "./premium-offer.css";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { api, type PremiumPrompt, type PromptPreference } from "@/lib/api";
import { upgradeHref } from "@/lib/carry";
import { todayISO } from "@/lib/day";
import { Card, CardTitle, ICONS, Ico } from "./ui";

/** Counting never gets in the way of the member: a failure is ignored. */
const note = (key: string, what: "view" | "click" | "dismiss") => { api.notePrompt(key, what, todayISO()).catch(() => {}); };

type Example = { detail: string; tabs: string[]; rows: string[][][] };
const examples: Record<string, Example> = {
  "first-meal": {
    "detail": "Avec Premium, organise tes repas de la semaine et ajuste chaque portion.",
    "tabs": [
      "Déjeuner",
      "Souper"
    ],
    "rows": [
      [
        [
          "Yogourt grec",
          "175 g"
        ],
        [
          "Bleuets",
          "100 g"
        ],
        [
          "Flocons d’avoine",
          "40 g"
        ]
      ],
      [
        [
          "Saumon",
          "125 g"
        ],
        [
          "Riz basmati cuit",
          "150 g"
        ],
        [
          "Brocoli",
          "100 g"
        ]
      ]
    ]
  },
  "three-days": {
    "detail": "Tes repas deviennent une liste d’épicerie. Regarde comment les quantités se regroupent.",
    "tabs": [
      "Mes repas",
      "Mon épicerie"
    ],
    "rows": [
      [
        [
          "Lundi · bol de riz",
          "150 g de poulet"
        ],
        [
          "Mardi · salade",
          "100 g de poulet"
        ],
        [
          "Mercredi · tacos",
          "125 g de poulet"
        ]
      ],
      [
        [
          "Poulet",
          "375 g"
        ],
        [
          "Rayon",
          "Viandes"
        ],
        [
          "Repas prévus",
          "3"
        ]
      ]
    ]
  },
  "first-activity": {
    "detail": "Avec Premium, choisis un programme préparé par l’équipe et retrouve les exercices de chaque séance.",
    "tabs": [
      "Séance 1",
      "Séance 2"
    ],
    "rows": [
      [
        [
          "Squat",
          "3 × 10"
        ],
        [
          "Pompes au mur",
          "3 × 8"
        ],
        [
          "Planche",
          "3 × 20 s"
        ]
      ],
      [
        [
          "Fentes",
          "3 × 8"
        ],
        [
          "Pont fessier",
          "3 × 12"
        ],
        [
          "Planche latérale",
          "2 × 20 s"
        ]
      ]
    ]
  },
  "seven-days": {
    "detail": "Avec Premium, consulte tes apports moyens en vitamines et minéraux pour les jours notés.",
    "tabs": [
      "Vitamines",
      "Minéraux"
    ],
    "rows": [
      [
        [
          "Vitamine C",
          "76 mg"
        ],
        [
          "Vitamine D",
          "9 µg"
        ],
        [
          "Vitamine B12",
          "3 µg"
        ]
      ],
      [
        [
          "Fer",
          "12 mg"
        ],
        [
          "Calcium",
          "840 mg"
        ],
        [
          "Magnésium",
          "310 mg"
        ]
      ]
    ]
  }
};

/** The example is local. Only the server chooses the invitation, destination and timing. */
export function PremiumPromptCard({ date }: { date: string }) {
  return <Invitation key={date} date={date} />;
}

function Invitation({ date }: { date: string }) {
  const [prompt, setPrompt] = useState<PremiumPrompt | null>(null);
  const [stopped, setStopped] = useState(false);
  const [saving, save] = useState(false);
  const [error, fail] = useState(false);
  const [tab, select] = useState(0);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let live = true;
    api.nextPrompt(date).then(p => { if (live) setPrompt(p ?? null); }).catch(() => {});
    return () => { live = false; };
  }, [date]);
  useEffect(() => {
    const el = box.current;
    if (!prompt || !el) return;
    const seen = new IntersectionObserver(([e]) => {
      if (e.isIntersecting && e.intersectionRatio >= 0.6) {
        note(prompt.key, "view");
        seen.disconnect();
      }
    }, { threshold: 0.6 });
    seen.observe(el);
    return () => seen.disconnect();
  }, [prompt]);

  if (stopped) return <p role="status" className="mt-4 rounded-2xl bg-sprout-2 px-4 py-3 text-sm text-spruce">C&apos;est noté. Suggestions désactivées. Tu peux les réactiver dans <Link href="/app/compte" className="font-semibold underline">Compte</Link>.</p>;
  if (!prompt) return null;
  const sample = examples[prompt.key];
  async function never(key: string) {
    save(true); fail(false);
    try {
      const result = await api.setPromptPreference(false);
      if (result.on) { fail(true); return; }
      note(key, "dismiss");
      setPrompt(null); setStopped(true);
    } catch { fail(true); }
    finally { save(false); }
  }
  return (
    <div ref={box} className="iam-offer" data-prompt={prompt.key}>
      <header>
        <div className="offer-line">
          <span className="offer-mark"><Ico d={ICONS.sparkle} size={17} /> PREMIUM</span>
          <button className="offer-close" type="button" disabled={saving} aria-label="Fermer cette suggestion"
            onClick={() => { note(prompt.key, "dismiss"); setPrompt(null); }}><Ico d="M6 6l12 12M18 6 6 18" size={18} /></button>
        </div>
        <h2>{prompt.text}</h2>
        {sample && <p>{sample.detail}</p>}
      </header>
      <div className="offer-body">
        {sample && <>
          <div role="group" aria-label="Explorer l’exemple" className="offer-tabs">
            {sample.tabs.map((label,i) => <button type="button" key={label} aria-pressed={tab === i} onClick={() => select(i)}>{label}</button>)}
          </div>
          <p className="offer-example">Exemple fictif · {sample.tabs[tab]}</p>
          <div aria-live="polite" aria-atomic="true">
            {sample.rows[tab].map(([label,value]) => <div className="offer-row" key={label}><span>{label}</span><b>{value}</b></div>)}
          </div>
        </>}
        <Link className="offer-link" href={upgradeHref(prompt.wanted, prompt.back)} onClick={() => note(prompt.key, "click")}>Voir Premium <span aria-hidden>→</span></Link>
        {error && <p role="alert">Je n’ai pas pu confirmer ton choix. Réessaie ou modifie tes préférences dans Compte.</p>}
        <button className="offer-stop" type="button" disabled={saving} onClick={() => never(prompt.key)}>{saving ? "Enregistrement…" : "Ne plus me proposer"}</button>
      </div>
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
