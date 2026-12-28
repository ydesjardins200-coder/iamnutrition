"use client";

import Image from "next/image";
import Link from "next/link";
import { useState, type ReactNode } from "react";
import { compute, exerciseKcal, feetInchesToCm, lbToKg } from "@/lib/engine";
import { MacroOrbit } from "../hero/MacroOrbit";
import { nf0 } from "../hero/shared";
import { ExerciseScreen, HabitsScreen, PlanScreen, ProgressScreen } from "../phone/PocketScreens";
import { JournalDemo } from "./JournalDemo";
import lake from "@/assets/heroes/fonc-suivi.jpg";
import "./features-v5.css";

const profile = { age: 34, sex: "F", weightKg: lbToKg(140), heightCm: feetInchesToCm(5, 6), activityLevel: "Active" } as const;
const links = [
  ["journal", "Journal", "M4 3h13a2 2 0 0 1 2 2v16H4zM8 3v18m4-13h4m-4 4h3"],
  ["plans", "Menus", "M3 6h18v15H3zM7 3v5m10-5v5M3 11h18m-13 5h3"],
  ["exercice", "Exercice", "m3 14 7 7m4-18 7 7M2 18l4 4M18 2l4 4M7 17 17 7"],
  ["suivi", "Progrès", "M3 4v16h18M6 15l5-6 4 3 6-8"],
  ["nutrition", "Calculateur", "M5 3h14v18H5zM9 8h6m-6 5h1m4 0h1m-6 4h1m4 0h1"],
];

function Run() {
  const [minutes, setMinutes] = useState(30);
  const kcal = exerciseKcal(profile.weightKg, [{ activityCode: "run_10_12kmh", minutesPerDay: minutes }]);
  return (
    <div className="fv-run" role="group" aria-label="Simuler une course">
      <div className="fv-line">
        <svg width="27" height="27" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" aria-hidden>
          <circle cx="15" cy="4" r="2"/><path d="m4 12 2-4 5-1 4 5h5M11 8l-2 6 5 2-1 6M9 14l-3 5H2"/>
        </svg>
        Course <small>Exemple · 140 lb</small>
      </div>
      <div className="fv-line">
        <button aria-label="Retirer 5 minutes" disabled={minutes <= 5} onClick={() => setMinutes(minutes - 5)}>−</button>
        <output>{minutes} min</output>
        <button aria-label="Ajouter 5 minutes" disabled={minutes >= 90} onClick={() => setMinutes(minutes + 5)}>+</button>
        <strong aria-live="polite"><span key={minutes}>{nf0.format(kcal)}</span> kcal</strong>
      </div>
      <div className="fv-track"><div style={{ width: (minutes / 90) * 100 + "%" }} /></div>
    </div>
  );
}

function Story({ index, name, title, children, demo, photo, hint }: {
  index: number; name: string; title: ReactNode; children: ReactNode;
  demo: ReactNode; photo: string | typeof lake; hint: string;
}) {
  return (
    <section className="fv-story" id={links[index][0]}>
      <div className="fv-copy">
        <div className="fv-label">0{index + 1}　/　{name}</div>
        <h2>{title}</h2>
        {children}
      </div>
      <div className="fv-scene">
        <Image src={photo} alt="" fill unoptimized={typeof photo === "string"} sizes="(max-width: 800px) 100vw, 45vw" className="fv-back" />
        <div className="fv-phone">{demo}</div>
        <div className="fv-hint">{hint}</div>
      </div>
    </section>
  );
}

function Needs() {
  const [goal, setGoal] = useState<"Lose" | "Maintain" | "Gain">("Maintain");
  const result = compute({ ...profile, goal });
  return (
    <section id="nutrition" className="fv-needs">
      <div className="fv-copy">
        <div className="fv-label">05　/　Calcul nutritionnel</div>
        <h2>Et pour <em>toi?</em></h2>
        <p>Teste différents objectifs avec le même profil. Puis entre tes propres données dans le calculateur pour estimer tes besoins en énergie, en protéines, en glucides, en lipides, en eau et en fibres.</p>
        <Link className="fv-btn" href="/calculateur">Calculer mes besoins <span>→</span></Link>
        <small>Gratuit · Sans compte · 2 minutes</small>
      </div>
      <div className="fv-result">
        <b>Exemple de besoins quotidiens</b>
        <p>Femme active · 34 ans · 140 lb · 5 pi 6 po</p>
        <div className="fv-switch" role="group" aria-label="Objectif du profil fictif">
          {(["Lose", "Maintain", "Gain"] as const).map((g, i) =>
            <button key={g} aria-pressed={g === goal} onClick={() => setGoal(g)}>{["Perdre", "Maintenir", "Gagner"][i]}</button>)}
        </div>
        <div className="fv-stats" aria-live="polite">
          <MacroOrbit kcal={result.targetKcal} proteinG={result.proteinRefG} carbG={result.carbG.mid} fatG={result.fatG.mid} size={130} caption="kcal" />
          <div>
            {[["Protéines", result.proteinRefG], ["Glucides", result.carbG.mid], ["Lipides", result.fatG.mid]].map(([label, g]) =>
              <div key={label}>{label} <b>{nf0.format(Number(g))} g</b></div>)}
          </div>
        </div>
      </div>
    </section>
  );
}

