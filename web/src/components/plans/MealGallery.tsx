"use client";

import Image from "next/image";
import Link from "next/link";
import { ArrowUpRight, Search, Utensils } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { Ico, Sheet, Skeleton, Spinner, nf0 } from "@/components/app/ui";
import { templateApi, type PlanDay, type TemplateCard, type UnitSystem } from "@/lib/api";
import { upgradeHref } from "@/lib/carry";
import { TEMPLATE_GOAL_LABEL } from "@/lib/labels";
import { GOAL_ICON, expectedText } from "./templates";
import { SplitBar } from "./SplitBar";

const clean = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
const meal = { Breakfast: "Déjeuner", Lunch: "Dîner", Dinner: "Souper", Snack: "Collations" };
const days = ["Lundi", "Mardi", "Mercredi", "Jeudi", "Vendredi", "Samedi", "Dimanche"];

export function MealGallery({ templates, unit, premium, following }: {
  templates: TemplateCard[] | null; unit: UnitSystem; premium: boolean; following: boolean;
}) {
  const [goal, setGoal] = useState("");
  const [kind, setKind] = useState("");
  const [query, setQuery] = useState("");
  const [preview, setPreview] = useState<TemplateCard | null>(null);
  const close = useCallback(() => setPreview(null), []);
  const goals = [...new Set(templates?.map(t => t.goal))];
  const terms = clean(query).split(/\s+/);
  const list = (templates ?? []).filter(t => {
    const text = clean([t.name, t.summary, TEMPLATE_GOAL_LABEL[t.goal]].join(" "));
    return (!goal || goal === t.goal) && (!kind || kind === t.kind) && terms.every(word => text.includes(word));
  });

  return (
    <section aria-labelledby="types" className="mb-8 min-w-0">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 id="types" className="font-display text-2xl font-bold">{following ? "Changer de plan" : "Choisis ton plan"}</h2>
        {!premium && <Link href={upgradeHref("plans", "/app/plans")} className="rounded-full bg-citrus px-3 py-1 text-sm font-bold text-[#3a2204]">Premium</Link>}
      </div>
      {goals.length > 1 && (
        <div role="group" aria-label="Objectif" className="mb-3 flex flex-wrap gap-1.5">
          {(["", ...goals] as const).map(g => (
            <button key={g} type="button" aria-pressed={goal === g} onClick={() => setGoal(g)}
              className={`inline-flex min-h-11 items-center gap-1.5 rounded-full px-3 text-sm font-bold ${goal === g ? "bg-spruce text-white" : "bg-white ring-1 ring-spruce/10 hover:ring-leaf"}`}>
              {g && <Ico d={GOAL_ICON[g]} size={16} />}{g ? TEMPLATE_GOAL_LABEL[g] : "Tous"}
            </button>
          ))}
        </div>
      )}
      {templates && templates.length > 1 && <>
        <div className="flex gap-2">
          <label className="flex min-w-0 flex-1 items-center gap-2 rounded-2xl bg-white px-3 ring-1 ring-spruce/10">
            <Search aria-hidden size={17} className="shrink-0" />
            <input type="search" aria-label="Rechercher un plan" placeholder="Rechercher un plan" className="min-h-12 w-full min-w-0 bg-transparent text-base" value={query} onChange={e => setQuery(e.target.value)} />
          </label>
          <select aria-label="Durée du plan" className="max-w-[45%] rounded-2xl bg-white px-2 text-base ring-1 ring-spruce/10" value={kind} onChange={e => setKind(e.target.value)}>
            <option value="">Toute durée</option><option value="SingleDay">1 journée</option><option value="Weekly">7 jours</option>
          </select>
        </div>
        <div className="flex min-h-11 items-center justify-between gap-2 text-sm">
          <span role="status">{list.length} plan{list.length !== 1 && "s"}</span>
          {(goal || kind || query) && <button type="button" className="min-h-11 font-bold text-leaf-dark underline" onClick={() => { setQuery(""); setKind(""); setGoal(""); }}>Réinitialiser les filtres</button>}
        </div>
      </>}
      {!templates ? <Skeleton className="h-72 w-full !rounded-[28px]" /> : list.length === 0 ? (
        <p className="rounded-2xl bg-white p-5">{templates.length ? "Aucun plan ne correspond à tes critères." : "Les plans types arrivent bientôt."}</p>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {list.map((t, i) => (
            <li key={t.id} className={i === 0 ? "col-span-full" : ""}>
              <MealTile t={t} lead={i === 0} onPreview={() => setPreview(t)} />
            </li>
          ))}
        </ul>
      )}
      {preview && <Menu t={preview} close={close} unit={unit} />}
    </section>
  );
}

