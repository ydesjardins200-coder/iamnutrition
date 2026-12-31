"use client";

import {readDemoGoal, rememberDemoGoal} from "@/lib/demoGoal";
import {useEffect, useState, type ReactNode, type CSSProperties} from "react";
import Image from "next/image";
import Link from "next/link";
import {chooseCalculatorGoal} from "@/lib/carry";
import {Journal,examples,kcal,plateSizes} from "./Journal";
import {Week} from "./Week";
import "./home-v5.css";

const cards=[
 ["Mange.","Note tes repas et vois où tu en es dans ta journée.","/nutrition","nutrition"],
 ["Bouge.","Crée ton plan d’entraînement ou note ta marche du jour.","/exercice","exercice"],
 ["Complète.","Explore la boutique et les suggestions de ton professionnel.","/boutique","produits"]
];

export function HomeV5({shop,plans,faq}:{shop:ReactNode;plans:ReactNode;faq:ReactNode}){
  const [picked,setPicked]=useState<number|null>(null);
  const [loaded,setLoaded]=useState<number[]>([]);
  useEffect(()=>{
    const initial=readDemoGoal();
    const i=examples.findIndex(e=>e.goal===initial);
    if(i>=0)setPicked(i);
  },[]);

  const index=picked??0, g=examples[index];
  const [previous,setPrevious]=useState(0);
  const visible=loaded.includes(index) ? index : previous;
  function pick(i:number){
    setPrevious(visible);
    setPicked(i);
    rememberDemoGoal(examples[i].goal);
  }
  // A default example must never overwrite the draft. Commit only on calculator navigation.
  function carry(){if(picked!==null)chooseCalculatorGoal(g.goal)}
  return <>
    <div className="iam5">
      <div className="hero" id="objectifs" style={{"--tint":g.tint} as CSSProperties}>
        <div className="copy">
          <div className="kicker"><svg viewBox="0 0 24 24" width="25" fill="currentColor" aria-hidden="true"><path d="M12 1C7 7 12 10 11 15c-1-7-10-8-9-1 1-2 5-2 7 2H5v2h5l-3 3q3 0 4-2l1 4 1-4q1 2 4 2l-3-3h5v-2h-4c2-4 6-4 7-2-1-5 4-8-1-14"/></svg>Conçu au Québec</div>
          <h1>Ton objectif, <br/>dans ton <em>assiette.</em></h1>
          <p>Choisis ton objectif. Découvre une journée de repas et d’entraînement dans l’appli I AM Nutrition.</p>
          <div className="goals" role="group" aria-label="Ton objectif">{examples.map((e,i)=>
            <button key={e.goal} aria-pressed={index===i} onClick={()=>pick(i)}><i aria-hidden="true">{["↘","＝","↗"][i]}</i>{e.label}</button>)}</div>
          <div className="actions"><a className="btn" href="#journal">Voir ma journée <i>↓</i></a>
            <Link href="/calculateur" className="under" onNavigate={carry}>Calculer mes besoins <i aria-hidden="true">→</i></Link></div>
          <small>Gratuit　·　Sans compte　·　2 minutes</small>
        </div>
        <div className="art">
          <div className="orbit">{examples.map((e,i)=>{
            // Keep the child positions used by the three different circular crops.
            if(i!==0 && i!==index && !loaded.includes(i)) return <span hidden key={e.goal}/>;
            return <Image key={e.goal} priority={i===0} width={1254} height={1254}
              sizes={plateSizes}
              onLoad={()=>setLoaded(prev=>prev.includes(i) ? prev : [...prev,i])}
              alt={e.title} aria-hidden={index!==i} className={visible===i?"on":""}
              src={"/v5/b"+i+".webp"}/>;
          })}</div>
          <div className="annotation kcal"><span className="wheel"/><div><small>Énergie</small><b key={index} className="pop">{kcal(g.food)}</b> kcal</div></div>
          <div className="annotation grams"><div><small>Protéines</small><b key={index} className="pop">{g.food[0]}</b> g</div><div className="bars"><s/><s/><s/><s/><s/></div></div>
          <div className="dishline"><button aria-label="Exemple précédent" onClick={()=>pick((index+2)%3)}>←</button><div aria-live="polite"><small id="index">EXEMPLE 0{index+1} / 03</small><b>{g.title}</b></div><button aria-label="Exemple suivant" onClick={()=>pick((index+1)%3)}>→</button></div>
        </div>
      </div>
      <div className="trust"><b>Mange. Bouge. <em>Complète.</em></b><span>1 100+ aliments</span><span>Données de Santé Canada</span><span>Sur mobile et ordinateur</span></div>
      <Journal key={"journal"+index} index={index}/>
      <Week key={"week"+index} index={index}/>
      <section className="method" id="methode"><div className="kicker">La méthode I AM</div><h2 id="volets">Tout se tient <em>dans ta journée.</em></h2>
        <div className="cards">{cards.map(([name,body,href,id],i)=><Link id={id} href={href} key={name}><Image unoptimized loading="lazy" src={"/v5/p"+i+".webp"} alt="" width={500} height={500}/><h3>{name}<i>↗</i></h3><p>{body}</p></Link>)}</div>
      </section>
    </div>
    {shop}
    <div className="iam5"><section className="split formula">
      <Image src="/v5/p4.webp" unoptimized width={500} height={500} alt="Bol de poulet et de légumes sur une balance"/>
      <div><div className="kicker">Le calculateur gratuit</div><h2>Et pour toi,<br/><em>ça donne quoi?</em></h2>
        <p>Ton âge, ta taille, ton poids et ton activité servent à estimer tes besoins en énergie, protéines, glucides et lipides.</p>
        <p>Pour suivre tes repas, le journal utilise les valeurs du Fichier canadien sur les éléments nutritifs.</p>
        <Link href="/calculateur" onNavigate={carry} className="btn">Calculer mes besoins <i>→</i></Link>
        <small>Gratuit, sans compte.</small></div>
    </section></div>
    {plans}
    <div className="iam5"><section id="pros" className="split"><div><div className="kicker">Pour les professionnels</div><h2>Un lien entre<br/><em>deux rencontres.</em></h2>
      <p>Prépare les plans de tes clients, exporte-les en PDF et suis leur journal avec leur consentement.</p>
      <Link className="btn" href="/professionnels">Voir le portail pro <i>→</i></Link></div>
      <Image unoptimized src="/v5/p5.webp" width={500} height={500} alt="Préparation du repas à deux"/></section></div>
    {faq}
    <div className="iam5"><section className="last"><div><div className="kicker">Ton prochain pas</div>
      <h2>{picked===null?"Ton objectif,":g.final}<br/><em>à ton rythme.</em></h2>
      <Link className="btn" href="/calculateur" onNavigate={carry}>Calculer mes besoins <i>→</i></Link>
      <small><Link className="under" href="/inscription">Commence gratuitement</Link></small>
    </div></section></div>
  </>
}
