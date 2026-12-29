"use client";

import Image from "next/image";
import Link from "next/link";
import dynamic from "next/dynamic";
import { useState, useEffect } from "react";
import { track } from "@/lib/measure";
import { PLANS } from "@/lib/format";
import { useCheckout } from "@/lib/useCheckout";
import { FREE_FEATURES, PREMIUM_LIST } from "@/lib/content";
import { StickyCta } from "../marketing/PhotoHero";
import "../features/features-v5.css";
import "./tarifs.css";

const Atlas = dynamic(()=>import("../features/MuscleExplorer").then(m=>m.MuscleExplorer),{ssr:false});

const paidFeatures = PREMIUM_LIST.filter(p => !p.soon).map(p => p.label);
const COMPARE = [
  ...FREE_FEATURES.map(label => ({ label, free: true })),
  ...paidFeatures.map(label => ({ label, free: false })),
];

const FAQ = [
  { q: "Que puis-je faire gratuitement?", a: "Calcule tes besoins, note tes repas, scanne tes produits et consulte ton bilan hebdomadaire. Aucune carte de crédit n’est requise." },
  { q: "Qu’est-ce que Premium ajoute pour l’entraînement?", a: "Tu peux créer et suivre tes propres plans gratuitement. Certains programmes sont aussi gratuits. Premium te donne accès à ceux qui portent la mention Premium, et à la séance guidée : une série à la fois, avec la minuterie de repos, ce que tu as fait la dernière fois et tes records." },
  { q: "Est-ce que je peux annuler mon abonnement?", a: "Oui, en tout temps, à partir de la page Abonnement de ton compte. Ton accès Premium reste actif jusqu'à la fin de la période déjà payée." },
  { q: "Que se passe-t-il à la fin de ma période?", a: "L'abonnement se renouvelle automatiquement pour la même durée, au prix alors en vigueur. Nous t'avisons de tout changement de prix à l'avance. Si tu as annulé, ton compte revient au forfait Gratuit." },
  { q: "Les taxes sont-elles incluses?", a: "Non. Les prix sont en dollars canadiens, taxes en sus (TPS et TVQ au Québec). Le total avec taxes s'affiche avant de payer." },
  { q: "Quelles méthodes de paiement sont acceptées?", a: "Les cartes de crédit, sur la page de paiement sécurisée de Stripe. Nous ne conservons pas tes numéros de carte." },
  { q: "Puis-je changer de forfait plus tard?", a: "Tu gères ton abonnement à partir de la page Abonnement, qui ouvre le portail sécurisé de Stripe. Tu peux aussi annuler, puis choisir un autre forfait à la fin de ta période." },
  { q: "Quelles fonctionnalités sont disponibles maintenant?", a: "Tu peux noter tes repas et tes activités, créer tes plans d’entraînement et consulter ton bilan gratuitement. Avec Premium, compose tes menus ou pars d’un plan type ajusté à tes cibles. Ta liste d’épicerie se prépare à partir de tes repas, et ton bilan inclut tes vitamines et minéraux." },
];


function Options({label,values,index,change}:{label:string;values:string[];index:number;change:(i:number)=>void}){
 return <div className="t-options" role="group" aria-label={label}>
  {values.map((v,i)=><button key={v} aria-pressed={index===i} onClick={()=>change(i)}>{v}</button>)}
 </div>;
}

