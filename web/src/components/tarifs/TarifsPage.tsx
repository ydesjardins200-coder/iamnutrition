"use client";

import Image from "next/image";
import Link from "next/link";
import dynamic from "next/dynamic";
import { useState, useEffect } from "react";
import { track } from "@/lib/measure";
import { PLANS } from "@/lib/format";
import { useCheckout } from "@/lib/useCheckout";
import type { Status } from "../marketing/Blocks";
import { StickyCta } from "../marketing/PhotoHero";
import "../features/features-v5.css";
import "./tarifs.css";

const Atlas = dynamic(()=>import("../features/MuscleExplorer").then(m=>m.MuscleExplorer),{ssr:false});

/** Premium benefits (same list as lib/content PREMIUM_FEATURES) with real availability. */
const PREMIUM: { label: string; status: Status; icon: string }[] = [
  { label: "Plan de repas hebdomadaire et liste d'épicerie", status: "dispo", icon: "M3 2v7c0 1.1.9 2 2 2h4a2 2 0 0 0 2-2V2M7 2v20M21 15V2a5 5 0 0 0-5 5v6c0 1.1.9 2 2 2h3Zm0 0v7" },
  { label: "Plans types préparés par I AM NUTRITION, ajustés à tes cibles", status: "dispo", icon: "M7 3v3M17 3v3M4 8h16M5 5h14a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1ZM8 12h3M8 16h6" },
  { label: "Programmes d'entraînement de l'équipe", status: "dispo", icon: "M6 7v10M18 7v10M3 10v4M21 10v4M6 12h12" },
  { label: "Vitamines et minéraux dans ton bilan de la semaine", status: "dispo", icon: "M10.5 20.5 3.5 13.5a5 5 0 0 1 7-7l7 7a5 5 0 0 1-7 7ZM7 10l7 7" },
  { label: "Analyses avancées de tes progrès", status: "dev", icon: "M4 20V10M10 20V4M16 20v-7M22 20H2" },
  { label: "Recettes exclusives", status: "dev", icon: "M5 11h14a7 7 0 0 1-14 0ZM9 7c0-1.5 1-2 1-3M13 7c0-1.5 1-2 1-3" },
  { label: "Coaching personnalisé par IA", status: "venir", icon: "M12 3l2.5 5.5L20 9l-4 4 1 6-5-3-5 3 1-6-4-4 5.5-.5Z" },
  { label: "Défis et contenu exclusif", status: "venir", icon: "M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0ZM17 6h3v2a3 3 0 0 1-3 3M7 6H4v2a3 3 0 0 0 3 3" },
  { label: "Support prioritaire", status: "venir", icon: "M21 11.5a8.4 8.4 0 0 1-9 8.4 8.6 8.6 0 0 1-3.9-1L3 20l1.1-4.6A8.4 8.4 0 1 1 21 11.5Z" },
];

/** Gratuit vs Premium comparison (real status). */
const COMPARE: { label: string; free: boolean; status: Status }[] = [
  { label: "Calcul de tes calories, protéines, glucides, lipides, eau et fibres", free: true, status: "dispo" },
  { label: "Recherche parmi plus de 1 100 aliments de Santé Canada", free: true, status: "dispo" },
  { label: "Dépense selon ton activité", free: true, status: "dispo" },
  { label: "Journal alimentaire, copie d'un repas en un geste", free: true, status: "dispo" },
  { label: "Scan du code-barres des produits emballés", free: true, status: "dispo" },
  { label: "Tes propres aliments et recettes, valeurs calculées par portion", free: true, status: "dispo" },
  { label: "Suivi du poids, de l'eau et des habitudes", free: true, status: "dispo" },
  { label: "Bilan de la semaine", free: true, status: "dispo" },
  { label: "Rappels sur ton téléphone (app installable)", free: true, status: "dispo" },
  {label:"Créer tes propres plans d’entraînement",free:false,status:"dispo"},
  ...PREMIUM.filter((p) => p.label !== "Support prioritaire").map((p) => ({ label: p.label, free: false, status: p.status })),
  { label: "Support prioritaire", free: false, status: "venir" },
];

