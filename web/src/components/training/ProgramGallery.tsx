import { useState } from "react";
import Link from "next/link";
import { ArrowUpRight, Check, LockKeyhole, Search, SlidersHorizontal } from "lucide-react";
import { GOAL_LABEL, LEVEL_LABEL, PLACE_LABEL, type ProgramCard } from "@/lib/training";
import { PlanCover } from "./TrainingVisual";

const normalize = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().toLowerCase();
const author = (p: ProgramCard) => p.authorName?.trim() || "I AM NUTRITION";
const fields = ["place", "level", "access", "creator"] as const;
const labels = { place: "Lieu", level: "Niveau", access: "Accès", creator: "Créateur" };
const empty = { place: "", level: "", access: "", creator: "" };

function facets(p: ProgramCard) {
  return { place: PLACE_LABEL[p.place], level: LEVEL_LABEL[p.level], access: p.isFree ? "Gratuit" : "Premium", creator: author(p) };
}

export function ProgramGallery({ list }: { list: ProgramCard[] }) {
  const [goal, setGoal] = useState("");
  const [query, setQuery] = useState("");
  const [filters, setFilters] = useState(empty);
  const [open, setOpen] = useState(false);
  const active = fields.filter(k => filters[k]).length;
  const terms = normalize(query).split(/\s+/);
  const goals = [...new Set(list.map(p => p.goal))];
  const matches = list.filter(p => {
    const tags = facets(p);
    const text = normalize([p.name, p.summary, GOAL_LABEL[p.goal], ...Object.values(tags)].join(" "));
    return fields.every(k => !filters[k] || filters[k] === tags[k]) && terms.every(term => text.includes(term));
  });
  const results = matches.filter(p => !goal || p.goal === goal);
  const featured = results.find(p => !p.locked) ?? results[0];
  const rest = results.filter(p => p !== featured);
  const reset = () => { setGoal(""); setFilters(empty); setQuery(""); };

  return (
    <section aria-label="Catalogue des programmes" className="min-w-0">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-display text-2xl font-bold tracking-tight">Ton objectif</h2>
        <span role="status" className="text-sm font-semibold text-spruce/70">{results.length} programme{results.length !== 1 && "s"}</span>
      </div>
      <div role="group" aria-label="Objectif" className="mt-3 flex flex-wrap gap-1.5">
        {["", ...goals].map(g => (
          <button key={g} type="button" aria-pressed={goal === g} onClick={() => setGoal(g)}
            className={`min-h-11 rounded-full px-3 text-sm font-bold transition-colors sm:px-4 ${goal === g ? "bg-spruce text-white" : "bg-white ring-1 ring-spruce/10 hover:ring-leaf"}`}>
            {g ? GOAL_LABEL[g as ProgramCard["goal"]] : "Tous"}
          </button>
        ))}
      </div>
      <div className="mt-3 flex gap-2">
        <label className="flex min-w-0 flex-1 items-center gap-2 rounded-2xl bg-white px-3 ring-1 ring-spruce/10 focus-within:ring-2 focus-within:ring-leaf">
          <Search size={18} aria-hidden className="shrink-0" />
          <input type="search" aria-label="Chercher un programme ou un créateur" placeholder="Programme, créateur…" value={query}
            onChange={e => setQuery(e.target.value)} className="min-h-12 w-full min-w-0 bg-transparent text-base outline-none" />
        </label>
        <button type="button" aria-expanded={open} aria-controls="program-filters" onClick={() => setOpen(!open)}
          className="flex min-h-12 items-center gap-2 rounded-2xl bg-white px-3 text-sm font-bold ring-1 ring-spruce/10">
          <SlidersHorizontal size={17} aria-hidden />Filtres{active > 0 && ` (${active})`}
        </button>
      </div>
      <div id="program-filters" hidden={!open}>
        <div className="mt-3 grid grid-cols-2 gap-3 rounded-3xl bg-white p-4 lg:grid-cols-4">
          {fields.map(k => (
            <label key={k} className="min-w-0 text-sm font-bold">{labels[k]}
              <select value={filters[k]} onChange={e => setFilters({ ...filters, [k]: e.target.value })}
                className="mt-1 block min-h-11 w-full truncate rounded-xl border border-spruce/15 bg-white px-2 text-base font-normal">
                <option value="">Tous</option>
                {[...new Set(list.map(p => facets(p)[k]))].sort((a,b) => a.localeCompare(b,"fr")).map(v => <option key={v}>{v}</option>)}
              </select>
            </label>
          ))}
        </div>
      </div>
      {(active > 0 || goal || query) && <button type="button" className="min-h-11 text-sm font-bold text-leaf-dark underline underline-offset-4" onClick={reset}>Réinitialiser les filtres</button>}
      {featured ? (
        <ul className="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          <li className="col-span-full"><ProgramTile key={featured.id} p={featured} lead /></li>
          {rest.map(p => <li key={p.id}><ProgramTile p={p} /></li>)}
        </ul>
      ) : <p className="rounded-3xl bg-white p-6 text-center">Aucun programme ne correspond à ces critères. Essaie un autre objectif ou retire un filtre.</p>}
    </section>
  );
}

