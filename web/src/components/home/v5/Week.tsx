import {useState} from "react";
import Image from "next/image";
import {examples,plateSizes} from "./Journal";

const recipes=[
 ["Saumon et quinoa","b0","Saumon, Avocat, Quinoa, Radis, Concombre"],
 ["Poulet grillé","b1","Poulet, Riz sauvage, Brocoli, Carottes"],
 ["Steak et patates douces","b2","Bœuf, Patates douces, Riz, Brocoli, Avocat"],
 ["Bol de tofu","m3","Tofu, Quinoa, Edamames, Radis, Avocat"],
 ["Tartines aux œufs","m4","Pain, Œufs, Avocat"],
 ["Saumon citronné","m5","Saumon, Asperges, Citron, Riz"],
 ["Poulet et riz brun","m1","Poulet, Brocoli, Riz brun"],
 ["Bol de saumon","p0","Saumon, Quinoa, Edamames, Avocat, Sésame"]
];
const days=["Lundi","Mardi","Mercredi","Jeudi","Vendredi","Samedi","Dimanche"];
function groceries(week:number[]){
  return [...new Set(week.flatMap(n=>recipes[n][2].split(", ")))].sort((a,b)=>a.localeCompare(b,"fr"));
}

export function Week({index}:{index:number}){
  const [week,setWeek]=useState<number[]>([...examples[index].week]);
  const [checked,setChecked]=useState<string[]>([]);
  const [day,setDay]=useState(0);
  const [before,setBefore]=useState<string[]>([]);
  const list=groceries(week), plus=list.filter(t=>!before.includes(t)), minus=before.filter(t=>!list.includes(t));
  const [name,img,items]=recipes[week[day]];
  function change(next:number[]){setBefore(list);setWeek(next)}
  function swap(){
    const next=week.slice();
    next[day]=recipes.findIndex((_,i)=>!week.includes(i));
    change(next);
  }
  return <section id="menus">
    <div className="kicker">Aperçu Premium</div>
    <div className="top"><h2>Sept soupers.<br/><em>Une seule épicerie.</em></h2><p>Dans cet exemple, change un plat pour voir la liste d’épicerie se mettre à jour. Dans l’appli, tu choisis tes repas.</p></div>
    <div className="week">
      <div className="planner">
        <div className="days">{days.map((d,i)=><button key={d} aria-label={d} aria-pressed={day===i} onClick={()=>{setDay(i);setBefore([])}}>{d.slice(0,3)}</button>)}</div>
        <div className="plate">
          <Image sizes={plateSizes} className="pop" key={img} src={"/v5/"+img+".webp"} width={460} height={460} alt=""/>
          <div><small id="day">{days[day]} • Souper</small><h3 aria-live="polite">{name}</h3><p>{items}</p>
          <button className="v5-outline" onClick={swap}>Changer ce plat <i>↻</i></button></div>
        </div>
      </div>
      <div className="shopping">
        <div className="top"><h3>Mon épicerie</h3><strong>{list.filter(t=>checked.includes(t)).length} / {list.length}</strong></div>
        <div id="diff" role="status">{before.length>0 && [plus.length?"＋ "+plus.join(", "):"",minus.length?"− "+minus.join(", "):""].filter(Boolean).join(" · ")}</div>
        <div id="list">{list.map(t=><label key={t} className={before.length&&plus.includes(t)?"fresh":""}>
          <input type="checkbox" checked={checked.includes(t)} onChange={e=>setChecked(e.target.checked?[...checked,t]:checked.filter(x=>x!==t))}/><span>{t}</span>
        </label>)}</div>
        <button className="under" onClick={()=>setChecked([])}>Tout décocher</button>
      </div>
    </div>
    <div className="top"><button className="btn" onClick={()=>change(week.map(n=>(n+3)%recipes.length))}>Autre exemple <i>↻</i></button><a href="#tarifs" className="under">Voir le forfait Premium ↓</a></div>
  </section>
}
