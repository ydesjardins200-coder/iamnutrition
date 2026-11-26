"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Card, EmptyState, ErrorNote, ICONS, Ico, PageHead, Spinner, nf0 } from "@/components/app/ui";
import { Welcome } from "@/components/app/Welcome";
import { useMe } from "@/components/MeProvider";
import { PhotoCard, type Tone } from "@/components/app/PhotoCard";
import { TEMPLATE_GOAL_LABEL } from "@/lib/labels";
import { GOAL_ICON, expectedText } from "@/components/plans/templates";
import { ApiError, api, templateApi, type TemplateCard, type TemplateGoal, type UnitSystem } from "@/lib/api";

const TONE: Record<TemplateGoal, Tone> = { WeightLoss: "coral", Muscle: "plum", Cardio: "amber", Maintain: "leaf", Energy: "teal" };

/** Goal, then what stands out in the macros (at most 3 tags). */
function templateTags(t: TemplateCard) {
  const tags = [TEMPLATE_GOAL_LABEL[t.goal]];
  if (t.proteinPct >= 30) tags.push("Protéines+");
  if (t.carbPct <= 30) tags.push("Faible en glucides");
  else if (t.carbPct >= 50) tags.push("Riche en glucides");
  if (t.fatPct >= 35) tags.push("Bons gras");
  return tags.slice(0, 3);
}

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
      <PageHead title="Plans types" sub="Des plans prêts à suivre, préparés par I AM NUTRITION. Les portions s'ajustent à tes calories et à tes macros." />
      {locked ? <Locked /> : error ? <ErrorNote>{error}</ErrorNote> : !list ? <Spinner /> : list.length === 0 ? (
        <EmptyState icon={ICONS.plan} title="Bientôt ici">Dom prépare les premiers plans types. Ils apparaîtront ici dès qu&apos;ils seront publiés.</EmptyState>
      ) : (
        <>
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {list.map((t, i) => (
              <div key={t.id} className="app-rise" style={{ animationDelay: `${i * 0.05}s` }}>
                <PhotoCard href={`/app/plans-types/${t.id}`} image={t.imageUrl} tone={TONE[t.goal]} icon={GOAL_ICON[t.goal]}
                  tags={templateTags(t)} title={t.name}
                  meta={[
                    { icon: ICONS.planMeal, text: t.kind === "Weekly" ? "7 jours" : "1 journée" },
                    { icon: GOAL_ICON[t.goal], text: expectedText(t.goal, t.personal, unit) },
                    ...(t.personal ? [{ icon: ICONS.flame, text: `${nf0.format(t.personal.targetKcal)} kcal/jour` }] : []),
                  ]} />
                <p className="mt-2 px-1 text-sm text-spruce/65">{t.summary}</p>
              </div>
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
      <p className="mt-2 text-spruce/75">Perte de poids, musculation, cardio, maintien : choisis un plan préparé par I AM NUTRITION, et les portions s&apos;ajustent à tes calories et à tes macros.</p>
      <Link href="/app/abonnement" className="btn-primary mt-5 min-h-12 !px-6">Voir les forfaits Premium</Link>
    </Card>
  );
}