function ProgramTile({ p, lead = false }: { p: ProgramCard; lead?: boolean }) {
  const name = author(p);
  const initials = name === "I AM NUTRITION" ? "IAM" : name.split(/\s+/).slice(0, 2).map(word => word[0]).join("").toUpperCase();
  return (
    <Link href={`/app/entrainement/programmes/${p.id}`}
      className={`group grid h-full min-w-0 overflow-hidden rounded-[28px] shadow-sm ring-1 ring-spruce/10 transition-shadow hover:shadow-lg focus-visible:outline-2 ${lead ? "bg-spruce text-white md:grid-cols-2" : "grid-rows-[auto_1fr] bg-white"}`}>
      <div className={`relative overflow-hidden [&>span:first-child]:mb-0 [&>span:first-child]:h-full [&>span:first-child]:rounded-none motion-safe:[&_img]:transition-transform motion-safe:[&_img]:duration-500 motion-safe:group-hover:[&_img]:scale-105 ${lead ? "aspect-[2/1] md:aspect-auto md:min-h-72" : "aspect-[2/1]"}`}>
        <PlanCover plan={p} />
        <span className="absolute left-4 top-4 flex items-center gap-1.5 rounded-full bg-black/75 px-3 py-1.5 text-xs font-bold text-white">
          {p.locked ? <LockKeyhole size={13} aria-hidden /> : <Check size={14} aria-hidden />}
          {p.isFree ? "Gratuit" : p.locked ? "Premium" : "Premium inclus"}
        </span>
      </div>
      <div className={`flex min-w-0 flex-col p-5 [overflow-wrap:anywhere] ${lead ? "md:justify-center md:p-7" : ""}`}>
        <p className={`text-xs font-bold uppercase tracking-wider ${lead ? "text-[#d2fc8f]" : "text-leaf-dark"}`}>{GOAL_LABEL[p.goal]} · {LEVEL_LABEL[p.level]} · {PLACE_LABEL[p.place]}</p>
        <h3 className={`mt-2 font-display font-bold leading-tight ${lead ? "text-3xl" : "text-xl"}`}>{p.name}</h3>
        <p className="mt-2 text-sm font-semibold">{p.weeks} semaine{p.weeks > 1 && "s"} · {p.sessionsPerWeek} séance{p.sessionsPerWeek > 1 && "s"} par semaine</p>
        {p.summary && <p className="mt-2 line-clamp-2 text-sm opacity-80">{p.summary}</p>}
        <div className={lead ? "mt-5" : "mt-auto pt-5"}>
          <div className="flex items-center gap-2 border-t border-current/15 pt-4">
            {/* Inline colour: the dark theme turns the class text-[#12372a] into a light text, invisible on lime. */}
            <span aria-hidden style={{ color: "#12372a" }} className="grid size-9 shrink-0 place-items-center rounded-full bg-[#d2fc8f] text-xs font-bold">{initials}</span>
            <span className="flex-1 text-sm font-semibold">{name}</span>
            <span className="sr-only">Voir le programme</span><ArrowUpRight size={22} aria-hidden />
          </div>
        </div>
      </div>
    </Link>
  );
}
