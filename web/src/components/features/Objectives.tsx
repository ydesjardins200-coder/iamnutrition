"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { readDemoGoal, rememberDemoGoal } from "@/lib/demoGoal";
import { chooseCalculatorGoal } from "@/lib/carry";
import { compute, feetInchesToCm, lbToKg } from "@/lib/engine";
import { MacroOrbit } from "../hero/MacroOrbit";
import { nf0 } from "../hero/shared";
import "./features-v5.css";
import "./objectifs.css";

const profiles = [
 {goal:"Lose",label:"Perdre du poids",text:"Observe la tendance sur plusieurs semaines. Un chiffre isolé raconte peu de choses.",weights:[163,162.7,162.9,162,161.8,161.9,161.3,161.1,160.6,160.8,160.1,160]},
 {goal:"Maintain",label:"Maintenir mon poids",text:"Repère les habitudes que tu arrives à garder, même pendant les semaines chargées.",weights:[160,160.5,159.9,160.2,160.6,160.1,159.8,160.3,160,159.7,160.1,160]},
 {goal:"Gain",label:"Prendre de la masse",text:"Suis tes séances de musculation et l’évolution de ton poids. La balance seule ne mesure pas le gain de muscle.",weights:[157,157.3,157.2,157.9,158.5,158.3,158.8,159,159.6,159.3,159.8,160]}
] as const;
const weeks = {
 Lose:{logs:[3,4,3,5,4,6,4,5,6,4,5,6],sessions:[1,2,1,2,3,2,2,3,2,2,3,3]},
 Maintain:{logs:[5,5,6,4,4,3,5,6,4,6,5,5],sessions:[2,3,2,2,1,3,2,2,3,2,2,2]},
 Gain:{logs:[4,5,4,6,3,6,5,6,5,6,5,7],sessions:[2,2,3,2,2,3,3,4,2,4,3,4]}
};
const weekdays=["Lundi","Mardi","Mercredi","Jeudi","Vendredi","Samedi","Dimanche"];
const fmt=(n:number)=>n.toFixed(1).replace(".",",");

function Trend({profile}:{profile:typeof profiles[number]}){
 const {logs,sessions}=weeks[profile.goal];
 const [range,setRange]=useState(12);
 const [week,setWeek]=useState(11);
 const start=12-range;
 const data=profile.weights.slice(start);
 const low=Math.min(...data)-.35;
 const high=Math.max(...data)+.35;
 const x=(i:number)=>100*i/(range-1);
 const y=(v:number)=>100*(high-v)/(high-low);
 const line=data.map((v,i)=>(i?"L":"M")+x(i)+" "+y(v)).join(" ");
 const delta=profile.weights[week]-data[0];
 return <div className="og-chart">
   <div className="og-flex">
    <b>Poids · lb</b>
    <div className="og-switch">{[4,12].map(r=><button key={r} aria-pressed={range===r} onClick={()=>{setRange(r);setWeek(11);}}>{r} sem.</button>)}</div>
   </div>
   <div aria-live="polite" className="og-weight">
    <span>Semaine {week+1}</span>
    <strong>{fmt(profile.weights[week])} <small>lb</small></strong>
    <span>{week===start?"Point de départ":(delta>0?"+":"")+fmt(delta)+" lb depuis la semaine "+(start+1)}</span>
   </div>
   <div className="og-plot">
    <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
     <defs><linearGradient id="og-fade" x1="0" x2="0" y1="0" y2="1"><stop stopColor="#88c854" stopOpacity=".58"/><stop offset="1" stopColor="#88c854" stopOpacity="0"/></linearGradient></defs>
     <path d={line+" L100 100 H0Z"} fill="url(#og-fade)"/>
     <path key={profile.goal+range} d={line} pathLength="1" fill="none" stroke="#266837" strokeWidth="3" vectorEffect="non-scaling-stroke"/>
    </svg>
    {data.map((v,i)=><button key={start+i} style={{left:x(i)+"%",top:y(v)+"%"}} aria-label={"Semaine "+(start+i+1)+", "+fmt(v)+" livres"} aria-pressed={week===start+i} onClick={()=>setWeek(start+i)}/>)}
   </div>
   <div className="og-flex"><small>Sem. {start+1}</small><small>Sem. 12</small></div>
   <input aria-label="Explorer les semaines" type="range" min={start+1} max="12" value={week+1} onChange={e=>setWeek(Number(e.target.value)-1)}/>
   <div className="og-bottom" aria-live="polite"><div><strong>{logs[week]} / 7</strong> jours au journal</div><div><strong>{sessions[week]}</strong> séance{sessions[week]>1?"s":""} réalisée{sessions[week]>1?"s":""}</div></div>
 </div>;
}

