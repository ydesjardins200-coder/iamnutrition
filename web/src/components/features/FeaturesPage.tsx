"use client";

import Image from "next/image";
import Link from "next/link";
import { useState, useEffect, useRef, type ReactNode } from "react";
import { compute, exerciseKcal, feetInchesToCm, lbToKg } from "@/lib/engine";
import { MacroOrbit } from "../hero/MacroOrbit";
import { readDemoGoal, rememberDemoGoal } from "@/lib/demoGoal";
import { chooseCalculatorGoal } from "@/lib/carry";
import type { Goal } from "@/lib/api";
import { nf0, useTween } from "../hero/shared";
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

const goals = ["Lose","Maintain","Gain"] as const;
const labels = ["Perdre du poids", "Maintenir", "Prendre de la masse"];
const dishes = [
  { title: "Saumon et quinoa", items: [0,1], image: "b0" },
  { title: "Poulet et riz brun", items: [3,4], image: "b1" },
  { title: "Poulet, riz et œuf", items: [3,4,10], image: "m1" },
];

function Ring({ value, total }: { value: number; total: number }) {
  return <svg viewBox="0 0 44 44" width="44" height="44" className="v7-ring" aria-hidden="true">
    <circle cx="22" cy="22" r="18" opacity=".18" />
    <circle cx="22" cy="22" r="18" pathLength="100" strokeDasharray="100" strokeDashoffset={100 - 100 * value / total} strokeLinecap="round" />
  </svg>;
}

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
  demo: ReactNode; photo: string | typeof lake; hint: string; active: number; badge: string; progress: number;
};