export function FeaturesPage() {
  const [habits, setHabits] = useState(true);
  return (
    <div className="fv">
      <section className="fv-hero">
        <Image src="/v5/trail.webp" alt="" fill priority unoptimized className="fv-cover" />
        <div className="fv-intro">
          <div className="fv-label">Les fonctionnalités</div>
          <h1>Tes repas.<br />Tes sorties.<br /><em>Ton rythme.</em></h1>
          <p>Du premier café à ta course du soir, garde tes repas, tes activités et tes progrès dans une seule appli.</p>
          <div className="fv-actions">
            <a className="fv-btn" href="#journal">Essayer le journal <span>↓</span></a>
            <Link className="fv-link" href="/calculateur">Calculer mes besoins →</Link>
          </div>
        </div>
        <Run />
      </section>
      <nav aria-label="Fonctionnalités" className="fv-nav">
        {links.map(([id, label, d]) => <a key={id} href={"#" + id}>
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={d} /></svg>{label}
        </a>)}
      </nav>
      <Story index={0} name="Journal alimentaire" title={<>Qu’est-ce qu’on<br /> <em>mange ce midi?</em></>}
        photo="/v5/p0.webp" demo={<JournalDemo />} hint="Cherche « poulet » et touche le +">
        <p>Ajoute un aliment à ton dîner et regarde les calories et les macros changer. Essaie avec le saumon et le quinoa déjà dans ton assiette.</p>
        <ul><li>Plus de 1 100 aliments de Santé Canada dans l’appli</li><li>Scan de codes-barres et recettes maison</li><li>Copie d’un repas ou de la journée d’hier</li></ul>
        <Link className="fv-link" href="/inscription">Créer mon compte gratuit →</Link>
      </Story>
      <Story index={1} name="Plans de repas · Premium" title={<>Du menu<br /> <em>au panier.</em></>}
        photo="/v5/p5.webp" demo={<PlanScreen />} hint="Choisis un jour ou coche ton épicerie">
        <p>Prépare tes soupers de la semaine à partir d’un plan adapté à tes cibles. À l’épicerie, coche les ingrédients à mesure que tu remplis ton panier.</p>
        <ul><li>Plans types de l’équipe I AM NUTRITION</li><li>Vue par jour et par semaine</li><li>Liste d’épicerie générée à partir du menu</li></ul>
        <Link className="fv-link" href="/tarifs">Découvrir Premium →</Link>
      </Story>
      <Story index={2} name="Entraînement" title={<>Une marche,<br /> <em>ça compte aussi.</em></>}
        photo="/v5/p1.webp" demo={<ExerciseScreen />} hint="Touche une activité pour ajouter 15 min">
        <p>Ajoute une marche, une sortie à vélo ou une séance de musculation. Tu vois la durée totale et la dépense énergétique estimée de ta journée.</p>
        <ul><li>Exercices expliqués par groupe musculaire</li><li>Plan d’entraînement de la semaine</li><li>Programmes guidés avec Premium</li></ul>
        <Link className="fv-link" href="/inscription">Commencer gratuitement →</Link>
      </Story>
      <Story index={3} name="Suivi et progrès" title={<>Un jour à la fois.<br /> <em>À ta façon.</em></>}
        photo={lake} demo={<><div hidden={!habits}><HabitsScreen /></div><div hidden={habits}><ProgressScreen /></div></>}
        hint={habits ? "Coche une habitude dans le téléphone" : "Compare les 4 et 12 dernières semaines"}>
        <p>Suis ton sommeil, tes pas ou ta consommation d’eau. Pour voir comment ton poids évolue, passe à la courbe des dernières semaines.</p>
        <div className="fv-switch" role="group" aria-label="Vue du suivi">
          <button aria-pressed={habits} onClick={() => setHabits(true)}>Habitudes</button>
          <button aria-pressed={!habits} onClick={() => setHabits(false)}>Poids</button>
        </div>
        <small>Les démos utilisent des données fictives. Rien n’est enregistré.</small>
      </Story>
      <div id="plus" className="fv-more">
        <details><summary>Quelles fonctionnalités sont à venir?</summary>
          <p>Les favoris, la communauté et les connexions avec Garmin, Fitbit, Strava et Oura sont en projet.</p>
        </details>
        <Link className="fv-link" href="/tarifs">Comparer les forfaits →</Link>
      </div>
      <Needs />
    </div>
  );
}