function Offers(){
 const [term,setTerm]=useState(PLANS.findIndex(p=>p.id==="yearly"));
 useEffect(()=>{
  const index=PLANS.findIndex(p=>p.id===new URLSearchParams(location.search).get("forfait"));
  if(index>=0)setTerm(index);
  track("pricing_view");
 },[]);
 const {choose,busy,error}=useCheckout();
 const plan=PLANS[term];
 const monthly=PLANS.find(p=>p.months===1)!;
 const saving=Math.round(100*(1-plan.cents/(plan.months*monthly.cents)));
 return <section id="forfaits" className="t-pad t-offers">
  <h2>Choisis ton <em>forfait.</em></h2><a href="#semaine" className="t-link">Essaie le menu et les séances avant de choisir ↓</a>
  <div className="t-grid">
   <article><h3>Gratuit</h3>
    <p>Pour noter tes repas et suivre tes progrès.</p>
    <strong>0 $</strong><b>Sans carte de crédit</b>
    <ul>{FREE_FEATURES.map(label => <li key={label}>{label}</li>)}</ul>
    <Link className="t-btn" href="/inscription">Commencer gratuitement</Link>
   </article>
   <article className="t-paid"><h3>Premium</h3>
    <Options label="Durée de facturation" values={PLANS.map(p=>p.label)} index={term} change={i=>{if(!busy){setTerm(i);track("pricing_duration_change",{forfait:PLANS[i].id})}}}/>
    <div aria-live="polite"><strong key={term}>{plan.price} <small>/ {plan.label}</small></strong>
     <b>{plan.perMonth} {saving>0&&<span> · Économise {saving} %</span>}</b></div>
    <ul><li>Tout le forfait Gratuit</li>{paidFeatures.map(label => <li key={label}>{label}</li>)}</ul>
    <small className="t-bill" aria-live="polite">{plan.price} {plan.months===1?"par mois":"tous les "+plan.label}{saving>0?" · "+((monthly.cents*plan.months-plan.cents)/100).toFixed(2).replace(".",",")+" $ de moins qu’au mois":""}</small>
    <button className="t-btn" disabled={busy!==null} onClick={()=>choose(plan.id)}>{busy?"Ouverture du paiement…":"Choisir "+plan.label+" de Premium"}</button>
   </article>
  </div>
  {error&&<p role="alert">{error}</p>}
  <p className="t-terms">Prix en dollars canadiens, taxes en sus. Le montant complet est facturé pour la durée choisie. Renouvellement automatique, annulable en tout temps. Économies calculées par rapport au tarif mensuel.</p>
  <details className="t-compare"><summary>Comparer toutes les fonctionnalités</summary>
    <table><thead><tr><th>Fonctionnalité</th><th>Gratuit</th><th>Premium</th></tr></thead>
     <tbody>{COMPARE.map(p=><tr key={p.label}><th scope="row">{p.label}</th><td>{p.free?"Oui":"—"}</td><td>Oui</td></tr>)}</tbody>
    </table>
  </details>
 </section>;
}

const menu=[
 ["Yogourt et bleuets","Saumon et quinoa","Tofu au gingembre"],
 ["Gruau aux pommes","Wrap au poulet","Curry de lentilles"],
 ["Omelette aux fines herbes","Salade de pois chiches","Truite au citron"],
 ["Pain doré aux fraises","Soupe aux lentilles","Poulet au four"],
 ["Bol de fruits et yogourt","Sandwich aux œufs","Tacos de poisson"],
 ["Rôties à l’avocat","Salade de quinoa","Sauté de légumes"],
 ["Crêpes aux bananes","Bol de riz et tofu","Pâtes aux tomates"]
];
const days=["Lun","Mar","Mer","Jeu","Ven","Sam","Dim"];
function WeekPreview(){
 const [day,setDay]=useState(0);
 const [swaps,setSwaps]=useState<number[]>(Array(21).fill(0));
 const meals=menu.map((_,d)=>[0,1,2].map(i=>menu[(d+swaps[d*3+i])%7][i]));
 return <><section id="semaine" className="t-pad t-grid t-meal">
  <div className="t-panel"><h3>Mon menu</h3>
   <Options label="Jour du menu" values={days} index={day} change={setDay}/>
   {["Déjeuner","Dîner","Souper"].map((name,i)=>{
    const key=day*3+i;
    return <button className="t-row" key={name} aria-label={"Remplacer le repas · "+name} onClick={()=>setSwaps(swaps.map((n,j)=>key===j?n+1:n))}>
     <span><small>{name}</small><b aria-live="polite">{meals[day][i]}</b></span><span aria-hidden="true">↻</span>
    </button>;
   })}
   <small>Menu fictif · ↻ pour essayer un autre plat</small>
  </div>
  <div><div className="fv-label">01 / Nutrition · Premium</div>
   <h2>Compose ton<br/><em>menu.</em></h2>
   <p>Choisis tes repas ou pars d’un plan type ajusté à tes cibles. Ta liste d’épicerie se prépare à partir de ton menu.</p>
   <Link href="/nutrition" className="t-link">Explorer la nutrition ↗</Link>
  </div>
 </section>
 <Training meals={meals} day={day} setDay={setDay}/></>;
}

