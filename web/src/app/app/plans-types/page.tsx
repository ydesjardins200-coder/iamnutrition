"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Card, EmptyState, ErrorNote, ICONS, Ico, PageHead, Spinner, nf0 } from "@/components/app/ui";
import { Welcome } from "@/components/app/Welcome";
import { useMe } from "@/components/MeProvider";
import { SplitBar } from "@/components/plans/SplitBar";
import { GOAL_ICON, expectedText } from "@/components/plans/templates";
import { ApiError, api, templateApi, type TemplateCard, type UnitSystem } from "@/lib/api";

/** Plan templates written by Dom, with portions scaled to the member's targets (Premium). */
export default function TemplatesPage() {
  const { me } = useMe();
  const [list, setList] = useState<TemplateCard[] | null>(null);
  const [unit, setUnit] = useState<UnitSystem>("Imperial");
  const [locked, setLocked] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!me.hasProfile) return;
    templateApi.list().then(setList).catch((e) => (e instanceof ApiError && e.status === 403 ? setLocked(true) : setError("Impossible de charger les plans types.")));
    api.getProfile().then((p) => setUnit(p.unitSystem ?? "Imperial")).catch(() => {});
  }, [me.hasProfile]);

  if (!me.hasProfile) return <Welcome />;
  return (
    <>
      <Link href="/app/plans" className="mb-3 inline-flex min-h-10 items-center gap-1 text-sm font-semibold text-leaf"><Ico d={ICONS.chevL} size={16} />Mes plans</Link>
      <PageHead title="Plans types" sub="Des plans prêts à suivre, conçus par Dom. Les portions s'ajustent à tes calories et à tes macros." />
      {locked ? <Locked /> : error ? <ErrorNote>{error}</ErrorNote> : !list ? <Spinner /> : list.length === 0 ? (
        <EmptyState icon={ICONS.plan} title="Bientôt ici">Dom prépare les premiers plans types. Ils apparaîtront ici dès qu&apos;ils seront publiés.</EmptyState>
      ) : (
        <>
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {list.map((t, i) => (
              <Link key={t.id} href={`/app/plans-types/${t.id}`}
                className={`group block rounded-[24px] border bg-white/90 p-5 shadow-[0_18px_40px_-30px_rgba(18,55,42,.55)] transition hover:border-leaf/50 ${i === 0 ? "border-leaf/40" : "border-white/80"}`}>
                <div className="flex items-center gap-3">
                  <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-sprout-2 text-leaf-dark"><Ico d={GOAL_ICON[t.goal]} size={22} /></span>
                  <div className="min-w-0 flex-1">
                    <h2 className="truncate font-display text-xl font-bold">{t.name}</h2>
                    <p className="truncate text-sm text-spruce/65">{t.summary}</p>
                  </div>
                  <Ico d={ICONS.chevR} size={18} className="shrink-0 text-spruce/35 transition group-hover:translate-x-0.5 group-hover:text-leaf" />
                </div>
                <SplitBar className="mt-4" protein={t.proteinPct} carb={t.carbPct} fat={t.fatPct} />
                <div className="mt-4 border-t border-spruce/[0.07] pt-3 text-sm">
                  <span className="text-spruce/60">À quoi t&apos;attendre : </span><b>{expectedText(t.goal, t.personal, unit)}</b>
                  {t.personal && <p className="mt-0.5 text-xs text-spruce/55">Pour toi : {nf0.format(t.personal.targetKcal)} kcal par jour</p>}
                </div>
              </Link>
            ))}
          </div>
          <p className="mt-5 max-w-2xl text-sm text-spruce/60">Les résultats sont des estimations et varient d&apos;une personne à l&apos;autre. Ces plans ne remplacent pas un suivi pour une condition médicale.</p>
        </>
      )}
    </>
  );
}

function Locked() {
  return (
    <Card className="max-w-2xl">
      <span className="inline-flex rounded-full bg-[#fcefd6] px-3 py-1 text-sm font-semibold text-[#7a4c0c]">Premium</span>
      <h2 className="mt-3 font-display text-2xl font-bold">Des plans prêts à suivre, ajustés à tes cibles</h2>
      <p className="mt-2 text-spruce/75">Perte de poids, musculation, cardio, maintien : choisis un plan conçu par Dom, et les portions s&apos;ajustent à tes calories et à tes macros.</p>
      <Link href="/app/abonnement" className="btn-primary mt-5 min-h-12 !px-6">Voir les forfaits Premium</Link>
    </Card>
  );
}