function Chapter({ index, name, title, children, demo, photo, hint, active, badge, progress }: ChapterProps) {
  const [id] = links[index];
  return (
    <section className="fv-story" data-current={active === index}>
      <div className="fv-copy" id={id}>
        <div className="v7-kicker"><div className="fv-label">{progress >= 0 && "0" + (index + 1) + "　/　"}{name}</div>
          {progress >= 0 && <a href="#bilan" aria-label={"Voir le bilan, " + progress + " étapes sur 5"}><Ring value={progress} total={5}/><b>{progress}/5</b></a>}</div>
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

function Needs({ initial }: { initial: Goal | null }) {
  const [goal, setGoal] = useState<Goal>(initial ?? "Maintain");
  const [edited, setEdited] = useState(false);
  const result = compute({ ...profile, goal });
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
        <p>Femme active · 34 ans · 140 lb · 5 pi 6 po</p>
        <div className="fv-switch" role="group" aria-label="Objectif du profil fictif">
          {(["Lose", "Maintain", "Gain"] as const).map((g, i) =>
            <button key={g} aria-pressed={g === goal} onClick={() => { setGoal(g); setEdited(true); }}>{["Perdre", "Maintenir", "Gagner"][i]}</button>)}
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
const moves = [
  ["Jambes", "Squat", "Fente arrière", "Montée sur banc"],
  ["Dos", "Traction", "Tirage horizontal", "Tirage vertical"],
  ["Abdos", "Planche", "Planche latérale", "Relevé de genoux"],
  ["Pectoraux", "Pompe", "Développé couché", "Écarté avec haltères"],
];

function Week({ duration, selected, setSelected }: { duration: number; selected: number[]; setSelected: (value: number[]) => void }) {
  const [region, setRegion] = useState(0);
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
    <section className="fv-recap">
      <div className="fv-label">Musculation</div>
      <h2>Qu’est-ce qu’on <em>travaille?</em></h2>
      <p>Explore des exemples de mouvements par groupe musculaire.</p>
      <div className="fv-chips">{moves.map(([name],i) => <button key={name} aria-pressed={region === i} onClick={() => setRegion(i)}>{name}</button>)}</div>
      <div className="move-list" aria-live="polite">{moves[region].slice(1).map((name,i) => <div key={name}><small>0{i+1}</small>{name}</div>)}</div>
    </section>
  </>;
}

export function FeaturesPage({page}: {page?: "nutrition" | "exercice"}) {
  const [selectedDays, setSelectedDays] = useState([0,2,5]);
  const [picked, setPicked] = useState<Goal | null>(null);
  const [tried, setTried] = useState<number[]>([]);
  const index = picked ? goals.indexOf(picked) : 0;
  const dish = dishes[index];
  const [base, setBase] = useState(0);
  const progress = tried.length + Number(!!picked);
  function mark(step: number) {
    setTried(prev => prev.includes(step) ? prev : [...prev, step]);
  }
  function choose(goal: Goal) {
    const i = goals.indexOf(goal);
    setPicked(goal);
    rememberDemoGoal(goal);
    if (!tried.includes(1)) { setBase(i); setMeal(dishes[i].items.map(n => FOODS[n])); }
    if (!tried.includes(2)) setDay(i);
  }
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
  const [cycle, setCycle] = useState(0);
  const { root, current } = useChapter(cycle);
  function reset() {
    setBase(0); setPicked(null); rememberDemoGoal(null); setTried([]);
    setMeal([FOODS[0], FOODS[1]]);
    setMins({ run_10_12kmh: 30 });
    setDay(0); setView("week"); setDone(new Set());
    setOn(HABITS.map(() => false)); setHabits(true);
    setCycle(c => c + 1);
  }
  const chapters = [
<Chapter key="0" progress={page ? -1 : progress} active={page ? 0 : current} index={0} badge={energy + " kcal"} name="Journal alimentaire" title={<>Ton dîner,<br /><em>à ta façon.</em></>}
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
<Chapter key="1" progress={page ? -1 : progress} active={page ? 1 : current} index={1} badge={view === "week" ? ["Lundi","Mardi","Mercredi","Jeudi","Vendredi","Samedi","Dimanche"][day] : done.size + " / " + GROCERY.length} name="Plans de repas · Premium" title={<>Ta semaine<br /><em>dans ton panier.</em></>}
          photo="/v7/basket.webp" demo={<PlanScreen demo={{ day, setDay, done, setDone, view, setView }} />} hint="Passe du menu à ta liste d’épicerie">
          <p>Explore les repas de la semaine ou coche les ingrédients déjà dans ton frigo. Dans l’appli, ton plan tient compte de tes cibles.</p>
          <div className="fv-menu" aria-label="Suggestions de soupers" role="group">
            {["Saumon et quinoa", "Poulet et patate douce", "Sauté de tofu"].map((title, i) =>
              <button key={title} aria-pressed={view === "week" && day === i} onClick={() => { setView("week"); setDay(i); }}>
                <Image width={130} height={130} alt="" unoptimized src={"/v5/" + ["b0","b1","m3"][i] + ".webp"}/>
                <b>{["Lun.", "Mar.", "Mer."][i]}</b>{title}
              </button>)}
          </div>
          <button className="fv-link" onClick={() => setView(view === "week" ? "grocery" : "week")}>{view === "week" ? "Ouvrir l’épicerie" : "Revoir le menu"} · {done.size}/{GROCERY.length} →</button>
          {view === "grocery" && <div className="v7-basket" aria-live="polite">
            {done.size ? Array.from(done).map(g => <span key={g}>✓ {g}</span>) : "Coche un ingrédient dans le téléphone."}
          </div>}
        </Chapter>,
<Chapter key="2" progress={page ? -1 : progress} active={page ? 2 : current} index={2} badge={duration + " min"} name="Entraînement" title={page ? <>Ta séance,<br /><em>à la carte.</em></> : <>Chaque minute<br /><em>compte.</em></>}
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
          <small>Explore les exercices par groupe musculaire ou suis un programme guidé avec Premium.</small>
        </Chapter>,
<Chapter key="3" progress={page ? -1 : progress} active={page ? 3 : current} index={3} badge={habits ? count + " / " + on.length : "Tendance"} name="Suivi et progrès" title={<>Un petit geste<br /><em>à la fois.</em></>}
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
  if (page) {
    const sport = page === "exercice";
    return <div className={"fv pillar " + page}>
      <section className="fv-hero">
        <Image src={sport ? "/v5/trail.webp" : "/v7/morning.webp"} alt="" fill priority unoptimized className="fv-cover" />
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
          <div className="fv-label">Intégrations à venir</div>
          <h2>Déjà sur <em>Strava?</em></h2>
          <p>On prévoit de connecter I AM à Strava, Garmin, Fitbit et Oura pour que tu puisses retrouver tes activités dans ton journal sans les entrer deux fois.</p>
          <small>La synchronisation n’est pas encore disponible. Tu peux déjà ajouter tes activités à la main.</small>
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
          <Link className="fv-link" href="/tarifs">{sport ? "Comparer les forfaits pour les programmes guidés" : "Comparer les forfaits pour les menus et l’épicerie"} →</Link>
        </div>
      </section>
      <div className="fv-more"><Link className="fv-link" href={sport ? "/nutrition" : "/exercice"}>{sport ? "Découvrir le journal alimentaire" : "Ajouter une activité physique"} →</Link></div>
    </div>;
  }
  return (
    <div className="fv">
      <section className="fv-hero" id="objectif" onClickCapture={e => { if ((e.target as Element).closest(".fv-run button")) mark(3); }}>
        <Image src="/v5/trail.webp" alt="" fill priority unoptimized className="fv-cover" />
        <div className="fv-intro">
          <div className="fv-label">Les fonctionnalités</div>
          <h1>Tes repas.<br />Tes sorties.<br /><em>Ton rythme.</em></h1>
          <p>Choisis ton objectif et essaie une journée dans l’appli. Aucun compte requis.</p>
          <div className="v7-goals" role="group" aria-label="Ton objectif">
            {goals.map((g,i) => <button key={g} aria-pressed={picked === g} onClick={() => choose(g)}>
              <span aria-hidden="true">{picked === g ? "✓" : ["↘","＝","↗"][i]}</span> {labels[i]}</button>)}
          </div>
          <div className="v7-answer" aria-live="polite">{picked ? (tried.includes(1) ? "Ton dîner modifié est conservé." : "Au menu · " + dish.title) : "Tu peux aussi explorer librement."}</div>
          <div className="fv-actions">
            <a className="fv-btn" href="#journal">Essayer le journal <span>↓</span></a>
            <Link className="fv-link" href="/calculateur" onNavigate={() => { if (picked) chooseCalculatorGoal(picked); }}>Calculer mes besoins →</Link>
          </div>
        </div>
        <Run minutes={minutes} setMinutes={n => setMins({ ...mins, run_10_12kmh: n })} />
      </section>
      <nav aria-label="Fonctionnalités" className="fv-nav">
        {links.map(([id, label, d]) => <a key={id} href={"#" + id}>
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={d} /></svg>{label}
        </a>)}
      </nav>
      <div ref={root} className="fv-tour" onClickCapture={e => {
        const button = (e.target as Element).closest("button");
        const section = button?.closest(".fv-story")?.querySelector(".fv-copy")?.id;
        const step = links.findIndex(([id]) => id === section);
        if (step >= 0) mark(step + 1);
      }} key={"tour" + cycle}>
        {chapters[0]}
        {chapters[1]}
        {chapters[2]}
        {chapters[3]}
      </div>
      <section id="bilan" className="fv-recap">
        <div className="fv-label">Ton bilan de démonstration</div>
        <h2>{progress === 5 ? <>Ta première journée <em>prend vie.</em></> : <>Ta journée, <em>en un coup d’œil.</em></>}</h2>
        <div className="v7-steps">
          <strong><Ring value={progress} total={5}/><span aria-live="polite">{progress}/5 étapes explorées</span></strong>
          {["Objectif","Dîner","Menu","Activité","Suivi"].map((step,i) => <a key={step} href={i ? "#" + links[i - 1][0] : "#objectif"} data-done={i ? tried.includes(i) : !!picked}>
            <i>{(i ? tried.includes(i) : !!picked) ? "✓" : i+1}</i>{step}</a>)}
        </div>
        <div className="fv-receipt">
          <a href="#journal">Ton dîner <b>{energy} kcal</b>{meal.length} aliment{meal.length > 1 ? "s" : ""} · {protein} g de protéines</a>
          <a href="#plans">Ton épicerie <b>{done.size} / {GROCERY.length}</b>Ingrédients cochés</a>
          <a href="#exercice">Tes activités <b>{duration} min</b>≈ {nf0.format(burned)} kcal dépensées</a>
          <a href="#suivi">Tes habitudes <b>{count} / {HABITS.length}</b>Gestes accomplis</a>
        </div>
        <p>{picked ? ["Tu veux perdre du poids?","Tu veux maintenir ton poids?","Tu veux prendre de la masse?"][index] : "Envie de faire la même chose avec tes repas?"} Crée ton journal gratuit et suis tes progrès au fil des jours.</p>
        <small>Les exemples de la démo ne seront pas transférés à ton compte.</small>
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
      <Needs key={cycle + "-" + picked} initial={picked} />
    </div>
  );
}
