import { useRef, useState } from "react";
import Image from "next/image";
import { BrandLogo } from "@/components/BrandLogo";

// Fictional examples only. No member data, nutrition targets or API calls.
export const plateSizes="(max-width: 520px) 81vw, (max-width: 800px) 419px, 42vw";

export const examples = [
  { goal: "Lose", label: "Perdre du poids", title: "Saumon, avocat et quinoa", food: [36,49,20], max: [120,195,60], base: [30,64,16], intro: "Ajoute le bol de saumon. Le journal te montre ce qui reste pour la suite de cette journée fictive.", final: "Perdre du poids,", week: [0,3,4,2,1,5,6], bars: [78,88,54,82,92,46], tint: "#c9dfac" },
  { goal: "Maintain", label: "Maintenir", title: "Poulet grillé et riz sauvage", food: [42,63,20], max: [130,235,60], base: [36,66,20], intro: "Pour le maintien, essaie le bol de poulet. Observe comment les glucides, les protéines et les lipides entrent dans le total de la journée.", final: "Garder ton équilibre,", week: [1,6,0,5,3,7,4], bars: [84,80,86,62,88,82], tint: "#ebd7a8" },
  { goal: "Gain", label: "Prendre de la masse", title: "Steak et patates douces", food: [48,86,24], max: [150,288,72], base: [40,84,20], intro: "Pour la prise de masse, ajoute le bol de steak et repère les protéines. Passe ensuite à la séance du jour.", final: "Prendre de la masse,", week: [2,1,7,6,5,3,0], bars: [66,92,78,64,88,94], tint: "#e8c6a6" }
] as const;

export const kcal = ([p,c,f]: readonly number[]) => 4*p + 4*c + 9*f;
const steps = [
  ["Note ton dîner","Regarde tes macros se mettre à jour.","Journal"],
  ["Bouge à ta façon","Ajoute une marche ou une séance.","Bouger"],
  ["Fais le point","Explore ton bilan de la semaine.","Bilan"]
];
const colors = ["#3e8e41","#e9a23b","#7d5a86"];

function Ring({r,color,value}:{r:number;color:string;value:number}){
  const props = { cx:90, cy:90, r, pathLength:100, strokeWidth:r===82?10:7, fill:"none" };
  return <><circle {...props} stroke="#edf1eb"/><circle {...props} stroke={color} strokeLinecap="round" strokeDasharray={Math.min(value,1)*100+" 100"}/></>;
}

export function Journal({index}:{index:number}){
  const [step,setStep]=useState(0);
  const [meal,setMeal]=useState(false);
  const [snack,setSnack]=useState(false);
  const [activity,setActivity]=useState(0);
  const dialog=useRef<HTMLDialogElement>(null);
  const studio=useRef<HTMLDivElement>(null);
  const g=examples[index];
  const v=g.base.map((n,i)=>n+(meal?g.food[i]:0)+(snack?[10,15,0][i]:0));
  const total=kcal(g.max), used=kcal(v);
  return <section id="journal" className="split">
    <div className="story"><div className="kicker">Le journal interactif</div>
      <h2>Une journée<br/><em>à ton rythme.</em></h2><p>{g.intro}</p>
      <div className="steps">{steps.map(([title,desc],i)=>
        <button key={title} aria-pressed={step===i} onClick={()=>{
          setStep(i);
          if(window.innerWidth<=800)studio.current?.scrollIntoView({block:"center"});
        }}><span>0{i+1}</span><span className="stepText">{title}<small>{desc}</small></span></button>)}</div>
      <a href="#menus" className="under">Passer à ma semaine ↓</a>
    </div>
    <div ref={studio} className="studio"><div className="phone">
      <div className="top"><BrandLogo height={30}/><strong>Aujourd’hui</strong>
        <button aria-label="Réinitialiser le journal" onClick={()=>{setStep(0);setMeal(false);setActivity(0);setSnack(false)}}>↺</button>
      </div>
      <div id="screen" key={step} className="pop">
        {step===0 ? <>
          <div className="rings"><svg viewBox="0 0 180 180" aria-hidden="true">
            <Ring r={82} color="#12372a" value={used/total}/><Ring r={70} color="#76ae4d" value={activity/30}/>
          </svg><div aria-live="polite"><small>Restant</small><b>{total-used} kcal</b><small>{used} sur {total}</small></div></div>
          <div className="macro">{["Protéines","Glucides","Lipides"].map((label,i)=>
            <div key={label}><span>{label}</span><div><b style={{background:colors[i],width:v[i]/g.max[i]*100+"%"}}/></div><span>{v[i]} / {g.max[i]} g</span></div>)}</div>
          <div className="entry"><Image src={"/v5/b"+index+".webp"} width={56} height={56} alt=""/><div><b>{g.title}</b><small>Dîner · {kcal(g.food)} kcal</small></div></div>
          <button className="btn" onClick={()=>setMeal(!meal)}>{meal?"✓ Dîner ajouté · Retirer":"+ Ajouter le dîner"}</button>
        </> : step===1 ? <>
          <Image className="sport" unoptimized src="/v5/p1.webp" width={450} height={450} alt=""/>
          <h3>{activity?activity+" min enregistrées":"On bouge?"}</h3><p>Ta séance s’ajoute au bilan et à l’anneau vert du journal.</p>
          <button className="btn" onClick={()=>setActivity(activity===30?0:30)}>{activity===30?"Retirer la marche":"Marche · 30 min"}</button>
          <button className="v5-outline" onClick={()=>setActivity(activity===45?0:45)}>{activity===45?"Retirer la séance":"Entraînement · 45 min"}</button>
        </> : <>
          <h3>Mes 7 derniers jours</h3><small>Énergie consommée en % de la cible fictive</small>
          <div className="chart">{[...g.bars,Math.round(100*used/total)].map((n,i)=><span key={i}><small>{n}%</small><s style={{height:n*1.32}}/>{"LMMJVSD"[i]}</span>)}</div>
          <b>Aujourd’hui · {used} kcal</b><p>{meal?"Dîner ajouté":"Dîner à noter"} · {activity} min d’activité</p><a href="#menus" className="btn">Planifier ma semaine ↓</a>
        </>}
      </div>
      <button id="barcode" onClick={()=>{if(snack){setSnack(false);setStep(0)}else dialog.current?.showModal()}}><span/>{snack?"Yogourt ajouté · Retirer":"Simuler un scan"}</button>
      <div className="tabs">{steps.map((s,i)=><button key={s[2]} aria-pressed={step===i} onClick={()=>setStep(i)}>{s[2]}</button>)}</div>
    </div><small>Simulation · Données fictives</small></div>
    <dialog ref={dialog} aria-label="Simulation du scan">
      <button id="close" aria-label="Fermer" onClick={()=>dialog.current?.close()}>×</button>
      <div className="kicker">Scan simulé</div><h3>Collation</h3>
      <div className="scanner"><Image unoptimized src="/v5/m0.webp" alt="" width={450} height={450}/><div/></div>
      <b>Yogourt aux petits fruits</b><p>100 kcal · 10 g de protéines<br/>15 g de glucides · 0 g de lipides</p>
      <button className="btn" onClick={()=>{dialog.current?.close();setSnack(true);setStep(0)}}>Ajouter la collation</button><small>Exemple fictif · Aucune caméra utilisée</small>
    </dialog>
  </section>
}
