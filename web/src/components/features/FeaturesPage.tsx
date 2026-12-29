"use client";

import { MuscleExplorer } from "./MuscleExplorer";
import Image from "next/image";
import Link from "next/link";
import { useState, useEffect, type ReactNode } from "react";
import { compute, exerciseKcal, feetInchesToCm, lbToKg } from "@/lib/engine";
import { MacroOrbit } from "../hero/MacroOrbit";
import { readDemoGoal } from "@/lib/demoGoal";
import { chooseCalculatorGoal } from "@/lib/carry";
import type { Goal } from "@/lib/api";
import { nf0, useTween } from "../hero/shared";
import { ACTS, GROCERY, HABITS, ExerciseScreen, HabitsScreen, PlanScreen, ProgressScreen } from "../phone/PocketScreens";
import { FOODS, JournalDemo } from "./JournalDemo";
import lake from "@/assets/heroes/fonc-suivi.jpg";
import "./features-v5.css";

const profile = { age: 34, sex: "F", weightKg: lbToKg(140), heightCm: feetInchesToCm(5, 6), activityLevel: "Active" } as const;
const ids = ["journal", "plans", "exercice", "suivi"];

const goals = ["Lose","Maintain","Gain"] as const;
const dishes = [
  { title: "Saumon et quinoa", items: [0,1], image: "b0-s" },
  { title: "Poulet et riz brun", items: [3,4], image: "b1-s" },
  { title: "Poulet, riz et œuf", items: [3,4,10], image: "m1" },
];

function Run({ minutes, setMinutes }: { minutes: number; setMinutes: (n: number) => void }) {
  const kcal = exerciseKcal(profile.weightKg, [{ activityCode: "run_10_12kmh", minutesPerDay: minutes }]);
  const tween = useTween(kcal, 450);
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
        <strong aria-live="polite"><span aria-hidden>{nf0.format(tween)}</span><span className="sr-only">{nf0.format(kcal)}</span> kcal</strong>
      </div>
      <svg className="v7-route" viewBox="0 0 340 49" aria-hidden="true">
        <defs><path id="v7-trail" pathLength="100" d="M6 38C46 38 39 16 70 22S100 44 126 32S147 1 181 12S206 41 232 35S253 18 280 23S311 4 334 8"/></defs>
        <use href="#v7-trail" stroke="#ffffff55" strokeDasharray="1 2" />
        <use href="#v7-trail" stroke="#d2f69f" strokeDasharray="100" strokeDashoffset={100 - minutes / 90 * 100} />
        <circle cx="6" cy="38" r="4" fill="#d2f69f" />
        <circle cx="334" cy="8" r="4" fill="white" />
      </svg>
    </div>
  );
}

type ChapterProps = {
  index: number; name: string; title: ReactNode; children: ReactNode;
  demo: ReactNode; photo: string | typeof lake; hint: string; badge: string;
};

function Chapter({ index, name, title, children, demo, photo, hint, badge }: ChapterProps) {
  const id = ids[index];
  return (
    <section className="fv-story">
      <div className="fv-copy" id={id}>
        <div className="v7-kicker"><div className="fv-label">{name}</div></div>
        <h2>{title}</h2>
        {children}
      </div>
      <div className="fv-scene" aria-label={name} role="group">
        <Image src={photo} alt="" fill unoptimized={typeof photo === "string"} sizes="(max-width: 900px) 100vw, 45vw" className="fv-back" />
        <div className="fv-phone">{demo}</div>
        <div aria-hidden="true" className="v7-float"><i/><b key={badge}>{badge}</b></div>
        <div className="fv-hint">{hint}</div>
      </div>
    </section>
  );
}

