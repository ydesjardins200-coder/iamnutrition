"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { api, type FirstWeek } from "@/lib/api";
import { addDays, fromISO } from "@/lib/day";
import { offline } from "@/lib/offline";
import { mealOfHour } from "@/lib/todayMeals";
import { ICONS, Ico } from "./ui";

const DAYS = 7;

/** Every line says what is true for this member, and what the page behind the button really does. No blame for a day missed. */
function content(w: FirstWeek): { title: string; text: string; href?: string; cta?: string; more?: { href: string; label: string } } {
  const add = `/app/journal?ajouter=1&repas=${mealOfHour(new Date().getHours())}`;
  const n = w.active.length;
  // The recap counts days with a meal; the seven dots also count a day with an activity.
  const noted = `${n} jour${n > 1 ? "s" : ""} noté${n > 1 ? "s" : ""}`, meals = `${w.mealDays} jour${w.mealDays > 1 ? "s" : ""} avec un repas noté`;
  switch (w.step) {
    case "start": return { title: "Commence par un repas", text: "Note ce que tu manges, même à peu près. Tu verras tout de suite ce qu'il te reste pour la journée.", href: add, cta: "Noter un repas", more: { href: "/app/entrainement", label: "Plutôt une activité" } };
    case "meal": return { title: "Ajoute l'assiette au mouvement", text: "Tu as noté une activité. Note maintenant un repas pour voir où tu en es dans ta journée.", href: add, cta: "Noter un repas" };
    case "again": return { title: "Va plus vite cette fois", text: "« Comme hier » recopie un repas en un geste. Le cœur à côté d'un aliment le garde dans tes favoris.", href: add, cta: "Noter un repas" };
    case "plan": return { title: "Prépare tes prochains repas", text: "Pars d'un plan type ajusté à tes cibles, ou compose le tien. Ta liste d'épicerie suit.", href: "/app/plans", cta: "Voir les plans" };
    case "move": return { title: "Bouge à ta façon", text: "Une marche compte. Tu peux aussi te bâtir un plan ou regarder les programmes.", href: "/app/entrainement", cta: "Noter une activité", more: { href: "/app/entrainement?vue=programmes", label: "Programmes" } };
    case "habits": return { title: "Coche une première habitude", text: "Un verre d'eau, des légumes au souper : les petits gestes comptent dans ton bilan.", href: "#habitudes", cta: "Voir mes habitudes" };
    case "eve": return { title: "Demain, ton premier bilan", text: `${meals} jusqu'ici. Ce que tu notes aujourd'hui en fera partie.`, href: add, cta: "Noter un repas" };
    case "keep": return { title: "On continue?", text: `${noted} jusqu'ici. Un repas ou un peu de mouvement, et ta journée compte.`, href: add, cta: "Noter un repas" };
    case "done-today": return { title: "Ta journée compte déjà", text: `${noted} jusqu'ici. Continue à ton rythme.` };
    case "recap": return { title: "Ton premier bilan est prêt", text: `${meals} dans ta première semaine. Regarde ce que ça donne, puis prépare la prochaine.`, href: "/app/progres#bilan", cta: "Voir mon bilan", more: { href: "/app/entrainement?vue=plans", label: "Planifier mes séances" } };
  }
}

/** Aujourd'hui, during the first week only: the seven days, and one suggestion that follows what the member really did. */
export function FirstWeekCard({ week, onHide }: { week: FirstWeek; onHide: () => void }) {
  const c = content(week);
  const today = addDays(week.from, week.day - 1);
  return (
    <section aria-labelledby="premiere-semaine" data-first-week={week.step} className="app-rise relative mb-4 rounded-[28px] border border-spruce/[0.07] bg-white/90 p-5 lg:mb-5">
      <div className="flex items-start justify-between gap-3">
        <p className="pt-0.5 text-[12px] font-bold uppercase tracking-[0.12em] text-leaf-dark">Ta première semaine{week.day <= DAYS ? ` · jour ${week.day} sur ${DAYS}` : ""}</p>
        <button type="button" onClick={onHide} aria-label="Masquer ma première semaine" className="-mr-2.5 -mt-3 grid h-11 w-11 shrink-0 place-items-center rounded-full text-spruce/60 hover:bg-spruce/5"><Ico d="M6 6l12 12M18 6 6 18" size={18} /></button>
      </div>
      <div className="lg:flex lg:items-center lg:gap-8">
        <div className="min-w-0 lg:flex-1">
          <h2 id="premiere-semaine" className="font-display text-xl font-bold leading-tight">{c.title}</h2>
          <p className="mt-1 text-[15px] leading-snug text-spruce/75">{c.text}</p>
          <ol aria-label="Jours notés de ta première semaine" className="mt-4 flex max-w-sm justify-between gap-1">
            {Array.from({ length: DAYS }, (_, i) => addDays(week.from, i)).map((d) => {
              const on = week.active.includes(d), now = d === today;
              return (
                <li key={d} className="flex flex-col items-center gap-1">
                  <span className={`grid h-8 w-8 place-items-center rounded-full text-[13px] font-bold tabular-nums ${on ? "bg-leaf text-white" : now ? "border-2 border-leaf text-leaf-dark" : "bg-spruce/[0.06] text-spruce/65"}`}>{on ? <Ico d={ICONS.check} size={15} /> : fromISO(d).getDate()}</span>
                  <span aria-hidden className={`text-[12px] ${now ? "font-bold text-spruce" : "text-spruce/60"}`}>{fromISO(d).toLocaleDateString("fr-CA", { weekday: "narrow" }).toUpperCase()}</span>
                  <span className="sr-only">{fromISO(d).toLocaleDateString("fr-CA", { weekday: "long" })}{on ? ", noté" : now ? ", aujourd'hui" : ""}</span>
                </li>
              );
            })}
          </ol>
        </div>
        {c.href && (
          <div className="mt-4 flex flex-wrap items-center gap-2 lg:mt-0 lg:flex-col lg:items-stretch">
            <Link href={c.href} className="btn-primary min-h-12 flex-1 justify-center whitespace-nowrap !px-5 lg:flex-none">{c.cta}</Link>
            {c.more && <Link href={c.more.href} className="btn-ghost min-h-12 flex-1 justify-center whitespace-nowrap border-spruce/15 bg-white !px-4 lg:flex-none">{c.more.label}</Link>}
          </div>
        )}
      </div>
    </section>
  );
}

/**
 * Asked along with the page (ready: answered, or failed), so that the card never pushes the page down after the fact; then again when
 * something is noted on the page (a walk, a copied meal, a habit): the card follows at once.
 */
export function useFirstWeek(date: string, on: boolean, changed: unknown) {
  const [week, setWeek] = useState<FirstWeek | null>(null);
  const [hidden, setHidden] = useState(false);
  const [ready, setReady] = useState(false);
  const first = useRef(true);
  useEffect(() => { if (on) api.firstWeek(date).then((w) => { setWeek(w ?? null); offline.saveFirstWeek(!!w); }).catch(() => {}).finally(() => setReady(true)); }, [date, on]);
  useEffect(() => {
    if (!changed) return;
    if (first.current) { first.current = false; return; } // the page just arrived: asked above
    api.firstWeek(date).then((w) => setWeek(w ?? null)).catch(() => {});
  }, [date, changed]);
  const hide = () => { setHidden(true); api.hideFirstWeek().catch(() => {}); };
  return { week: hidden ? null : week, ready, hide };
}
