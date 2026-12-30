"use client";

import { useState } from "react";
import { FoodTile } from "@/components/app/FoodVisual";
import { MEAL_LABEL, Sheet, nf0, nf1 } from "@/components/app/ui";
import { Movement, PlanCover } from "@/components/training/TrainingVisual";
import type { MealPlan, TemplateGoal } from "@/lib/api";
import { TEMPLATE_GOAL_LABEL } from "@/lib/labels";
import { unitOf } from "@/lib/format";
import { DAY_LONG, GOAL_LABEL, LEVEL_LABEL, PLACE_LABEL, doseText, type WorkoutPlan, type ProgramMetaInput } from "@/lib/training";

export type Draft =
  | { type: "food"; plan: MealPlan; name: string; goal: TemplateGoal; summary: string; description: string; split: number[] }
  | { type: "sport"; plan: WorkoutPlan; form: ProgramMetaInput };

export function CreatorPreview({ draft }: { draft: Draft }) {
  const [open, show] = useState(false);
  return <>
    <button type="button" onClick={()=>show(true)} className="flex min-h-12 w-full items-center justify-center gap-2 rounded-full bg-spruce px-4 text-sm font-bold text-white">
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#cefa92" strokeWidth="2" aria-hidden><path d="M2 12Q12 -3 22 12Q12 27 2 12Z"/><circle cx="12" cy="12" r="3"/></svg>
      Aperçu membre
    </button>
    <Sheet open={open} title="Aperçu membre" onClose={()=>show(false)}>
      {open && <Preview draft={draft}/>}
    </Sheet>
  </>;
}

export function Preview({ draft }: { draft: Draft }) {
  const sport = draft.type === "sport" ? draft : null;
  const food = draft.type === "food" ? draft : null;
  const form = sport?.form;
  const days = draft.plan.days;
  const [index, select] = useState(()=>sport?.plan.days.findIndex(d=>d.items.length) ?? 0);
  const active = Math.max(0,index);
  const session = sport?.plan.days[active];
  const menu = food?.plan.days[active];
  const name = (food?.name ?? form?.name)?.trim();
  const summary = (food?.summary ?? form?.summary)?.trim();
  const description = (food?.description ?? form?.description)?.trim();
  const filled = food?.plan.days.filter(d=>d.meals.some(m=>[...m.slots,...m.snacks].some(s=>s.food))).length
    ?? sport?.plan.days.filter(d=>d.items.length).length ?? 0;
  const warnings = [!name && "Nom manquant", !summary && "Résumé manquant",
    food && filled<days.length && "Journées à compléter",
    sport && !filled && "Aucune séance saisie",
    food && food.split.reduce((a,b)=>a+b,0)!==100 && "Répartition à ajuster à 100 %"].filter(Boolean);
  const tags = food ? [TEMPLATE_GOAL_LABEL[food.goal], "Premium"] :
    [form?.goal && GOAL_LABEL[form.goal],form?.level && LEVEL_LABEL[form.level],form?.place && PLACE_LABEL[form.place],form?.isFree?"Gratuit":"Premium"];
  return <div className="space-y-4 [overflow-wrap:anywhere]">
    <div className="rounded-[24px] bg-spruce p-5 text-white">
      {form && <PlanCover plan={{name:name??"",goal:form.goal,imageUrl:form.imageUrl}} inset />}
      <div className="flex flex-wrap gap-1.5">{tags.filter(Boolean).map(t=><span key={t} className="rounded-full bg-white/15 px-2.5 py-1 text-xs font-semibold">{t}</span>)}</div>
      <h2 className="mt-3 font-display text-2xl font-bold leading-tight">{name || "Sans titre"}</h2>
      {summary && <p className="mt-2 text-sm text-white/90">{summary}</p>}
      <p className="mt-3 text-sm font-bold text-[#cefa92]">{food ? `${filled} / ${days.length} jour${days.length>1?"s":""} avec repas` : `${filled} jour${filled>1?"s":""} par semaine · ${form?.weeks ?? "–"} sem.`}</p>
      {form?.authorName && <p className="mt-1 text-sm">Par {form.authorName}</p>}
      {food && <div className="mt-4 grid grid-cols-3 gap-1"><p className="col-span-3 mb-1 text-xs text-white/80">Répartition cible</p>{["Protéines","Glucides","Lipides"].map((label,i)=><div key={label} className="rounded-xl bg-white/10 py-2 text-center text-xs"><strong className="block text-lg">{food.split[i]} %</strong>{label}</div>)}</div>}
    </div>
    {warnings.length>0 && <p className="rounded-xl bg-[#fff0d4] p-3 text-sm font-semibold text-[#603e11]">{warnings.join(" · ")}</p>}
    {description && <p className="whitespace-pre-line text-sm">{description}</p>}
    {days.length>1 && <div className="grid grid-cols-7 gap-1" role="group" aria-label="Journées">
      {days.map((day,i)=><button key={day.dayIndex} type="button" aria-pressed={active===i} aria-label={DAY_LONG[day.dayIndex]} onClick={()=>select(i)}
        className={`min-h-11 rounded-xl text-xs font-semibold ${active===i?"bg-spruce text-white":"bg-white ring-1 ring-spruce/10"}`}>{DAY_LONG[day.dayIndex].slice(0,3)}</button>)}
    </div>}
    {session && <section>
      <h3 className="mb-2 font-display text-lg font-bold">{DAY_LONG[session.dayIndex]} · {session.items.length ? nf0.format(session.minutes)+" min" : "Repos"}</h3>
      {session.items.map(({id,exercise,sets,amount,restSeconds,note,weightKg})=><div key={id} className="mb-2 flex items-center gap-3 rounded-2xl bg-white p-3">
        <Movement exercise={exercise}/><div><strong>{exercise.name}</strong>
        <p className="text-sm">{doseText(exercise.measure,sets,amount)}{weightKg ? ` · ${nf1.format(weightKg)} kg` : ""}{restSeconds ? ` · Repos ${restSeconds} s` : ""}</p>
        {note && <p className="text-sm italic">{note}</p>}</div>
      </div>)}
    </section>}
    {menu && <section>
      <h3 className="font-display text-lg font-bold">{days.length===1?"Journée type":DAY_LONG[menu.dayIndex]} · {nf0.format(menu.totals.kcal)} kcal</h3>
      <p className="mb-3 text-xs text-spruce/75">Portions du modèle, avant ajustement au profil du membre.</p>
      {!menu.meals.some(m=>[...m.slots,...m.snacks].some(s=>s.food)) && <p className="rounded-xl bg-white p-3 text-sm">Aucun aliment pour cette journée.</p>}
      {menu.meals.map(m=>{
        const rows=[...m.slots,...m.snacks].filter(s=>s.food);
        return rows.length ? <div key={menu.dayIndex+"-"+m.meal} className="mb-3 rounded-2xl bg-white p-4">
          <h4 className="mb-2 font-bold">{MEAL_LABEL[m.meal]}</h4>
          {rows.map(({food:f,quantity},i)=> f && <div key={f.id+"-"+i} className="flex items-center gap-2 border-t border-spruce/10 py-2 text-sm">
            <FoodTile group={f.group} image={f.imageUrl} size={36}/><span className="flex-1">{f.name}</span><strong>{quantity===null?"–":nf1.format(quantity)} {unitOf(f)}</strong>
          </div>)}
        </div> : null;
      })}
    </section>}
    <p className="text-xs text-spruce/70">Aperçu des textes saisis et des journées enregistrées. Ouvrir cet aperçu ne publie rien.</p>
  </div>;
}
