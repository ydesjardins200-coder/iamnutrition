"use client";

import { useEffect, useState } from "react";
import { ICONS, Ico, Spinner } from "@/components/app/ui";
import { contentApi } from "@/lib/api";

/** Photos already in the library: search by subject, tap to use. */
export function PhotoPicker({ value, name, onPick, allowUrl = false }: { value: string | null; name: string; onPick: (url: string | null) => void; allowUrl?: boolean }) {
  const [q, setQ] = useState(name.split(/[ ,(]/)[0] ?? "");
  const [list, setList] = useState<{ url: string; foods: number }[] | null>(null);
  useEffect(() => { const t = setTimeout(() => contentApi.photos(q).then(setList).catch(() => setList([])), 250); return () => clearTimeout(t); }, [q]);
  return (
    <section className="rounded-[24px] bg-white p-5 ring-1 ring-spruce/[0.05]">
      <h2 className="font-display text-lg font-bold">Photo</h2>
      <div className="mt-3 flex items-center gap-3">
        {value
          // eslint-disable-next-line @next/next/no-img-element
          ? <img src={value} alt="" className="h-24 w-24 rounded-2xl object-cover" />
          : <span className="grid h-24 w-24 place-items-center rounded-2xl bg-spruce/[0.05] text-[12px] text-spruce/50">Aucune</span>}
        {value && <button type="button" onClick={() => onPick(null)} className="min-h-10 rounded-full px-3 text-sm font-semibold text-[#a3321f]">Retirer</button>}
      </div>
      {allowUrl && (
        <label className="mt-4 block text-sm font-bold" htmlFor="photo-url">Chemin ou adresse de la photo
          <input id="photo-url" value={value ?? ""} onChange={(e) => onPick(e.target.value.trim() || null)} placeholder="/recettes/bol-poulet.webp"
            className="mt-1.5 block h-11 w-full rounded-xl border border-spruce/15 bg-white px-3 text-sm outline-none focus:border-leaf" />
          <span className="mt-1 block text-[12px] font-normal text-spruce/55">Ou choisis une photo d&apos;aliment ci-dessous.</span>
        </label>
      )}
      <label className="relative mt-4 block" htmlFor="photo-search">
        <span className="sr-only">Chercher une photo</span>
        <Ico d={ICONS.search} size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-spruce/45" />
        <input id="photo-search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="riz, poulet, pomme…" className="h-11 w-full rounded-xl border border-spruce/15 bg-white pl-9 pr-3 text-base outline-none focus:border-leaf" />
      </label>
      {!list ? <Spinner /> : list.length === 0 ? <p className="mt-3 text-sm text-spruce/60">Aucune photo pour « {q} ».</p> : (
        <ul className="mt-3 grid grid-cols-4 gap-2">
          {list.map((p) => (
            <li key={p.url}>
              <button type="button" onClick={() => onPick(p.url)} aria-pressed={value === p.url} title={`${p.url.replace("/aliments/", "").replace(".webp", "")} · ${p.foods} aliments`}
                className={`block overflow-hidden rounded-xl ring-2 ${value === p.url ? "ring-leaf" : "ring-transparent hover:ring-spruce/20"}`}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={p.url.replace("/aliments/", "/aliments/s/")} alt={p.url.replace("/aliments/", "").replace(".webp", "").replaceAll("-", " ")} loading="lazy" className="aspect-square w-full object-cover" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

