"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Dumbbell, ChevronRight } from "lucide-react";
import { useMe } from "@/components/MeProvider";
import { SportEditor } from "./SportEditor";
import { initialSport, nextDay, readSport, suggestions, type Sport } from "@/lib/sport";
import { EQUIPMENT_LABEL, LEVEL_LABEL, PLACE_LABEL, type ExerciseInfo, type TrainingPlace } from "@/lib/training";

function useSport(key: string) {
  const [profile, set] = useState<Sport | null | undefined>(undefined);
  useEffect(() => {
    const load = () => {
      try { set(readSport(localStorage.getItem(key))); } catch { set(null); }
    };
    load();
    window.addEventListener("storage", load);
    return () => window.removeEventListener("storage", load);
  }, [key]);
  return [profile, set] as const;
}

const keyOf = (id: string) => "iam-sport-v1-" + id;

export function SportCard({ view, free = false }: { view: "today" | "profile" | "signup"; free?: boolean }) {
  const { me } = useMe();
  return me ? <Card key={me.id} storageKey={keyOf(me.id)} view={view} free={free} /> : null;
}

function Card({ storageKey, view, free }: { storageKey: string; view: string; free: boolean }) {
  const [profile, set] = useSport(storageKey);
  const [open, show] = useState(false);
  const [hidden, hide] = useState(false);
  const [error, fail] = useState("");
  const close = useCallback(() => { show(false); fail(""); }, []);
  useEffect(() => {
    try { hide(localStorage.getItem(storageKey + "-later") === "1"); } catch { /* optional */ }
  }, [storageKey]);
  if (profile === undefined || (view === "today" && !profile && hidden)) return null;
  function write(value: Sport | null) {
    try {
      if (value) localStorage.setItem(storageKey, JSON.stringify(value));
      else localStorage.removeItem(storageKey);
      set(value);
      close();
    } catch { fail("Le stockage est bloqué dans ce navigateur. Tes préférences n’ont pas changé."); }
  }
  const day = profile && nextDay(profile.days, new Date());
  return <section aria-label="Profil sportif" className="my-4 rounded-[24px] bg-white p-4 shadow-sm ring-1 ring-spruce/10">
    <div className="flex items-start gap-3">
      <span className="grid size-11 shrink-0 place-items-center rounded-2xl" style={{background:"#d2fc8f", color:"#12372a"}}><Dumbbell aria-hidden size={22}/></span>
      <div className="min-w-0">
        <h2 className="font-display text-xl font-bold">{profile ? "Ton profil sportif" : "Où aimes-tu bouger?"}</h2>
        <p className="mt-1 text-sm">{profile
          ? [profile.places.map(x => PLACE_LABEL[x]).join(", "), LEVEL_LABEL[profile.level], profile.minutes + (profile.minutes === 60 ? " min et +" : " min"), day ? "Prochaine dispo · " + day : "Horaire flexible"].join(" · ")
          : "Choisis tes lieux et ton matériel pour découvrir des exercices adaptés. C’est facultatif."}</p>
      </div>
    </div>
    <div className="mt-3 flex flex-wrap items-center gap-x-4">
      {profile && free && <Link href="/app/entrainement?vue=exercices" className="btn-primary inline-flex min-h-12 items-center">Explorer les exercices<ChevronRight aria-hidden size={16}/></Link>}
      <button type="button" className="min-h-12 font-semibold text-leaf-dark underline underline-offset-4" onClick={() => show(true)}>
        {profile ? "Modifier mon profil sportif" : "Créer mon profil sportif"}
      </button>
      {view === "today" && !profile && <button type="button" className="min-h-12 text-sm" onClick={() => {
        hide(true);
        try { localStorage.setItem(storageKey + "-later", "1"); } catch { /* session only */ }
      }}>Masquer</button>}
    </div>
    {open && <SportEditor initial={profile ?? initialSport} close={close} save={write} error={error}
      remove={profile ? () => { if (window.confirm("Effacer les préférences sportives sur cet appareil?")) write(null); } : undefined} />}
  </section>;
}

export function SportIdeas({ list, pick }: { list: ExerciseInfo[]; pick: (e: ExerciseInfo) => void }) {
  const { me } = useMe();
  const [profile] = useSport(keyOf(me.id));
  const [selected, change] = useState<TrainingPlace | null>(null);
  if (!profile) return null;
  const place = selected && profile.places.includes(selected) ? selected : profile.places[0];
  const ideas = suggestions(profile, place, list);
  return <section aria-label="Idées selon ton profil" className="mb-5 rounded-[24px] p-5" style={{background:"#12372a", color:"#f5fbf0"}}>
    <h2 className="font-display text-xl font-bold" style={{color:"#d2fc8f"}}>Des idées pour toi</h2>
    <p className="mt-1 text-sm">{LEVEL_LABEL[profile.level]} · {profile.minutes} min{profile.minutes === 60 && " et +"} disponibles</p>
    <div className="mt-3 flex flex-wrap gap-2">{profile.places.map(x => <button key={x} type="button" aria-pressed={place === x} onClick={() => change(x)}
      className="min-h-11 rounded-full border px-3 text-sm font-bold" style={place === x ? {background:"#d2fc8f", color:"#12372a"} : undefined}>{PLACE_LABEL[x]}</button>)}</div>
    {ideas.map(e => <button key={e.id} type="button" className="mt-3 flex min-h-12 w-full items-center justify-between gap-2 border-t border-white/25 pt-3 text-left" onClick={() => pick(e)}>
      <span className="min-w-0 [overflow-wrap:anywhere]"><b>{e.name}</b><span className="block text-sm">{EQUIPMENT_LABEL[e.equipment]}</span></span><ChevronRight className="shrink-0" aria-hidden size={18}/>
    </button>)}
    {!ideas.length && <p className="mt-3">Aucun exercice trouvé pour ce matériel et ce niveau.</p>}
    <Link className="mt-3 inline-flex min-h-11 items-center text-sm underline" href="/app/profil">Revoir mes préférences</Link>
  </section>;
}