function MealTile({ t, lead, onPreview }: { t: TemplateCard; lead: boolean; onPreview: () => void }) {
  const [failed, setFailed] = useState(false);
  const url = t.imageUrl?.trim();
  const photo = !failed && url && /^(https?:\/\/|\/(?!\/))/i.test(url);
  return (
    <article className={`relative grid h-full min-w-0 overflow-hidden rounded-[28px] shadow-sm ring-1 ring-spruce/10 ${lead ? "bg-spruce text-white md:grid-cols-2" : "grid-rows-[auto_1fr] bg-white"}`}>
      <div className={`relative grid aspect-[2/1] place-items-center bg-sprout text-leaf-dark ${lead ? "md:aspect-auto md:min-h-72" : ""}`}>
        {photo ? <Image src={url} fill unoptimized alt="" priority={lead} className="object-cover" onError={() => setFailed(true)} referrerPolicy="no-referrer" />
          : <Ico d={GOAL_ICON[t.goal]} size={64} />}
        <span className="absolute left-4 top-4 rounded-full bg-black/75 px-3 py-1.5 text-xs font-bold text-white">{t.kind === "Weekly" ? "7 jours" : "1 journée"}</span>
      </div>
      <div className="flex min-w-0 flex-col justify-center p-5 [overflow-wrap:anywhere] md:p-6">
        <p className={`text-xs font-bold uppercase tracking-wider ${lead ? "text-[#d2fc8f]" : "text-leaf-dark"}`}>{TEMPLATE_GOAL_LABEL[t.goal]} · I AM NUTRITION</p>
        <h3 className={`mt-2 font-display font-bold leading-tight ${lead ? "text-3xl" : "text-xl"}`}>
          <Link href={`/app/plans-types/${t.id}`} className="after:absolute after:inset-0 hover:underline">{t.name} <ArrowUpRight aria-hidden size={20} className="inline" /></Link>
        </h3>
        <p className="mt-2 line-clamp-2 text-sm opacity-85">{t.summary}</p>
        {t.personal && <p className="mt-3 text-sm font-semibold">{nf0.format(t.personal.targetKcal)} kcal / jour pour toi</p>}
        <div className="my-4">
          <SplitBar protein={t.proteinPct} carb={t.carbPct} fat={t.fatPct} labels={false} />
          <div aria-hidden className="mt-2 flex flex-wrap justify-between gap-1 text-xs font-semibold">
            <span>Protéines {t.proteinPct} %</span><span>Glucides {t.carbPct} %</span><span>Lipides {t.fatPct} %</span>
          </div>
        </div>
        <button type="button" onClick={onPreview} aria-haspopup="dialog" aria-label={`Aperçu des repas · ${t.name}`}
          // Inline colour: the dark theme turns the class text-[#12372a] into a light text, invisible on lime.
          style={lead ? { color: "#12372a" } : undefined}
          className={`relative flex min-h-11 items-center justify-center gap-2 rounded-full px-3 text-sm font-bold ${lead ? "bg-[#d2fc8f]" : "mt-auto bg-sprout text-leaf-dark"}`}>
          <Utensils size={16} aria-hidden />Aperçu des repas
        </button>
      </div>
    </article>
  );
}

function Menu({ t, close, unit }: { t: TemplateCard; close: () => void; unit: UnitSystem }) {
  const [rows, setRows] = useState<PlanDay[] | null>(null);
  const [error, setError] = useState(false);
  const [index, setIndex] = useState(0);
  useEffect(() => {
    let active = true;
    templateApi.get(t.id).then(d => { if (active) setRows(d.plan.days); })
      .catch(() => { if (active) setError(true); });
    return () => { active = false; };
  }, [t.id]);
  const selected = rows?.[index];
  const entries = selected?.meals.map(m => ({
    label: meal[m.meal], foods: [...m.slots, ...m.snacks].map(s => s.food?.name).filter(Boolean),
  })).filter(m => m.foods.length);
  return (
    <Sheet open onClose={close} title="Aperçu des repas">
      <h3 className="mb-3 font-display text-2xl font-bold [overflow-wrap:anywhere]">{t.name}</h3>
      {error ? <p role="alert">Impossible de charger les repas. Ferme l’aperçu et réessaie.</p> : !rows ? <Spinner /> : <>
        {rows.length > 1 && <div role="group" aria-label="Journées" className="mb-3 flex flex-wrap gap-1">
          {rows.map((day, i) => <button type="button" key={day.dayIndex} aria-label={days[day.dayIndex]} aria-pressed={index === i} onClick={() => setIndex(i)}
            className={`min-h-11 rounded-xl px-2 text-sm font-bold ${index === i ? "bg-spruce text-white" : "bg-sprout text-leaf-dark"}`}>{days[day.dayIndex]?.slice(0, 3)}</button>)}
        </div>}
        <div aria-live="polite" className="space-y-2">
          {entries?.length ? entries.map(m => <div key={m.label} className="rounded-2xl bg-sprout p-3">
            <h4 className="font-bold">{m.label}</h4><p className="mt-1 text-sm [overflow-wrap:anywhere]">{m.foods.join(" · ")}</p>
          </div>) : <p>Aucun repas prévu pour cette journée.</p>}
        </div>
        {t.personal && <p className="mt-4 text-sm text-spruce/70">{expectedText(t.goal, t.personal, unit)}</p>}
      </>}
      <Link href={`/app/plans-types/${t.id}`} className="btn-primary mt-5 min-h-12 w-full justify-center">Voir le plan complet</Link>
    </Sheet>
  );
}