function Needs({ initial }: { initial: Goal | null }) {
  const [goal, setGoal] = useState<Goal>(initial ?? "Maintain");
  const [edited, setEdited] = useState(false);
  const result = compute({ ...profile, weightKg: lbToKg(160), goal });
  return (
    <section id="nutrition" className="fv-needs">
      <div className="fv-copy">
        <div className="fv-label">Ton profil</div>
        <h2>Et pour <em>toi?</em></h2>
        <p>Compare les objectifs sur ce profil fictif. Pour obtenir tes propres repères, entre tes données dans le calculateur.</p>
        <Link className="fv-btn" href="/calculateur" onNavigate={() => { if (initial || edited) chooseCalculatorGoal(goal); }}>Calculer mes besoins <span>→</span></Link>
        <small>Gratuit · Sans compte · 2 minutes</small>
      </div>
      <div className="fv-result">
        <b>Exemple de besoins quotidiens</b>
        <p>Femme active · 34 ans · 160 lb · 5 pi 6 po</p>
        <div className="fv-switch" role="group" aria-label="Objectif du profil fictif">
          {(["Lose", "Maintain", "Gain"] as const).map((g, i) =>
            <button key={g} aria-pressed={g === goal} onClick={() => { setGoal(g); setEdited(true); }}>{["Perdre", "Maintenir", "Prendre de la masse"][i]}</button>)}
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

const days = ["Lundi","Mardi","Mercredi","Jeudi","Vendredi","Samedi","Dimanche"];


function Week({ duration, selected, setSelected }: { duration: number; selected: number[]; setSelected: (value: number[]) => void }) {

  const total = duration * selected.length;
  return <>
    <section className="fv-needs move-week" id="semaine">
      <div className="fv-copy">
        <div className="fv-label">Ta routine</div>
        <h2>Et si tu répétais <em>cette séance?</em></h2>
        <p>Choisis tes journées. Chaque barre reprend les {duration} minutes de ta séance d’essai.</p>
        <a className="fv-link" href="#exercice">Modifier la séance ↑</a>
      </div>
      <div className="fv-result">
        <div className="fv-label">Simulation sur 7 jours</div>
        <div className="week-bars">{days.map((day,i) => {
          const on = selected.includes(i);
          return <button key={day} aria-label={day} aria-pressed={on} onClick={() => setSelected(on ? selected.filter(d => d !== i) : [...selected,i])}>
            <b>{on ? duration : "–"}</b><i style={{height: on ? Math.max(5,150*duration/(duration+60)) : 5}}/>{day.slice(0,3)}
          </button>;
        })}</div>
        <strong aria-live="polite">{total} min · {selected.length} jour{selected.length > 1 ? "s" : ""} par semaine</strong>
      </div>
    </section>
    <MuscleExplorer days={selected} />
  </>;
}

export function FeaturesPage({page}: {page: "nutrition" | "exercice"}) {
  const [selectedDays, setSelectedDays] = useState([0,2,5]);
  const [picked, setPicked] = useState<Goal | null>(null);
  const [base, setBase] = useState(0);
  const [habits, setHabits] = useState(true);
  const [meal, setMeal] = useState([FOODS[0], FOODS[1]]);
  const [mins, setMins] = useState<Record<string, number>>({ run_10_12kmh: 30 });
  const [day, setDay] = useState(0);
  const [view, setView] = useState<"week" | "grocery">("week");
  const [done, setDone] = useState(new Set<string>());
  const [on, setOn] = useState(HABITS.map(() => false));
  useEffect(() => {
    const stored = readDemoGoal();
    if (!stored) return;
    const i = goals.indexOf(stored);
    setPicked(stored);
    setDay(i);
    setBase(i);
    setMeal(dishes[i].items.map(n => FOODS[n]));
  }, []);
  const count = on.filter(Boolean).length;
  const minutes = mins.run_10_12kmh ?? 0;
  const duration = Object.values(mins).reduce((sum, n) => sum + n, 0);
  const burned = exerciseKcal(profile.weightKg, Object.entries(mins).map(([activityCode, minutesPerDay]) => ({ activityCode, minutesPerDay })));
  const energy = meal.reduce((sum, item) => sum + item.k, 0);
  const protein = meal.reduce((sum, item) => sum + item.p, 0);
  const chapters = [
<Chapter key="0" index={0} badge={energy + " kcal"} name="Journal alimentaire" title={<>Ton dîner,<br /><em>à ta façon.</em></>}
          photo="/v7/plate.webp" demo={<JournalDemo meal={meal} setMeal={setMeal} />} hint="Cherche un aliment ou touche le +">
          <p>Ajoute un accompagnement. Les calories et les protéines se mettent à jour dans ton journal.</p>
          <div className="v7-meal">
            {meal.includes(FOODS[dishes[base].items[0]]) && <Image unoptimized key={base} src={"/v5/" + dishes[base].image + ".webp"} alt="" width={88} height={88}/>}
            <div><b>{meal.length ? "Dans ton assiette" : "Choisis un aliment pour commencer"}</b>
              <div aria-live="polite">{Array.from(new Set(meal)).map(item => {
                const qty = meal.filter(f => f === item).length;
                return <span key={item.n}>{qty > 1 ? qty + " × " : ""}{item.n.split(",")[0]}</span>;
              })}</div>
            </div>
          </div>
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
        </Chapter>,
<Chapter key="1" index={1} badge={view === "week" ? ["Lundi","Mardi","Mercredi","Jeudi","Vendredi","Samedi","Dimanche"][day] : done.size + " / " + GROCERY.length} name="Plans de repas · Premium" title={<>Ta semaine<br /><em>dans ton panier.</em></>}
          photo="/v7/basket.webp" demo={<PlanScreen demo={{ day, setDay, done, setDone, view, setView }} />} hint="Passe du menu à ta liste d’épicerie">
          <p>Explore les repas de la semaine ou coche les ingrédients déjà dans ton frigo. Avec Premium, compose ton menu ou pars d’un plan type ajusté à tes cibles.</p>
          <div className="fv-menu" aria-label="Suggestions de soupers" role="group">
            {["Saumon et quinoa", "Poulet et patate douce", "Sauté de tofu"].map((title, i) =>
              <button key={title} aria-pressed={view === "week" && day === i} onClick={() => { setView("week"); setDay(i); }}>
                <Image width={130} height={130} alt="" unoptimized src={"/v5/" + ["b0-s","b1-s","m3"][i] + ".webp"}/>
                <b>{["Lun.", "Mar.", "Mer."][i]}</b>{title}
              </button>)}
          </div>
          <button className="fv-link" onClick={() => setView(view === "week" ? "grocery" : "week")}>{view === "week" ? "Ouvrir l’épicerie" : "Revoir le menu"} · {done.size}/{GROCERY.length} →</button>
          {view === "grocery" && <div className="v7-basket" aria-live="polite">
            {done.size ? Array.from(done).map(g => <span key={g}>✓ {g}</span>) : "Coche un ingrédient dans le téléphone."}
          </div>}
        </Chapter>,
<Chapter key="2" index={2} badge={duration + " min"} name="Entraînement" title={<>Ta séance,<br /><em>à la carte.</em></>}
          photo="/v7/run.webp" demo={<ExerciseScreen demo={{ mins, setMins }} />} hint="Ajoute une activité dans le téléphone">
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
          <small>Explore les exercices par groupe musculaire. Tu peux créer ton propre plan d’entraînement gratuitement.</small>
        </Chapter>,
<Chapter key="3" index={3} badge={habits ? count + " / " + on.length : "Tendance"} name="Suivi et progrès" title={<>Un petit geste<br /><em>à la fois.</em></>}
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
  ];
  const sport = page === "exercice";
  return <div className={"fv pillar " + page}>
    <section className="fv-hero">
      <Image src={sport ? "/v5/trail.webp" : "/v7/morning.webp"} alt="" fill priority sizes="100vw" className="fv-cover" />
      <div className="fv-intro">
        <div className="fv-label">{sport ? "Exercice" : "Nutrition"} · I AM</div>
        <h1>{sport ? <>Chaque minute<br/><em>compte.</em></> : <>Bien manger,<br/><em>à ton goût.</em></>}</h1>
        <p>{sport ? "Une marche après le souper ou une course en forêt? Ajoute tes activités et vois ce que ça donne sur une semaine." : "Découvre tes besoins, compose ton assiette et prépare ta liste d’épicerie pour la semaine."}</p>
        <div className="fv-actions">
          <a className="fv-btn" href={sport ? "#exercice" : "#journal"}>{sport ? "Créer ma séance" : "Essayer le journal"} <span>↓</span></a>
          <a className="fv-link" href={sport ? "#semaine" : "#nutrition"}>{sport ? "Simuler ma semaine" : "Explorer mes besoins"}</a>
        </div>
      </div>
      {sport ? <Run minutes={minutes} setMinutes={n => setMins({ ...mins, run_10_12kmh: n })} /> :
        <div className="morning-note"><div className="fv-label">Au déjeuner</div><b>Yogourt grec et bleuets</b>
        <span>{FOODS[5].s} · {FOODS[7].s}</span></div>}
    </section>
    <div className="pillar-scenes">
      {sport ? <>{chapters[2]}<Week duration={duration} selected={selectedDays} setSelected={setSelectedDays}/></> : <>{chapters[0]}{chapters[1]}</>}
    </div>
    <div className="pillar-scenes">{chapters[3]}</div>
    {!sport && <Needs key={picked} initial={picked} />}
    {sport && <section className="fv-recap connections">
      <div>
        <div className="fv-label">Connexions à l’étude</div>
        <h2>Déjà sur <em>Strava?</em></h2>
        <p>On étudie comment relier I AM aux applis et aux montres, en commençant par Strava, pour que tu n’aies pas à entrer tes activités deux fois.</p>
        <small>Rien n’est offert pour l’instant. Tu peux déjà ajouter tes activités à la main.</small>
      </div>
      <div className="connect-map" aria-hidden="true">
        <svg viewBox="0 0 400 200" fill="none" stroke="currentColor" strokeWidth="2" strokeDasharray="5 6">
          <path d="M65 40 C160 40 135 100 200 100 S245 40 335 40 M65 160 C160 160 135 100 200 100 S245 160 335 160"/>
        </svg>
        {["Strava","Garmin","Fitbit","Oura"].map(app => <b key={app}>{app}</b>)}<strong>I AM</strong>
      </div>
    </section>}
    <section className="fv-recap finish" id="bilan">
      <div className="finish-photo">
        <Image src={sport ? "/v5/p1.webp" : "/v5/p5.webp"} alt="" fill unoptimized />
        <div className="finish-card">
          <div className="fv-label">{sport ? "Ta semaine" : "Ton dîner"} · Démo</div>
          <strong aria-live="polite">{sport ? duration * selectedDays.length + " min" : energy + " kcal"}</strong>
          {sport ? <div className="finish-days">{days.map((day,i) => <span key={day} data-on={selectedDays.includes(i) && duration > 0}>{day.slice(0,3)}</span>)}</div> :
            <div>{meal.length} portion{meal.length > 1 ? "s" : ""} · {protein} g de protéines</div>}
          <a href={sport ? "#semaine" : "#journal"} className="fv-link">{sport ? "Ajuster mes journées" : "Modifier mon assiette"} ↑</a>
        </div>
      </div>
      <div>
        <div className="fv-label">Ton journal gratuit</div>
        <h2>{sport ? <>Ça commence<br/>par <em>une sortie.</em></> : <>Ce soir, on<br/>mange <em>quoi?</em></>}</h2>
        <p>{sport ? "Note ta première marche, ta course ou ta séance de musculation. Au fil des semaines, tu verras tout le chemin parcouru." : "Note ce que tu as mangé aujourd’hui. Vois ce qu’il te reste en calories et en protéines pour choisir un souper qui te tente."}</p>
        <div className="fv-actions"><Link className="fv-btn" href="/inscription">{sport ? "Noter ma première activité" : "Créer mon journal alimentaire"} →</Link></div>
        <small>Tu commences avec un journal vide. La démo reste ici.</small>
        <Link className="fv-link" href="/tarifs">{sport ? "Comparer les forfaits" : "Comparer les forfaits pour les menus et l’épicerie"} →</Link>
      </div>
    </section>
    <div className="fv-more"><Link className="fv-link" href="/objectifs">Explorer mes objectifs et mes progrès →</Link><Link className="fv-link" href={sport ? "/nutrition" : "/exercice"}>{sport ? "Découvrir le journal alimentaire" : "Ajouter une activité physique"} →</Link></div>
  </div>;
}