type Preview={meals:string[][];day:number;setDay:(n:number)=>void};
function Training({meals,day,setDay}:Preview){
 const [place,setPlace]=useState(1);
 const [length,setLength]=useState(2);
 const [frequency,setFrequency]=useState(1);
 const [show,setShow]=useState(false);
 const selected=[[1,4],[0,2,4],[0,1,3,5],[0,1,3,4,6]][frequency];
 const minutes=[15,30,45,60][length];
 const moves=place?["Tirage à la poulie","Presse à cuisses","Soulevé de terre","Développé assis","Flexion avec haltères"]:["Pompes au mur","Squats","Planche","Fentes arrière","Pont fessier"];
 return <>
  <section className="t-pad t-grid t-training">
   <div><div className="fv-label">02 / Entraînement</div>
    <h2>Tes séances,<br/><em>à ton rythme.</em></h2>
    <p>Crée ton propre plan d’entraînement gratuitement. Ici, essaie différents horaires pour voir combien de temps tu consacrerais à tes séances.</p>
    <small className="t-soon">Simulation seulement · Rien n’est enregistré</small>
    <Options label="Lieu" values={["Maison","Gym"]} index={place} change={setPlace}/>
    <Options label="Durée par séance" values={["15 min","30 min","45 min","60 min"]} index={length} change={setLength}/>
    <Options label="Fréquence par semaine" values={["2 jours","3 jours","4 jours","5 jours"]} index={frequency} change={setFrequency}/>
   </div>
   <div className="t-panel" aria-live="polite"><h3>{minutes*selected.length} min / semaine</h3>
    <small>Exemple · {selected.length} séances de {minutes} min</small>
    {selected.map((d,i)=><div className="t-row" key={d}><b>{days[d]}</b><span>{moves[i]}</span></div>)}
    <button className="t-link" aria-expanded={show} onClick={()=>setShow(!show)}>{show?"Masquer les exercices ↑":"Explorer les muscles en 3D ↓"}</button>
   </div>
  </section>
  {show&&<Atlas days={selected}/>}
  <ProgressDemo {...{meals,day,setDay,selected,moves,minutes}}/>
 </>;
}

function ProgressDemo({meals,day,setDay,selected,moves,minutes}:Preview & {selected:number[];moves:string[];minutes:number}){
 const count=selected.length;
 const session=selected.indexOf(day);
 const [period,setPeriod]=useState(0);
 const weeks=4*(period+1);
 const sessions=count*weeks;
 return <section className="t-pad t-grid t-progress">
  <div className="t-panel"><h3>Ta semaine en un coup d’œil</h3>
   <div className="t-week" role="group" aria-label="Jour du bilan">{days.map((d,i)=>
    <button key={d} aria-pressed={i===day} onClick={()=>setDay(i)}>{d}<i aria-hidden="true">{selected.includes(i)?"●":"–"}</i></button>
   )}</div>
   <div className="t-review" aria-live="polite">
    {["Déjeuner","Dîner","Souper"].map((label,i)=><div key={label}><small>{label}</small><b>{meals[day][i]}</b></div>)}
    <div><small>Activité</small><b>{session<0?"Repos":moves[session]+" · "+minutes+" min"}</b></div>
   </div>
   <b>Si tu gardes ce rythme</b>
   <Options label="Période simulée" values={["4 semaines","8 semaines","12 semaines"]} index={period} change={setPeriod}/>

   <p aria-live="polite"><b>{sessions} séances · {sessions*minutes/60} h d’activité</b><br/>{21*weeks} repas planifiés à raison de 3 par jour</p>
   <small>Simulation locale. Les choix de cette démo ne sont pas enregistrés.</small>
  </div>
  <div><div className="fv-label">03 / Progression</div><h2>Tout se <em>rejoint.</em></h2>
   <p>Retrouve les repas et les séances que tu viens de choisir. Le point sous chaque jour indique une séance prévue.</p><p>Ton bilan hebdomadaire est gratuit. Avec Premium, tu peux aussi suivre tes apports en vitamines et minéraux.</p>

   <a className="fv-btn" href="#forfaits">Revoir les forfaits ↑</a>
  </div>
 </section>;
}

export function TarifsPage({notice}:{notice?:React.ReactNode}){
 return <div className="fv pillar t4">
  <section className="fv-hero">
   <Image src="/v5/trail.webp" alt="" fill priority unoptimized className="fv-cover"/>
   <div className="fv-intro"><div className="fv-label">Tarifs</div>
    <h1>Ta semaine,<br/><em>à ta façon.</em></h1>
    <p>Note tes repas et planifie tes entraînements gratuitement. Avec Premium, compose tes menus et obtiens ta liste d’épicerie.</p>
    <div className="t-choices"><Link className="fv-btn" href="/inscription">Commencer gratuitement</Link><a className="t-link" href="#forfaits">Voir les forfaits ↓</a></div>
    {notice}
   </div>
  </section>
  <Offers/><WeekPreview/>
  <section className="t-pad t-grid t-faq"><h2>Des <em>questions?</em></h2>
   <div>{FAQ.map(f=><details key={f.q}><summary>{f.q}</summary><p>{f.a}</p></details>)}
    <Link href="/conditions" className="t-link">Conditions d’utilisation ↗</Link>
   </div>
  </section>
  <section className="t-pad t-end"><h2>Tout commence <em>ici.</em></h2>
   <Link className="fv-btn" href="/inscription">Créer mon compte gratuit</Link>
  </section>
  <StickyCta text="Gratuit sans carte" primary={{href:"/inscription",label:"Commencer gratuitement"}} secondary={{href:"#forfaits",label:"Voir les forfaits"}}/>
 </div>;
}