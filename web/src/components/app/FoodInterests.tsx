"use client";

import { useCallback, useEffect, useState } from "react";
import { Check, Salad } from "lucide-react";
import { useMe } from "@/components/MeProvider";
import { Sheet } from "@/components/app/ui";
import { cooking, diets, food, keys, readFood, type FoodTopic } from "@/lib/topics";

export function FoodInterests() {
  const { me } = useMe();
  return <Preferences key={me.id} storageKey={"iam-food-topics-v1-" + me.id} />;
}

function Preferences({ storageKey }: { storageKey: string }) {
  const [saved, setSaved] = useState<FoodTopic[]>([]);
  const [draft, setDraft] = useState<FoodTopic[] | null>(null);
  const [error, fail] = useState(false);
  const close = useCallback(() => { setDraft(null); fail(false); }, []);
  useEffect(() => {
    const load = () => {
      try { setSaved(readFood(localStorage.getItem(storageKey))); } catch { setSaved([]); }
    };
    load();
    window.addEventListener("storage", load);
    return () => window.removeEventListener("storage", load);
  }, [storageKey]);

  function save(values: FoodTopic[]) {
    try {
      if (values.length) localStorage.setItem(storageKey, JSON.stringify(values));
      else localStorage.removeItem(storageKey);
      setSaved(values);
      close();
    } catch { fail(true); }
  }
  const choices = (topics: FoodTopic[]) => <div className="mt-3 flex flex-wrap gap-2">{topics.map(id => {
    const active = draft?.includes(id);
    return <button type="button" key={id} aria-pressed={!!active}
      className="app-press inline-flex min-h-12 items-center gap-2 rounded-2xl border px-3 py-2 text-sm font-semibold"
      style={active ? { background: "#d2fc8f", borderColor: "#84aa52", color: "#12372a" } : { borderColor: "currentColor" }}
      onClick={() => setDraft(current => current?.includes(id) ? current.filter(x => x !== id) : [...(current ?? []), id])}>
      {food[id]}{active && <Check size={16} aria-hidden />}
    </button>;
  })}</div>;

  return <section aria-label="Intérêts alimentaires" className="my-4 rounded-[24px] bg-white p-4 shadow-sm ring-1 ring-spruce/10">
    <div className="flex items-start gap-3">
      <span className="grid size-11 shrink-0 place-items-center rounded-2xl" style={{ background: "#ffe2ad", color: "#5f3619" }}><Salad aria-hidden size={22}/></span>
      <div className="min-w-0">
        <h2 className="font-display text-xl font-bold">Dans ton assiette</h2>
        <p className="mt-1 text-sm" aria-live="polite">{saved.length ? saved.map(x => food[x]).join(" · ") : "Quels styles de cuisine et idées de repas t’intéressent? C’est facultatif."}</p>
      </div>
    </div>
    <button type="button" className="mt-2 min-h-12 font-semibold text-leaf-dark underline underline-offset-4" onClick={() => setDraft(saved)}>
      {saved.length ? "Modifier mes intérêts alimentaires" : "Choisir mes intérêts alimentaires"}
    </button>
    <Sheet open={draft !== null} onClose={close} title="Dans ton assiette">
      <h3 className="font-display text-xl font-bold">Quels styles veux-tu explorer?</h3>
      <p className="mt-1 text-sm">Tu peux en choisir plusieurs, même si tu ne les suis pas au quotidien.</p>
      {choices(keys(diets))}
      <h3 className="mt-6 font-display text-xl font-bold">Tes envies en cuisine</h3>
      {choices(keys(cooking))}
      <p className="mt-5 rounded-2xl bg-sprout-2 p-4 text-sm">Ces intérêts sont enregistrés dans ce navigateur seulement. Ils ne changent pas tes menus ni tes cibles et ne filtrent pas les allergènes.</p>
      {error && <p role="alert">Stockage indisponible. Tes choix n’ont pas changé.</p>}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
        <button type="button" className="min-h-12 px-2 font-semibold" onClick={close}>Annuler</button>
        <button type="button" className="btn-primary min-h-12" onClick={() => save(draft ?? [])}>Enregistrer ici</button>
      </div>
      {!!saved.length && <button type="button" className="mt-2 min-h-11 text-sm underline" onClick={() => save([])}>Effacer mes intérêts alimentaires</button>}
    </Sheet>
  </section>;
}
