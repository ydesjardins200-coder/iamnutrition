"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { useMe } from "@/components/MeProvider";
import { ErrorNote, ICONS, Ico, Sheet, Spinner } from "@/components/app/ui";
import { Preview, type Draft } from "@/components/admin/CreatorPreview";
import { PlanCover } from "@/components/training/TrainingVisual";
import { ApiError, json, request, templateAdminApi } from "@/lib/api";
import { trainingAdminApi, GOAL_LABEL, type TrainingGoal } from "@/lib/training";
import { TEMPLATE_GOAL_LABEL } from "@/lib/labels";

const reasons = { content:"Contenu à compléter", dose:"Portions, séries ou quantités à revoir", photo:"Visuels à revoir", author:"Attribution ou qualifications à vérifier" };
const labels = { draft:"Brouillon", review:"En révision", changes:"À corriger", approved:"Approuvé", published:"Publié" };
type Status = keyof typeof labels;
type Kind = "food" | "sport";
type Item = { id:string; name:string; kind:Kind; state:Status; version:string; goal:string; summary:string;
  author:string|null; image:string|null; days:number; required:number; count:number; mine:boolean; updatedAt:string; reason?:keyof typeof reasons|null };
const url = (kind:Kind) => kind==="food" ? "/admin/plans" : "/admin/entrainement";
const edit = (item:Item) => url(item.kind)+"/"+item.id;
const category = (kind:Kind) => kind==="food" ? "Nutrition" : "Entraînement";
const tidy = (s:string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();
const covers: Record<string,string> = {WeightLoss:"perte-de-poids-douce",Muscle:"muscle-et-force",Cardio:"journee-cardio",Maintain:"maintien-equilibre",Energy:"energie-stable"};
const missing = (x:Item) => [!x.summary.trim() && "Résumé manquant", x.days<x.required && (x.kind==="sport"?"Ajoute un exercice":`${x.days} / ${x.required} jours avec repas`)].filter(Boolean).join(" · ");
const btn = "app-press min-h-11 rounded-full px-4 text-sm font-bold";
const primary = btn+" bg-spruce text-white";
const panel = "rounded-[24px] bg-white shadow-sm ring-1 ring-spruce/[0.06]";

// Netlify previews can precede the API rollout. Keep existing catalogs readable
// without inventing ownership, review status or new write capabilities.
async function existingCatalog(admin:boolean):Promise<Item[]> {
  const [sport,food]=await Promise.all([trainingAdminApi.programs(),admin?templateAdminApi.list():Promise.resolve([])]);
  const training:Item[]=sport.map(x=>({
    id:x.id,name:x.name,summary:x.summary,kind:"sport",goal:x.goal,author:x.authorName,image:x.imageUrl,
    state:x.isPublished?"published":"draft",mine:false,version:"old-sport-"+x.id,days:0,required:0,count:x.exercises,updatedAt:x.updatedAt
  }));
  const menus:Item[]=food.map(x=>({
    id:x.id,name:x.name,summary:x.summary,kind:"food",goal:x.goal,author:null,image:null,
    state:x.isPublished?"published":"draft",mine:false,version:"old-food-"+x.id,days:0,required:0,count:x.filledSlots,updatedAt:x.updatedAt
  }));
  return [...training,...menus].sort((a,b)=>b.updatedAt.localeCompare(a.updatedAt));
}

function Cover({ item:x }: { item:Item }) {
  const [failed, setFailed] = useState(false);
  if (x.kind==="sport") return <PlanCover inset plan={{name:x.name,goal:x.goal as TrainingGoal,imageUrl:x.image}}/>;
  return <span className="relative -mx-5 -mt-5 mb-4 block aspect-[2/1] overflow-hidden rounded-t-[24px] bg-spruce">
    <Image fill unoptimized className="object-cover" alt="" referrerPolicy="no-referrer"
      src={x.image && !failed && /^(https?:\/\/|\/(?!\/))/i.test(x.image) ? x.image : "/plans/"+(covers[x.goal]??covers.Maintain)+".webp"} onError={()=>setFailed(true)}/>
  </span>;
}

function NewDraft({ admin, close }: { admin:boolean; close:()=>void }) {
  const router=useRouter();
  const [kind,type]=useState<Kind>(admin?"food":"sport");
  const [name,setName]=useState("");
  const [weekly,setWeekly]=useState(true);
  const [food,setFood]=useState<keyof typeof TEMPLATE_GOAL_LABEL>("Maintain");
  const [sport,setSport]=useState<TrainingGoal>("Start");
  const [busy,wait]=useState(false);
  const [failed,fail]=useState(false);
  const dismiss=useCallback(()=>{if(!busy)close();},[busy,close]);
  return <Sheet open title="Nouveau brouillon" onClose={dismiss}>
    <form className="space-y-5" onSubmit={async e=>{
      e.preventDefault();
      if(!name.trim() || busy)return;
      wait(true);fail(false);
      try {
        const result=kind==="food" ? await templateAdminApi.create(name.trim(),weekly?"Weekly":"SingleDay",food)
          : await trainingAdminApi.createProgram(name.trim(),sport,"Beginner","Home");
        router.push(url(kind)+"/"+result.id);
      }catch{fail(true);wait(false);}
    }}>
      <fieldset disabled={busy} className="space-y-4">
        {admin && <div className="grid grid-cols-2 gap-1 rounded-full bg-white p-1">{(["food","sport"] as const).map(k=><button key={k} type="button" aria-pressed={kind===k} onClick={()=>type(k)} className={kind===k?primary:btn}>{category(k)}</button>)}</div>}
        <label className="field"><span>Titre du brouillon</span><input className="input" data-autofocus required maxLength={150} value={name} onChange={e=>setName(e.target.value)}/></label>
        <label className="field"><span>Objectif</span><select className="input" value={kind==="food"?food:sport} onChange={e=>kind==="food"?setFood(e.target.value as typeof food):setSport(e.target.value as TrainingGoal)}>
          {Object.entries(kind==="food"?TEMPLATE_GOAL_LABEL:GOAL_LABEL).map(([key,label])=><option key={key} value={key}>{label}</option>)}
        </select></label>
        {kind==="food"?<label className="field"><span>Format</span><select className="input" value={weekly?"week":"day"} onChange={e=>setWeekly(e.target.value==="week")}><option value="week">Semaine</option><option value="day">Journée</option></select></label>:
          <p className="text-sm">Le programme démarre au niveau débutant, à la maison. Tu peux modifier ces choix dans la fiche.</p>}
        {failed && <ErrorNote>Création non confirmée. Vérifie la bibliothèque avant de réessayer.</ErrorNote>}
        <button disabled={!name.trim()||busy} className={primary+" w-full disabled:opacity-50"}>{busy?"Création…":"Créer et ouvrir"}</button>
      </fieldset>
    </form>
  </Sheet>;
}

function Inspect({item,admin,close,refresh,limited}:{limited:boolean;item:Item;admin:boolean;close:()=>void;refresh:()=>void}) {
  const [draft,set]=useState<Draft>();
  const [error,fail]=useState("");
  const [busy,wait]=useState(false);
  const [reason,changeReason]=useState("content");
  const [checked,check]=useState(false);
  const guard=useRef(false);
  useEffect(()=>{
    let live=true;
    async function read():Promise<Draft>{
      if(item.kind==="sport"){
        const {meta,plan}=await trainingAdminApi.program(item.id);
        return {type:"sport",plan,form:meta};
      }
      const [m,plan]=await Promise.all([templateAdminApi.meta(item.id),templateAdminApi.content.get(item.id)]);
      return {type:"food",plan,goal:m.goal,name:m.name,summary:m.summary,description:m.description??"",split:[m.proteinPct,m.carbPct,m.fatPct]};
    }
    read().then(d=>{if(live)set(d);}).catch(()=>{if(live)fail("Aperçu indisponible. Ferme et réessaie.");});
    return ()=>{live=false;};
  },[item]);
  async function decide(action:string){
    if(guard.current)return;
    guard.current=true;wait(true);
    try{
      await request("/admin/studio/"+item.id+"/review",{method:"POST",body:json({version:item.version,action,checked,reason})});
      refresh();
    }catch(e){fail(e instanceof ApiError && e.status===409?"La version a changé. Actualise le studio.":"Révision non confirmée. Actualise le studio.");}
    finally{guard.current=false;wait(false);}
  }
  const dismiss=useCallback(()=>{if(!busy)close();},[busy,close]);
  return <Sheet open title="Relecture" onClose={dismiss}>
    {draft?<Preview draft={draft}/>:!error && <Spinner/>}
    <div className="mt-4 space-y-3 border-t border-spruce/15 pt-4">
      {error && <><ErrorNote>{error}</ErrorNote><button className={primary} onClick={refresh}>Actualiser le studio</button></>}
      {draft && !error && <>
        {item.reason && <p className="font-bold">{reasons[item.reason]}</p>}
        {limited ? <p>Révision disponible après la mise à jour du serveur.</p> : missing(item)?<p className="font-bold">{missing(item)}</p>:
          item.state==="draft"||item.state==="changes"?<button className={primary+" w-full"} disabled={busy} onClick={()=>decide("review")}>Soumettre à la révision</button>:
          item.state==="review" && admin?<fieldset disabled={busy} className="space-y-3">
            <label className="flex items-start gap-3 text-sm"><input type="checkbox" className="mt-1 size-5 shrink-0" checked={checked} onChange={e=>check(e.target.checked)}/>J’ai relu ce contenu et vérifié les qualifications de son auteur.</label>
            <button className={primary+" w-full disabled:opacity-40"} disabled={!checked} onClick={()=>decide("approved")}>Approuver cette version</button>
            <label className="field"><span>Si tu demandes des corrections</span><select className="input" value={reason} onChange={e=>changeReason(e.target.value)}>
              {Object.entries(reasons).map(([k,v])=><option key={k} value={k}>{v}</option>)}
            </select></label>
            <button className={btn+" w-full ring-1 ring-spruce/20"} onClick={()=>decide("changes")}>Demander des corrections</button>
          </fieldset>:<p className="font-bold">{labels[item.state]}</p>}
        <p className="text-sm text-spruce/70">La révision concerne cette version. La publication reste une action distincte dans la fiche.</p>
        <Link className="block py-3 font-bold underline" href={edit(item)}>Ouvrir la fiche</Link>
      </>}
    </div>
  </Sheet>;
}

export default function Studio() {
  const {me}=useMe();
  const admin=me.roles.includes("admin");
  const router=useRouter();
  const [limited,limit]=useState(false);
  const [items,set]=useState<Item[]>();
  const [error,fail]=useState(false);
  const [rev,bump]=useState(0);
  const [filter,choose]=useState<"all"|"mine"|"draft"|"review"|"published">("all");
  const [kind,type]=useState<Kind|"all">("all");
  const [q,search]=useState("");
  const [creating,create]=useState(false);
  const [review,inspect]=useState<Item>();
  const [source,copy]=useState<Item>();
  const [name,rename]=useState("");
  const [copyError,report]=useState(false);
  const [busy,wait]=useState(false);
  const lock=useRef(false);
  const dismissCopy=useCallback(()=>{if(!busy)copy(undefined);},[busy]);
  const dismissNew=useCallback(()=>create(false),[]);
  const dismissReview=useCallback(()=>inspect(undefined),[]);
  useEffect(()=>{
    let live=true;
    request<Item[]>("/admin/studio").then(rows=>{if(live){set(rows);limit(false);}}).catch(async e=>{
      if(!live)return;
      if(e instanceof ApiError && e.status===404){
        try{
          const rows=await existingCatalog(admin);
          if(live){set(rows);limit(true);choose("all");}
          return;
        }catch{ /* show the retry state */ }
      }
      if(live)fail(true);
    });
    return ()=>{live=false;};
  },[rev,admin]);
  function refresh(){
    inspect(undefined);copy(undefined);fail(false);set(undefined);bump(n=>n+1);
  }
  const rows=items??[];
  const tabs=[
    ["all","Tout"],["mine","Mes créations"],["draft","Brouillons"],["review","En révision"],["published","Publiés"]
  ] as const;
  const matches=(x:Item,key:typeof filter)=>key==="all" || (key==="mine"?x.mine:key==="draft"?["draft","changes","approved"].includes(x.state):key===x.state);
  const pool=rows.filter(x=>(kind==="all"||x.kind===kind)&&tidy([x.name,x.summary,x.author,labels[x.state]].join(" ")).includes(tidy(q.trim())));
  const list=pool.filter(x=>matches(x,filter));
  return <div className="space-y-6">
    <header className="relative isolate overflow-hidden rounded-[32px] bg-spruce p-6 text-white sm:p-9">
      <Image fill priority unoptimized alt="" src="/training/plan-5.webp" className="absolute -z-20 object-cover object-[center_30%] sm:!left-auto sm:!w-[52%]" />
      <div className="absolute inset-0 -z-10" style={{background:"linear-gradient(95deg,#092f27 12%,#092f27ed 48%,#092f2744 100%)"}}/>
      <p className="text-xs font-bold uppercase tracking-[.16em] text-[#cefa92]">I AM Nutrition</p>
      <h1 className="mt-2 font-display text-3xl font-bold tracking-tight sm:text-5xl">Studio créateurs</h1>
      <p className="mt-3 max-w-md text-sm text-white/90 sm:text-base">Prépare tes contenus, vérifie le rendu membre et retrouve les versions à relire.</p>
      <button type="button" onClick={()=>create(true)} className={btn+" mt-6 inline-flex items-center gap-2 bg-[#cefa92] text-[#092f27]"}><Ico d={ICONS.plus} size={18}/>Nouveau brouillon</button>
    </header>
    <section aria-label="Bibliothèque" className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-display text-2xl font-bold">Bibliothèque</h2>
        <div className="flex w-full flex-wrap gap-2 md:w-auto">
          <input type="search" aria-label="Rechercher dans le studio" className="input min-w-0 flex-1 md:min-w-60" placeholder="Titre, résumé, auteur…" value={q} onChange={e=>search(e.target.value)} />
          {admin && <select aria-label="Discipline" className="input !w-auto max-w-full" value={kind} onChange={e=>type(e.target.value as typeof kind)}>
            <option value="all">Tout le studio</option><option value="food">Nutrition</option><option value="sport">Entraînement</option>
          </select>}
        </div>
      </div>
      {limited && <p role="status" className="rounded-2xl bg-white p-4 text-sm">La bibliothèque et les aperçus sont accessibles. Les copies, les révisions et le filtre personnel attendent la mise à jour du serveur. <button type="button" className="font-bold underline" onClick={refresh}>Actualiser</button></p>}
      <div role="group" aria-label="Filtres" className="flex flex-wrap gap-1.5">
        {tabs.filter(([k])=>!limited || (k!=="mine" && k!=="review")).map(([key,label])=><button type="button" key={key} aria-pressed={filter===key} onClick={()=>choose(key)} className={filter===key?primary:btn+" bg-white ring-1 ring-spruce/10"}>{label} {items && <span className="ml-1 opacity-75">{pool.filter(x=>matches(x,key)).length}</span>}</button>)}
      </div>
      {error ? <><ErrorNote>Bibliothèque indisponible.</ErrorNote><button className={primary} onClick={refresh}>Réessayer</button></> : !items ? <Spinner/> : !list.length ?
        <div className={panel+" p-6"}><p>{rows.length?"Aucun contenu avec ces filtres.":"Crée ton premier brouillon pour commencer."}</p>
          {!!rows.length && <button className={btn+" underline"} onClick={()=>{choose("all");type("all");search("");}}>Effacer les filtres</button>}</div> :
        <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {list.map(x=><li key={x.version} className={panel+" flex min-w-0 flex-col p-5 [overflow-wrap:anywhere]"}>
            <div className="relative"><Cover item={x}/><span className="absolute left-0 top-3 rounded-full bg-white px-3 py-1 text-xs font-bold text-spruce">{category(x.kind)}</span></div>
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className={`rounded-full px-2.5 py-1 font-bold ${x.state==="published"||x.state==="approved"?"bg-[#dbf3cd] text-[#214928]":x.state==="review"?"bg-[#e3eefa] text-[#174673]":"bg-[#fff0d4] text-[#694114]"}`}>{labels[x.state]}</span>
              <time dateTime={x.updatedAt}>{new Date(x.updatedAt).toLocaleDateString("fr-CA",{day:"numeric",month:"short",year:"numeric"})}</time>
            </div>
            <h3 className="mt-3 font-display text-xl font-bold leading-tight"><Link href={edit(x)}>{x.name}</Link></h3>
            {x.reason && <p className="mt-2 text-sm font-bold">{reasons[x.reason]}</p>}
            {x.author && <p className="mt-1 text-xs text-spruce/70">Par {x.author}</p>}
            <p className="my-3 text-sm text-spruce/75">{limited ? x.summary : missing(x)||`${x.days} jour${x.days>1?"s":""} · ${x.count} ${x.kind==="food"?"aliment":"exercice"}${x.count>1?"s":""}`}</p>
            <div className="mt-auto flex flex-wrap items-center gap-2 border-t border-spruce/10 pt-3">
              <Link href={edit(x)} className={primary+" inline-flex items-center"}>Ouvrir</Link>
              <button type="button" className="min-h-11 px-1 text-sm font-bold" onClick={()=>inspect(x)}>Relire</button>
              {!limited && <button type="button" aria-label={"Dupliquer "+x.name} className="ml-auto grid size-11 place-items-center rounded-full bg-spruce/5" title="Dupliquer" onClick={()=>{copy(x);rename(("Copie de "+x.name).slice(0,150));report(false);}}><Ico d="M8 8h12v12H8zM4 16V4h12" size={19}/></button>}
            </div>
          </li>)}
        </ul>}
    </section>
    {creating && <NewDraft admin={admin} close={dismissNew}/>}
    {review && <Inspect limited={limited} item={review} admin={admin} close={dismissReview} refresh={refresh}/>}
    {source && <Sheet open title="Dupliquer en brouillon" onClose={dismissCopy}>
      <form className="space-y-4" onSubmit={async e=>{
        e.preventDefault();
        if(!name.trim()||lock.current||copyError)return;
        lock.current=true;wait(true);
        try{
          const result=await request<{id:string}>(`/admin/studio/${source.kind}/${source.id}/copy`,{method:"POST",body:json({name:name.trim()})});
          router.push(url(source.kind)+"/"+result.id);
        }catch{report(true);wait(false);lock.current=false;}
      }}>
        <p className="text-sm">L’original reste intact. La copie reprend les journées et les réglages sans reprendre l’approbation.</p>
        <label className="field"><span>Nom de la copie</span><input data-autofocus required maxLength={150} className="input" value={name} onChange={e=>rename(e.target.value)}/></label>
        {copyError ? <><ErrorNote>Copie non confirmée. Vérifie la bibliothèque avant de réessayer.</ErrorNote><button type="button" className={primary} onClick={refresh}>Actualiser le studio</button></> :
          <button className={primary+" w-full"} disabled={!name.trim()||busy}>{busy?"Copie…":"Créer la copie"}</button>}
      </form>
    </Sheet>}
  </div>;
}
