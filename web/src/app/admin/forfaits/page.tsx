"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ErrorNote, ICONS, Ico, PageHead, Skeleton } from "@/components/app/ui";
import { PromptsAdmin } from "@/components/admin/PromptsAdmin";
import { adminApi, type FeatureSettingDto } from "@/lib/api";

/** Free or Premium, feature by feature, and the daily limits of the AI features. Prices stay in Stripe. */
export default function PlansAccessPage() {
  const [list, setList] = useState<FeatureSettingDto[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);
  const load = () => adminApi.features().then(setList).catch(() => setError("Impossible de charger les forfaits."));
  useEffect(() => { load(); }, []);
  useEffect(() => { if (!saved) return; const t = setTimeout(() => setSaved(null), 2500); return () => clearTimeout(t); }, [saved]);

  async function save(f: FeatureSettingDto, premium: boolean, limit: number | null) {
    setError(null);
    setList((l) => l?.map((x) => (x.code === f.code ? { ...x, premium, dailyLimit: limit } : x)) ?? null);
    try { await adminApi.setFeature(f.code, premium, limit); setSaved(f.code); }
    catch (e) { setError(e instanceof Error ? e.message : "Le changement n'a pas fonctionné."); load(); }
  }

  return (
    <>
      <PageHead title="Forfaits" sub="Ce que les membres gratuits peuvent utiliser. Le changement s'applique en moins d'une minute, sans mise à jour de l'app." />
      {error && <ErrorNote>{error}</ErrorNote>}
      <div className="mb-5 flex flex-wrap items-center gap-3 rounded-[22px] bg-white/80 p-4 text-sm text-spruce/70 ring-1 ring-spruce/[0.05]">
        <Ico d={ICONS.bulb} size={18} className="shrink-0 text-[#8a5410]" />
        <span className="min-w-0 flex-1">Toujours gratuits : journal, recherche et scan, entraînement (journal), progrès, story de la semaine, badges, vitrine des plans types. Les prix (9,99 $, 49,99 $, 79,99 $) se changent dans Stripe.</span>
        <a href="https://dashboard.stripe.com/products" target="_blank" rel="noopener" className="inline-flex items-center gap-1 font-semibold text-leaf">Prix dans Stripe<Ico d="M7 17 17 7M8 7h9v9" size={14} /></a>
      </div>
      {!list ? <div className="space-y-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-[96px] !rounded-[22px]" />)}</div> : (
        <ul className="space-y-3">
          {list.map((f) => <FeatureRow key={f.code} f={f} saved={saved === f.code} onSave={(p, l) => save(f, p, l)} />)}
        </ul>
      )}
      <PromptsAdmin />
      <p className="mt-5 text-sm text-spruce/60">Chaque changement est inscrit au <Link href="/admin/journal" className="font-semibold text-leaf underline">journal des actions</Link>.</p>
    </>
  );
}

function FeatureRow({ f, saved, onSave }: { f: FeatureSettingDto; saved: boolean; onSave: (premium: boolean, limit: number | null) => void }) {
  const [limit, setLimit] = useState(f.dailyLimit?.toString() ?? "");
  const changed = f.premium !== f.defaultPremium || (f.dailyLimit ?? null) !== (f.defaultLimit ?? null);
  const n = Number(limit);
  const valid = f.dailyLimit === null || (Number.isInteger(n) && n >= 1 && n <= 500);
  return (
    <li className="flex flex-wrap items-center gap-4 rounded-[22px] bg-white p-4 ring-1 ring-spruce/[0.05] sm:p-5">
      <div className="min-w-0 flex-1 basis-64">
        <p className="flex flex-wrap items-center gap-2 font-bold">{f.label}
          {changed && <span className="rounded-full bg-spruce/[0.06] px-2 py-0.5 text-[11px] font-semibold text-spruce/60">Modifié</span>}
          {saved && <span role="status" className="text-[12px] font-semibold text-leaf">Enregistré</span>}
        </p>
        <p className="text-sm text-spruce/60">{f.description}</p>
      </div>
      {f.dailyLimit !== null && (
        <label className="flex items-center gap-2 text-sm text-spruce/70" htmlFor={`limit-${f.code}`}>
          <input id={`limit-${f.code}`} inputMode="numeric" value={limit} onChange={(e) => setLimit(e.target.value.replace(/\D/g, ""))}
            onBlur={() => valid && n !== f.dailyLimit && onSave(f.premium, n)} aria-invalid={!valid}
            className={`h-11 w-20 rounded-xl border bg-white px-3 text-center text-base tabular-nums ${valid ? "border-spruce/15" : "border-[#b23a2b]"}`} />
          par jour
        </label>
      )}
      <div role="radiogroup" aria-label={`Accès : ${f.label}`} className="grid grid-cols-2 gap-1 rounded-full bg-spruce/[0.05] p-1">
        {([[false, "Gratuit"], [true, "Premium"]] as const).map(([p, l]) => (
          <button key={l} type="button" role="radio" aria-checked={f.premium === p} onClick={() => f.premium !== p && onSave(p, f.dailyLimit === null ? null : valid ? n : f.dailyLimit)}
            className={`min-h-10 rounded-full px-4 text-sm font-bold transition-colors ${f.premium === p ? (p ? "bg-citrus text-[#3a2204]" : "bg-white text-leaf-dark shadow-sm") : "text-spruce/55"}`}>{l}</button>
        ))}
      </div>
    </li>
  );
}
