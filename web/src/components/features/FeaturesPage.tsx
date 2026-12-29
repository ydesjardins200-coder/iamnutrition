"use client";

import Image from "next/image";
import Link from "next/link";
import { useState, useEffect, useRef, type ReactNode } from "react";
import { compute, exerciseKcal, feetInchesToCm, lbToKg } from "@/lib/engine";
import { MacroOrbit } from "../hero/MacroOrbit";
import { nf0 } from "../hero/shared";
import { ACTS, GROCERY, HABITS, ExerciseScreen, HabitsScreen, PlanScreen, ProgressScreen } from "../phone/PocketScreens";
import { FOODS, JournalDemo } from "./JournalDemo";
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

function Run({ minutes, setMinutes }: { minutes: number; setMinutes: (n: number) => void }) {
  const kcal = exerciseKcal(profile.weightKg, [{ activityCode: "run_10_12kmh", minutesPerDay: minutes }]);
  return (
    <div className="fv-run" role="group" aria-label="Simuler une course">
      <div className="fv-line">
        <svg width="27" height="27" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" aria-hidden>
          <circle cx="15" cy="4" r="2"/><path d="m4 12 2-4 5-1 4 5h5M11 8l-2 6 5 2-1 6M9 14l-3 5H2"/>
        </svg>
        Course <small>Exemple · 140 lb · 10–12 km/h</small>
      </div>
      <div className="fv-line">
        <button aria-label="Retirer 5 minutes" disabled={minutes <= 0} onClick={() => setMinutes(minutes - 5)}>−</button>
        <output>{minutes} min</output>
        <button aria-label="Ajouter 5 minutes" disabled={minutes >= 90} onClick={() => setMinutes(minutes + 5)}>+</button>
        <strong aria-live="polite"><span key={minutes}>{nf0.format(kcal)}</span> kcal</strong>
      </div>
      <div className="fv-track"><div style={{ width: (minutes / 90) * 100 + "%" }} /></div>
    </div>
  );
}

type ChapterProps = {
  index: number; name: string; title: ReactNode; children: ReactNode;
  demo: ReactNode; photo: string | typeof lake; hint: string; active: number;
};

function Chapter({ index, name, title, children, demo, photo, hint, active }: ChapterProps) {
  const [id] = links[index];
  return (
    <section className="fv-story" data-current={active === index} style={{ gridRow: index + 1 }}>
      <div className="fv-copy" id={id} style={{ gridRow: index + 1 }}>
        <div className="fv-label">0{index + 1}　/　{name}</div>
        <h2>{title}</h2>
        {children}
      </div>
      <div className="fv-scene" aria-label={name} role="group">
        <Image src={photo} alt="" fill unoptimized={typeof photo === "string"} sizes="(max-width: 900px) 100vw, 45vw" className="fv-back" />
        <div className="fv-phone">{demo}</div>
        <div className="fv-hint">{hint}</div>
      </div>
    </section>
  );
}

// Keep each screen mounted so the search and chart range survive a round trip.
function useChapter(cycle: number) {
  const root = useRef<HTMLDivElement>(null);
  const [current, setCurrent] = useState(0);
  useEffect(() => {
    const boxes = Array.from(root.current?.querySelectorAll<HTMLElement>(".fv-copy") ?? []);
    let frame = 0;
    function read() {
      frame = 0;
      const center = innerHeight * .5 + 35;
      const distances = boxes.map(el => {
        const r = el.getBoundingClientRect();
        return Math.abs((r.top + r.bottom) / 2 - center);
      });
      setCurrent(distances.indexOf(Math.min(...distances)));
    }
    function schedule() { if (!frame) frame = requestAnimationFrame(read); }
    read();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
    };
  }, [cycle]);
  return { root, current };
}