const FAQ = [
  { q: "Que puis-je faire gratuitement?", a: "Calcule tes besoins, note tes repas, scanne tes produits et consulte ton bilan hebdomadaire. Aucune carte de crédit n’est requise." },
  { q: "Qu’est-ce que Premium ajoute pour l’entraînement?", a: "Tu peux créer tes propres plans et accéder aux programmes Premium de l’équipe. La génération automatique d’un programme sur mesure reste une démonstration." },
  { q: "Est-ce que je peux annuler mon abonnement?", a: "Oui, en tout temps, à partir de la page Abonnement de ton compte. Ton accès Premium reste actif jusqu'à la fin de la période déjà payée." },
  { q: "Que se passe-t-il à la fin de ma période?", a: "L'abonnement se renouvelle automatiquement pour la même durée, au prix alors en vigueur. Nous t'avisons de tout changement de prix à l'avance. Si tu as annulé, ton compte revient au forfait Gratuit." },
  { q: "Les taxes sont-elles incluses?", a: "Non. Les prix sont en dollars canadiens, taxes en sus (TPS et TVQ au Québec). Le total avec taxes s'affiche avant de payer." },
  { q: "Quelles méthodes de paiement sont acceptées?", a: "Les cartes de crédit, sur la page de paiement sécurisée de Stripe. Nous ne conservons pas tes numéros de carte." },
  { q: "Puis-je changer de forfait plus tard?", a: "Tu gères ton abonnement à partir de la page Abonnement, qui ouvre le portail sécurisé de Stripe. Tu peux aussi annuler, puis choisir un autre forfait à la fin de ta période." },
  { q: "Quelles fonctionnalités sont disponibles maintenant?", a: "Le calcul de tes besoins, le journal alimentaire avec le scan du code-barres, tes aliments et recettes, le suivi du poids, de l'eau et des habitudes, le bilan de la semaine et les rappels sont disponibles. Avec Premium : les plans de repas, la liste d’épicerie, les programmes d’entraînement de l’équipe et le bilan des vitamines et minéraux. Les analyses avancées, les recettes exclusives et le coaching sont en développement : leur statut est indiqué sur cette page." },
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
    <ul><li>Calcul de tes besoins</li><li>Journal alimentaire et scan</li><li>Estimation de ta dépense physique</li><li>Suivi du poids, de l’eau et des habitudes</li><li>Bilan de la semaine</li></ul>
    <Link className="t-btn" href="/inscription">Commencer gratuitement</Link>
   </article>
   <article className="t-paid"><h3>Premium</h3>
    <Options label="Durée de facturation" values={PLANS.map(p=>p.label)} index={term} change={i=>{if(!busy){setTerm(i);track("pricing_duration_change",{forfait:PLANS[i].id})}}}/>
    <div aria-live="polite"><strong key={term}>{plan.price} <small>/ {plan.label}</small></strong>
     <b>{plan.perMonth} {saving>0&&<span> · Économise {saving} %</span>}</b></div>
    <ul><li>Tout le forfait Gratuit</li><li>Menus et liste d’épicerie</li><li>Plans types adaptés à tes cibles</li><li>Tes plans et les programmes Premium</li><li>Bilan des vitamines et minéraux</li></ul>
    <small className="t-bill" aria-live="polite">{plan.price} {plan.months===1?"par mois":"tous les "+plan.label}{saving>0?" · "+((monthly.cents*plan.months-plan.cents)/100).toFixed(2).replace(".",",")+" $ de moins qu’au mois":""}</small>
    <button className="t-btn" disabled={busy!==null} onClick={()=>choose(plan.id)}>{busy?"Ouverture du paiement…":"Choisir "+plan.label+" de Premium"}</button>
   </article>
  </div>
  {error&&<p role="alert">{error}</p>}
  <p className="t-terms">Prix en dollars canadiens, taxes en sus. Le montant complet est facturé pour la durée choisie. Renouvellement automatique, annulable en tout temps. Économies calculées par rapport au tarif mensuel.</p>
  <details className="t-compare"><summary>Comparer toutes les fonctionnalités</summary>
    <table><thead><tr><th>Fonctionnalité</th><th>Gratuit</th><th>Premium</th></tr></thead>
     <tbody>{COMPARE.map(p=><tr key={p.label}><th scope="row">{p.label}</th><td>{p.free?"Oui":"—"}</td><td>{p.status==="dispo"?"Oui":p.status==="dev"?"En développement":"À venir"}</td></tr>)}</tbody>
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
   <h2>Tes repas,<br/><em>déjà planifiés.</em></h2>
   <p>Pars d’un plan de l’équipe, ajuste tes repas à tes goûts et retrouve les ingrédients dans ta liste d’épicerie.</p>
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
    <h2>Ta séance,<br/><em>sur mesure.</em></h2>
    <p>Premium inclut les programmes de l’équipe. Essaie ici un aperçu du futur planificateur.</p>
    <small className="t-soon">Plan sur mesure à venir · Non inclus</small>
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
   <small className="t-soon">Analyses avancées à venir · Non incluses</small><br/>
   <a className="fv-btn" href="#forfaits">Revoir les forfaits ↑</a>
  </div>
 </section>;
}

export function TarifsPage({notice}:{notice?:React.ReactNode}){
 return <div className="fv pillar t4">
  <section className="fv-hero">
   <Image src="/v5/trail.webp" alt="" fill priority unoptimized className="fv-cover"/>
   <div className="fv-intro"><div className="fv-label">Tarifs</div>
    <h1>Ta semaine,<br/><em>déjà organisée.</em></h1>
    <p>Note tes repas gratuitement. Avec Premium, prépare tes menus et choisis un programme d’entraînement.</p>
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