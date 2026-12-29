"use client";
import { useState,useRef,useEffect } from "react";
import "./muscles.css";
import { renderer } from "./body";

const zones = [
 ["Cuisses",0,55,64,0,1],["Abdos",0,50,36,2,3],["Pectoraux",0,45,25,4,5],
 ["Bras",0,64,34,6,8],["Épaules",4,61,24,7,4],["Dos",4,45,29,8,9],["Fessiers",4,55,50,10,11]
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


type Entry={id:number; sets:number; amount:number};
const timed=(i:number)=>i===2||i===3;

function Routine({items,update,days}:{items:Entry[];update:(items:Entry[])=>void;days:number[]}){
 const sets=items.reduce((n,r)=>n+r.sets,0);
 return <div className="routine">
  <h3>Ma sélection ({items.length})</h3>
  {!items.length ? <p>Ajoute un exercice pour composer ta séance d’essai.</p> : <>
   {items.map(item=>{
     const {id}=item;
     const name=moves[id][0];
     function adjust(field:"sets"|"amount",by:number){
       update(items.map(r=>r.id===id?{...r,[field]:r[field]+by}:r));
     }
     function step(field:"sets"|"amount",label:string,unit:number,max:number){
       return <div className="routine-step">
         <button aria-label={name+" : réduire "+label} disabled={item[field]<=unit} onClick={()=>adjust(field,-unit)}>−</button>
         <span>{item[field]} {label}</span>
         <button aria-label={name+" : augmenter "+label} disabled={item[field]>=max} onClick={()=>adjust(field,unit)}>+</button>
       </div>;
     }
     return <div className="routine-row" key={id}>
       <strong><i style={{backgroundPosition:(id%4)*100/3+"% "+Math.floor(id/4)*50+"%"}}/>{name}</strong>
       {step("sets","sér.",1,10)}
       {timed(id)?step("amount","sec",5,180):step("amount","rép.",1,50)}
       <button aria-label={"Retirer "+name} onClick={()=>update(items.filter(r=>r.id!==id))}>×</button>
     </div>;
   })}
   <div className="routine-total">
     <div aria-live="polite"><strong>{sets} série{sets>1?"s":""} par séance</strong>
       <p>{days.length?days.slice().sort().map(i=>["Lun","Mar","Mer","Jeu","Ven","Sam","Dim"][i]).join(" · ")+" — "+sets*days.length+" séries par semaine":"Choisis tes journées pour voir ton total."}</p>
     </div>
     <a className="fv-link" href="#semaine">Ajuster mes journées ↑</a>
   </div>
  </>}
  <small>Démo temporaire · Les séries ne modifient ni la durée ni les calories estimées.</small>
 </div>;
}

// Camera angle of each movement (0 = front, π = back). The pull-up is seen from behind: it works the back.
const angles=[1.35,1.15,1.5,-1.25,1.4,1.4,.82,.25,Math.PI+.3,-1.15,1.5,1.4];

export function MuscleExplorer({days}:{days:number[]}){
 const [group,setGroup]=useState(0);
 const [frame,setFrame]=useState(0);
 const [index,setIndex]=useState(0);
 const [items,setItems]=useState<Entry[]>([]);
 const [mode,setMode]=useState<"body"|"play"|"pause">("body");
 const [ready,setReady]=useState(false);
 const [time,setTime]=useState(0);
 const canvas=useRef<HTMLCanvasElement>(null);
 const engine=useRef<ReturnType<typeof renderer>>(null);
 const clock=useRef(0);
 const demo=mode!=="body";
 // Which side the visitor really sees: during a movement seen from the side, neither button is lit.
 const facing=Math.cos(demo?angles[index]:frame*Math.PI/4);
 const seconds=timed(index)?(items.find(item=>item.id===index)?.amount??10):4;
 function stop(){setMode("body");clock.current=0;setTime(0);}
 useEffect(()=>{
   const el=canvas.current;
   if(!el)return;
   function init(){
     if(!el)return;
     engine.current=renderer(el);
     setReady(!!engine.current);
   }
   function lost(e:Event){e.preventDefault();engine.current=null;setReady(false);stop();}
   init();
   el.addEventListener("webglcontextlost",lost);
   el.addEventListener("webglcontextrestored",init);
   return ()=>{
     el.removeEventListener("webglcontextlost",lost);
     el.removeEventListener("webglcontextrestored",init);
     engine.current?.dispose();
   };
 },[]);
 useEffect(()=>{
   if(!ready)return;
   let request=0,last=0;
   const start=performance.now()-clock.current*1000;
   function tick(now:number){
     if(mode==="play"){
       if(now-last<32){request=requestAnimationFrame(tick);return;}
       last=now;
       clock.current=Math.min(seconds,Math.max(0,(now-start)/1000));
       setTime(Math.floor(clock.current*10)/10);
       if(clock.current<seconds)request=requestAnimationFrame(tick);
       else setMode("pause");
     }
     const phase=clock.current/seconds;
     engine.current?.render(demo?angles[index]:frame*Math.PI/4,group,demo?index:-1,(1-Math.cos(phase*2*Math.PI))/2);
   }
   tick(performance.now());
   return ()=>cancelAnimationFrame(request);
 },[ready,mode,index,group,frame,demo,seconds]);

 const drag=useRef<{x:number;angle:number}|null>(null);
 const zone=zones[group];
 const added=items.some(r=>r.id===index);
 function choose(i:number){
   stop();setGroup(i); setFrame(zones[i][1]); setIndex(zones[i][4]);
 }
 function rotate(angle:number){
   stop();const raw=((angle%8)+8)%8;
   const n=(raw<.09||raw>7.91)?0:Math.abs(raw-4)<.09?4:raw;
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
      <button aria-pressed={demo?facing>.9:frame===0} onClick={()=>rotate(0)}>Face</button>
      <button aria-pressed={demo?facing<-.9:frame===4} onClick={()=>rotate(4)}>Dos</button>
     </div>
     <div className="atlas-body" data-live={ready} style={{backgroundPosition:(frame%4)*100/3+"% "+(frame<4?0:100)+"%"}}
       onPointerDown={e=>{
         if(demo||e.target!==e.currentTarget)return;
         drag.current={x:e.clientX,angle:frame};
         e.currentTarget.setPointerCapture(e.pointerId);
       }}
       onPointerMove={e=>{if(drag.current)rotate(drag.current.angle+(ready?(e.clientX-drag.current.x)/40:Math.round((e.clientX-drag.current.x)/32)));}}
       onLostPointerCapture={()=>{drag.current=null;}}>
       <canvas width="832" height="832" ref={canvas} aria-hidden="true" />
       {!demo&&zones.map(([name,angle,x,y],i)=>angle===frame &&
        <button key={name} className="atlas-pin" style={{left:x+"%",top:y+"%"}} aria-label={"Cibler "+name} aria-pressed={group===i} onClick={()=>choose(i)}>
          <span>{name}</span>
        </button>)}
     </div>
     {demo?<div className="atlas-controls">
       <button onClick={()=>{if(clock.current>=seconds)clock.current=0;setMode(mode==="play"?"pause":"play");}}>{mode==="play"?"Pause":time>=seconds?"Rejouer":"Reprendre"}</button>
       <progress value={time} max={seconds}/><span>{Math.ceil(seconds-time)} s</span>
       <button onClick={stop}>Retour</button>
     </div>:<div className="atlas-turn">
       <button aria-label="Tourner à gauche" onClick={()=>rotate(frame-1)}>↶</button>
       {frame%4===0?<span>Glisse pour tourner</span>:<button onClick={()=>rotate(frame<2||frame>6?0:4)}>Afficher les muscles</button>}
       <button aria-label="Tourner à droite" onClick={()=>rotate(frame+1)}>↷</button>
     </div>}
    </div>
    <div className="atlas-panel">
     <p>Touche un muscle ou choisis une zone.</p>
     <div className="atlas-tabs" role="group" aria-label="Groupe musculaire">
      {zones.map(([name],i)=><button key={name} aria-pressed={group===i} onClick={()=>choose(i)}>{name}</button>)}
     </div>
     <div aria-live="polite">
      <div className="atlas-options">{[zone[4],zone[5]].map(id=>
       <button key={id} aria-pressed={index===id} onClick={()=>{stop();setIndex(id);}}>
        <span style={{backgroundPosition:(id%4)*100/3+"% "+Math.floor(id/4)*50+"%"}}/>{moves[id][0]}
       </button>)}</div>
      <div className="fv-label">{zone[0]} · {moves[index][1]}</div>
      <p>{moves[index][2]}</p>
     </div>
     <div className="atlas-actions">
       {ready&&<button className="atlas-play" onClick={()=>{
         if(demo){stop();return;}
         setMode("play");
         canvas.current?.scrollIntoView({block:"center",behavior:"instant"});
       }}>{demo?"Revoir les muscles":timed(index)?"▶ Maintien · "+seconds+" s":"▶ Voir le mouvement"}</button>}
       <button className="atlas-add" onClick={()=>setItems(added?items.filter(r=>r.id!==index):[...items,{id:index,sets:1,amount:timed(index)?10:8}])}>
         {added?"✓ Retirer de ma sélection":"+ Ajouter à ma sélection"}</button>
     </div>
     <a className="fv-link" href="#routine">Ma séance ({items.length}) ↓</a>
    </div>
   </div>
   <div id="routine"><Routine items={items} update={setItems} days={days}/></div>
 </section>;
}