function Needs() {
  const [goal, setGoal] = useState<"Lose" | "Maintain" | "Gain">("Maintain");
  const result = compute({ ...profile, goal });
  return (
    <section id="nutrition" className="fv-needs">
      <div className="fv-copy">
        <div className="fv-label">Ton profil</div>
        <h2>Et pour <em>toi?</em></h2>
        <p>Compare les objectifs sur ce profil fictif. Pour obtenir tes propres repères, entre tes données dans le calculateur.</p>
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
  const [meal, setMeal] = useState([FOODS[0], FOODS[1]]);
  const [mins, setMins] = useState<Record<string, number>>({ run_10_12kmh: 30 });
  const [day, setDay] = useState(0);
  const [view, setView] = useState<"week" | "grocery">("week");
  const [done, setDone] = useState(new Set<string>());
  const [on, setOn] = useState(HABITS.map(() => false));
  const count = on.filter(Boolean).length;
  const minutes = mins.run_10_12kmh ?? 0;
  const duration = Object.values(mins).reduce((sum, n) => sum + n, 0);
  const burned = exerciseKcal(profile.weightKg, Object.entries(mins).map(([activityCode, minutesPerDay]) => ({ activityCode, minutesPerDay })));
  const energy = meal.reduce((sum, item) => sum + item.k, 0);
  const protein = meal.reduce((sum, item) => sum + item.p, 0);
  const [cycle, setCycle] = useState(0);
  const { root, current } = useChapter(cycle);
  function reset() {
    setMeal([FOODS[0], FOODS[1]]);
    setMins({ run_10_12kmh: 30 });
    setDay(0); setView("week"); setDone(new Set());
    setOn(HABITS.map(() => false)); setHabits(true);
    setCycle(c => c + 1);
  }
  return (
    <div className="fv">
      <section className="fv-hero">
        <Image src="/v5/trail.webp" alt="" fill priority unoptimized className="fv-cover" />
        <div className="fv-intro">
          <div className="fv-label">Les fonctionnalités</div>
          <h1>Tes repas.<br />Tes sorties.<br /><em>Ton rythme.</em></h1>
          <p>Choisis la durée de ta course, compose ton dîner et découvre ton bilan. Essaie l’appli sans créer de compte.</p>
          <div className="fv-actions">
            <a className="fv-btn" href="#journal">Essayer le journal <span>↓</span></a>
            <Link className="fv-link" href="/calculateur">Calculer mes besoins →</Link>
          </div>
        </div>
        <Run minutes={minutes} setMinutes={n => setMins({ ...mins, run_10_12kmh: n })} />
      </section>
      <nav aria-label="Fonctionnalités" className="fv-nav">
        {links.map(([id, label, d]) => <a key={id} href={"#" + id}>
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={d} /></svg>{label}
        </a>)}
      </nav>
      <div ref={root} className="fv-tour" key={"tour" + cycle}>
        <Chapter active={current} index={0} name="Journal alimentaire" title={<>Ton dîner,<br /><em>à ta façon.</em></>}
          photo="/v5/p0.webp" demo={<JournalDemo meal={meal} setMeal={setMeal} />} hint="Cherche un aliment ou touche le +">
          <p>Ajoute un accompagnement à ton saumon et ton quinoa. Les calories et les protéines se mettent à jour à chaque ajout.</p>
          <div className="fv-chips" aria-label="Accompagnements" role="group">
            {[[2, "Brocoli"], [7, "Bleuets"], [5, "Yogourt grec"]].map(([i, label]) => {
              const item = FOODS[Number(i)];
              const selected = meal.includes(item);
              return <button key={label} aria-pressed={selected} onClick={() => setMeal(selected ? meal.filter(f => f !== item) : [...meal, item])}>
                {selected ? "✓" : "+"} {label}</button>;
            })}
          </div>
          <div className="fv-live" aria-live="polite"><strong key={energy}>{energy} kcal</strong> {protein} g de protéines</div>
          <small>Dans l’appli, tu peux aussi scanner un code-barres, créer tes recettes et consulter plus de 1 100 aliments de Santé Canada.</small>
        </Chapter>
        <Chapter active={current} index={1} name="Plans de repas · Premium" title={<>Ta semaine<br /><em>dans ton panier.</em></>}
          photo="/v5/p5.webp" demo={<PlanScreen demo={{ day, setDay, done, setDone, view, setView }} />} hint="Passe du menu à ta liste d’épicerie">
          <p>Explore les repas de la semaine ou coche les ingrédients déjà dans ton frigo. Dans l’appli, ton plan tient compte de tes cibles.</p>
          <div className="fv-menu">
            {["Saumon et quinoa", "Poulet et patate douce", "Sauté de tofu"].map((title, i) =>
              <button key={title} aria-pressed={view === "week" && day === i} onClick={() => { setView("week"); setDay(i); }}>
                <Image width={130} height={130} alt="" unoptimized src={"/v5/" + ["b0","b1","m3"][i] + ".webp"}/>
                <b>{["Lun.", "Mar.", "Mer."][i]}</b>{title}
              </button>)}
          </div>
          <button className="fv-link" onClick={() => setView(view === "week" ? "grocery" : "week")}>{view === "week" ? "Ouvrir l’épicerie" : "Revoir le menu"} · {done.size}/{GROCERY.length} →</button>
        </Chapter>
        <Chapter active={current} index={2} name="Entraînement" title={<>Chaque minute<br /><em>compte.</em></>}
          photo="/v5/p1.webp" demo={<ExerciseScreen demo={{ mins, setMins }} />} hint="Ajoute une activité dans le téléphone">
          <p>{minutes ? "Ta course de " + minutes + " minutes est déjà au journal." : "Commence par une marche ou une sortie à vélo."} Combine les activités et vois comment la dépense estimée évolue pour ce profil de 140 lb.</p>
          <div className="fv-activities">
            {ACTS.map(a => {
              const n = mins[a.code] ?? 0;
              const max = a.code === "run_10_12kmh" ? 90 : 120;
              return <div key={a.code}><span>{a.label}</span><i><i style={{ width: n / max * 100 + "%", background: a.color }}/></i>
                <button aria-label={a.label + " moins cinq minutes"} disabled={!n} onClick={() => setMins({ ...mins, [a.code]: Math.max(0, n - 5) })}>−</button>
                <b>{n} min</b>
                <button aria-label={a.label + " plus cinq minutes"} disabled={n >= max} onClick={() => setMins({ ...mins, [a.code]: n + 5 })}>+</button>
              </div>;
            })}
          </div>
          <div className="fv-live" aria-live="polite"><strong key={duration}>{duration} min</strong> ≈ {nf0.format(burned)} kcal</div>
          <small>Explore les exercices par groupe musculaire ou suis un programme guidé avec Premium.</small>
        </Chapter>
        <Chapter active={current} index={3} name="Suivi et progrès" title={<>Un petit geste<br /><em>à la fois.</em></>}
          photo={lake} demo={<><div hidden={!habits}><HabitsScreen demo={{ on, setOn }} /></div><div hidden={habits}><ProgressScreen /></div></>}
          hint={habits ? "Coche tes habitudes de la journée" : "Compare les 4 et 12 dernières semaines"}>
          <p>Choisis une habitude à suivre, puis explore un exemple de courbe de poids sur plusieurs semaines.</p>
          <div className="fv-switch" role="group" aria-label="Vue du suivi">
            <button aria-pressed={habits} onClick={() => setHabits(true)}>Habitudes</button>
            <button aria-pressed={!habits} onClick={() => setHabits(false)}>Poids</button>
          </div>
          {habits ? <div className="fv-checks">{HABITS.map((label, i) => <button key={label} aria-pressed={on[i]} onClick={() => setOn(on.map((v,j) => j === i ? !v : v))}><span>{on[i] ? "✓" : ""}</span>{label}</button>)}</div> :
            <p>Le graphique présente des données fictives. Change la période ou passe aux calories dans le téléphone.</p>}
          <a href="#bilan" className="fv-link">Voir mon bilan ↓</a>
        </Chapter>
      </div>
      <section id="bilan" className="fv-recap">
        <div className="fv-label">05　/　Ton bilan de démonstration</div>
        <h2>Ta journée, <em>en un coup d’œil.</em></h2>
        <div className="fv-receipt">
          <a href="#journal">Ton dîner <b>{energy} kcal</b>{meal.length} aliment{meal.length > 1 ? "s" : ""} · {protein} g de protéines</a>
          <a href="#plans">Ton épicerie <b>{done.size} / {GROCERY.length}</b>Ingrédients cochés</a>
          <a href="#exercice">Tes activités <b>{duration} min</b>≈ {nf0.format(burned)} kcal dépensées</a>
          <a href="#suivi">Tes habitudes <b>{count} / {HABITS.length}</b>Gestes accomplis</a>
        </div>
        <p>{count === HABITS.length ? "Tu as coché les cinq habitudes de la démo." : "Tu peux modifier chaque résultat en le sélectionnant."} Ces exemples restent ici. Crée un compte pour commencer ton propre journal.</p>
        <div className="fv-actions">
          <Link className="fv-btn" href="/inscription">Créer mon compte gratuit <span>→</span></Link>
          <button className="fv-link" onClick={reset}>Réinitialiser la démo</button>
        </div>
      </section>
      <div id="plus" className="fv-more">
        <details><summary>Quelles fonctionnalités sont à venir?</summary>
          <p>Les favoris, la communauté et les connexions avec Garmin, Fitbit, Strava et Oura sont en projet.</p>
        </details>
        <Link className="fv-link" href="/tarifs">Comparer les forfaits →</Link>
      </div>
      <Needs key={cycle} />
    </div>
  );
}
