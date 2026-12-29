"use client";
import { useState,useRef } from "react";
import "./muscles.css";

const zones = [
 ["Cuisses",0,56,60,0,1],["Abdos",0,50,36,2,3],["Pectoraux",0,45,23,4,5],
 ["Bras",0,65,31,6,8],["Épaules",4,61,20,7,4],["Dos",4,45,27,8,9],["Fessiers",4,56,47,10,11]
] as const;
const moves = [
 ["Squat","Poids du corps","Tes cuisses et tes fessiers travaillent ensemble quand tu te relèves."],
 ["Fente arrière","Poids du corps","La jambe avant te ramène en position debout."],
 ["Planche","Au sol","Tes abdos stabilisent le tronc entre tes épaules et ton bassin."],
 ["Planche latérale","Au sol","Tes obliques maintiennent ton bassin soulevé sur le côté."],
 ["Pompe","Poids du corps","Les pectoraux, les épaules et les triceps travaillent ensemble pour repousser le sol."],
 ["Pompe inclinée","Banc","Les mains surélevées réduisent la charge sur le haut du corps."],
 ["Flexion des bras","Haltères","Les biceps rapprochent les haltères de tes épaules."],
 ["Développé épaules","Haltères","Les épaules et les triceps soulèvent les haltères au-dessus de ta tête."],
 ["Traction","Barre","Le dos et les bras tirent le corps vers la barre."],
 ["Tirage à un bras","Banc et haltère","Le grand dorsal ramène le coude vers la hanche."],
 ["Pont fessier","Au sol","Les fessiers soulèvent le bassin, pieds en appui au sol."],
 ["Extension de hanche","Au sol","Le grand fessier déplace la cuisse vers l’arrière."]
];

export function MuscleExplorer(){
 const [group,setGroup]=useState(0);
 const [frame,setFrame]=useState(0);
 const [index,setIndex]=useState(0);
 const [saved,setSaved]=useState<number[]>([]);
 const drag=useRef<{x:number;angle:number}|null>(null);
 const zone=zones[group];
 const added=saved.includes(index);
 function choose(i:number){
   setGroup(i); setFrame(zones[i][1]); setIndex(zones[i][4]);
 }
 function rotate(angle:number){
   const n=((angle%8)+8)%8;
   if(n===4 && zone[1]!==4) choose(5);
   else if(n===0 && zone[1]!==0) choose(0);
   else setFrame(n);
 }
 return <section className="atlas" id="muscles">
   <div className="fv-label">Musculation · Démo interactive</div>
   <h2>Qu’est-ce qu’on <em>travaille?</em></h2>
   <div className="atlas-grid">
    <div className="atlas-stage">
     <div className="atlas-switch">
      <button aria-pressed={frame===0} onClick={()=>rotate(0)}>Face</button>
      <button aria-pressed={frame===4} onClick={()=>rotate(4)}>Dos</button>
     </div>
     <div className="atlas-body" style={{backgroundPosition:(frame%4)*100/3+"% "+(frame<4?0:100)+"%"}}
       onPointerDown={e=>{
         if(e.target!==e.currentTarget)return;
         drag.current={x:e.clientX,angle:frame};
         e.currentTarget.setPointerCapture(e.pointerId);
       }}
       onPointerMove={e=>{if(drag.current)rotate(drag.current.angle+Math.round((e.clientX-drag.current.x)/32));}}
       onLostPointerCapture={()=>{drag.current=null;}}>
       {zones.map(([name,angle,x,y],i)=>angle===frame &&
        <button key={name} className="atlas-pin" style={{left:x+"%",top:y+"%"}} aria-label={"Cibler "+name} aria-pressed={group===i} onClick={()=>choose(i)}>
          <span>{name}</span>
        </button>)}
     </div>
     <div className="atlas-turn">
       <button aria-label="Tourner à gauche" onClick={()=>rotate(frame-1)}>↶</button>
       {frame%4===0?<span>Glisse pour tourner</span>:<button onClick={()=>rotate(frame<2||frame>6?0:4)}>Afficher les muscles</button>}
       <button aria-label="Tourner à droite" onClick={()=>rotate(frame+1)}>↷</button>
     </div>
    </div>
    <div className="atlas-panel">
     <p>Touche un muscle ou choisis une zone.</p>
     <div className="atlas-tabs" role="group" aria-label="Groupe musculaire">
      {zones.map(([name],i)=><button key={name} aria-pressed={group===i} onClick={()=>choose(i)}>{name}</button>)}
     </div>
     <div aria-live="polite">
      <div className="atlas-options">{[zone[4],zone[5]].map(id=>
       <button key={id} aria-pressed={index===id} onClick={()=>setIndex(id)}>
        <span style={{backgroundPosition:(id%4)*100/3+"% "+Math.floor(id/4)*50+"%"}}/>{moves[id][0]}
       </button>)}</div>
      <div className="fv-label">{zone[0]} · {moves[index][1]}</div>
      <p>{moves[index][2]}</p>
     </div>
     <button className="atlas-add" onClick={()=>setSaved(added?saved.filter(n=>n!==index):[...saved,index])}>
       {added?"✓ Retirer de ma sélection":"+ Ajouter à ma sélection"}</button>
     <details><summary>Ma sélection ({saved.length})</summary>
      {saved.map(id=><button key={id} aria-label={"Retirer "+moves[id][0]} onClick={()=>setSaved(saved.filter(n=>n!==id))}>{moves[id][0]} ×</button>)}
      <small>Sélection temporaire pour cette démo. La durée de ta semaine reste inchangée.</small>
     </details>
    </div>
   </div>
 </section>;
}