function WeekPlan({gain}:{gain:boolean}){
 const [food,setFood]=useState([0,1,2,3,4]);
 const [sport,setSport]=useState([0,2,5]);
 const [minutes,setMinutes]=useState(30);
 const [duration,setDuration]=useState(4);
 const total=minutes*sport.length*duration;
 const hours=Math.floor(total/60);
 const rest=total%60;
 const time=hours ? hours+" h"+(rest?" "+rest+" min":"") : rest+" min";
 const count=sport.length*duration;
 return <section className="og-plan" id="plan">
  <div className="fv-label">03　/　À toi d’essayer</div>
  <h2>Ta semaine, <em>à ton rythme.</em></h2>
  <p>Choisis les jours où tu veux noter tes repas et bouger. Puis regarde ce que ça donne sur plusieurs semaines.</p>
  <div className="og-calendar">
    <div className="og-days"><span/>{weekdays.map(d=><b key={d}>{d.slice(0,3)}</b>)}</div>
    {[food,sport].map((row,i)=>{
      const label=i?(gain?"Musculation":"Activité"):"Journal";
      return <div className="og-days" key={i}><b>{label}</b>{weekdays.map((d,j)=>{
       const on=row.includes(j);
       return <button key={d} aria-label={label+" "+d.toLowerCase()} aria-pressed={on}
         onClick={()=>(i?setSport:setFood)(on?row.filter(k=>k!==j):[...row,j])}>{on?"✓":"+"}</button>;
      })}</div>;
    })}
    <div className="og-flex og-length"><b>Durée par séance</b><div className="og-switch">{[15,30,45,60].map(n=><button key={n} aria-pressed={minutes===n} onClick={()=>setMinutes(n)}>{n} min</button>)}</div></div>
    <div className="og-totals" aria-live="polite">
      <div><strong>{food.length} / 7</strong>jours au journal</div>
      <div><strong>{sport.length}</strong>séance{sport.length===1?"":"s"}</div>
      <div><strong>{minutes*sport.length} min</strong>d’activité prévue</div>
    </div>
    <div className="og-preview">
      <div className="og-flex">
        <b>Si tu gardes ce rythme…</b>
        <div className="og-switch" role="group" aria-label="Durée du plan">
          {[4,8,12].map(n=><button key={n} aria-pressed={duration===n} onClick={()=>setDuration(n)}>{n} semaines</button>)}
        </div>
      </div>
      <div className="og-rhythm" aria-hidden="true">
        {Array.from({length:duration},(_,w)=><div key={w}>
          {weekdays.map((day,j)=><span key={day} data-food={food.includes(j)} data-sport={sport.includes(j)}/>)}
        </div>)}
      </div>
      <p aria-live="polite"><strong>{time}</strong> d’activité en <b>{count} séance{count>1?"s":""}</b> et <b>{food.length*duration} jours</b> au journal sur {duration} semaines.</p>
      <div className="og-flex"><small>Simulation temporaire, indépendante du bilan d’exemple.</small>
       <button onClick={()=>{setFood([]);setSport([]);}}>Effacer les jours</button>
      </div>
    </div>
  </div>
  <div className="og-pair">
    {["nutrition#journal","exercice#muscles"].map((path,i)=><Link href={"/"+path} key={path}>
      <Image src={i?"/v7/run.webp":"/v7/plate.webp"} fill alt="" unoptimized/>
      <div><span>{i?"Exercice":"Nutrition"}</span><strong>{i?"Composer ma séance":"Essayer le journal"} ↗</strong></div>
    </Link>)}
  </div>
 </section>;
}

