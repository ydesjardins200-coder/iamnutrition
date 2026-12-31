"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ICONS, Ico } from "@/components/app/ui";
import { healthApi, type HealthCheck } from "@/lib/health";

/** Exercise side of the health check: a caution after a "yes", or an invitation to fill it in. Nothing when all is fine. */
export function HealthBanner({ onReady }: { onReady?: (ready: boolean) => void } = {}) {
  const [hc, setHc] = useState<HealthCheck | null>(null);
  useEffect(() => {
    let live = true;
    onReady?.(false);
    healthApi.get().then(data => {
      if (!live) return;
      setHc(data);
      onReady?.(!!data.checkedAt && !data.exerciseCaution);
    }).catch(() => { if (live) onReady?.(false); });
    return () => { live = false; };
  }, [onReady]);
  if (!hc || (hc.checkedAt && !hc.exerciseCaution)) return null;
  return hc.exerciseCaution ? (
    <p role="status" className="app-rise mb-4 flex items-start gap-3 rounded-2xl bg-[#fcefd6] px-4 py-3 text-sm text-[#5c3a0a]">
      <Ico d={ICONS.shield} size={18} className="mt-0.5 shrink-0" />
      <span><strong>Selon ton bilan de santé, parle à ton médecin avant de commencer un nouveau programme.</strong> Choisis une intensité légère et arrête si tu ressens une douleur, un étourdissement ou un essoufflement anormal.</span>
    </p>
  ) : (
    <Link href="/app/sante" className="app-rise mb-4 flex items-start gap-3 rounded-2xl bg-[#e3f0fa] px-4 py-3 text-sm text-[#143a5c]">
      <Ico d={ICONS.shield} size={18} className="mt-0.5 shrink-0" />
      <span><strong>Remplis ton bilan de santé</strong> (une minute, oui ou non) avant de commencer un programme.</span>
    </Link>
  );
}