export function Objectives(){
 const [pick,setPick]=useState<number|null>(null);
 useEffect(()=>{
   const stored=readDemoGoal();
   const i=profiles.findIndex(p=>p.goal===stored);
   if(i>=0)setPick(i);
 },[]);
 // Until the visitor chooses: "Maintenir", never weight loss by default.
 const active=pick??1;
 const profile=profiles[active];
 const {logs,sessions}=weeks[profile.goal];
 const result=compute({age:34,sex:"F",weightKg:lbToKg(160),heightCm:feetInchesToCm(5,6),activityLevel:"Active",goal:profile.goal});
 function select(i:number){setPick(i);rememberDemoGoal(profiles[i].goal);}
 function carry(){if(pick!==null)chooseCalculatorGoal(profile.goal);}
 const goals=<div className="og-goals" role="group" aria-label="Objectif de la démo">{profiles.map((p,i)=><button key={p.goal} aria-pressed={i===active} onClick={()=>select(i)}>{p.label}</button>)}</div>;
 return <div className="fv og">
   <section className="og-hero" id="objectif">
     <Image priority unoptimized fill src="/v8/summit.webp" alt=""/>
     <div className="og-intro">
      <div className="fv-label">Objectifs et résultats</div>
      <h1>Regarde le chemin<br/><em>parcouru.</em></h1>
      <p>Choisis ton objectif. Découvre comment tes repas et tes entraînements s’inscrivent dans un bilan de 12 semaines.</p>
      {goals}
      <div className="og-links"><a className="fv-btn" href="#plan">Planifier ma semaine <span>↓</span></a><a href="#progres">Explorer le bilan ↓</a></div>
     </div>
     <div key={profile.goal} className="og-glass" aria-live="polite">
      <div className="og-flex"><b>Bilan sur 12 semaines</b><small>Exemple fictif</small></div>
      <svg viewBox="0 0 280 66" aria-hidden="true">
       {sessions.map((n,i)=><g key={i} style={{animationDelay:(i*45+180)+"ms"}}><rect x={i*24} width="8" y={64-logs[i]*9} height={logs[i]*9} rx="4" fill="#cef69d"/><rect x={i*24+9} width="8" y={64-n*9} height={n*9} rx="4" fill="#ffbc82"/></g>)}
      </svg>
      <div className="og-flex"><span>● {logs.reduce((a,b)=>a+b,0)} jours au journal</span><span>● {sessions.reduce((a,b)=>a+b,0)} séances</span></div>
     </div>
   </section>
   <section className="og-split" id="progres">
     <div>
      <div className="fv-label">01　/　Tes progrès</div>
      <h2>Une journée ou<br/><em>douze semaines?</em></h2>
      {goals}
      <p>{profile.text}</p>
      <p>Déplace le curseur pour comparer le poids, les jours où les repas ont été notés et les séances réalisées.</p>
      <small>Données fictives pour illustrer le suivi. Cette courbe ne prédit pas tes résultats.</small>
     </div>
     <Trend profile={profile}/>
   </section>
   <section className="og-split og-needs">
     <div>
      <div className="fv-label">02　/　Tes repères</div>
      <h2>Même personne.<br/><em>Autre objectif.</em></h2>
      <p>Compare les besoins estimés pour une femme active de 34 ans, de 5 pi 6 po et de 160 lb.</p>
      {goals}
      <Link className="fv-btn" href="/calculateur" onNavigate={carry}>Calculer mes besoins →</Link>
     </div>
     <div className="og-orbit" aria-live="polite">
      <MacroOrbit size={202} kcal={result.targetKcal} proteinG={result.proteinRefG} carbG={result.carbG.mid} fatG={result.fatG.mid} caption="kcal"/>
      <div>{[["Protéines",result.proteinRefG],["Glucides",result.carbG.mid],["Lipides",result.fatG.mid]].map(([name,n])=><span key={name}><b>{nf0.format(Number(n))} g</b>{name}</span>)}</div>
      <small>Repères quotidiens · Profil fictif</small>
     </div>
   </section>
   <WeekPlan gain={active===2}/>
   <section className="og-close">
     <div className="fv-label">À toi de jouer</div>
     <h2>Ton objectif. Ton rythme.<br/><em>Tes résultats.</em></h2>
     <p>Un premier repas, une marche, une séance. Commence par ce qui trouve sa place dans ta journée.</p>
     <div className="fv-actions"><Link href="/calculateur" className="fv-btn" onNavigate={carry}>Calculer mes besoins →</Link><Link className="fv-link" href="/inscription">Créer mon compte gratuit</Link></div>
   </section>
 </div>;
}
