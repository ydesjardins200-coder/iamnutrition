"use client";

import { useEffect, useState } from "react";
import { ErrorNote, PageHead, Spinner } from "@/components/app/ui";
import { adminApi, type AuditEntry } from "@/lib/api";

const ACTION: Record<string, string> = {
  "role.add": "a donné l'accès",
  "role.remove": "a retiré l'accès",
  "template.publish": "a publié le plan type",
  "template.unpublish": "a retiré de la vitrine le plan type",
  "template.delete": "a supprimé le plan type",
  "premium.offer": "a offert Premium à",
  "premium.revoke": "a retiré le Premium offert à",
  "member.password-reset": "a envoyé un lien de mot de passe à",
  "member.delete": "a supprimé le compte",
  "tester.create": "a créé le compte testeur",
  "tester.mark": "a marqué comme testeur",
  "tester.unmark": "a retiré l'étiquette testeur de",
  "tester.delete-all": "a supprimé",
  "feature.free": "a rendu gratuit",
  "feature.premium": "a réservé à Premium",
  "feature.limit": "a changé la limite par jour de",
  "food.edit": "a modifié l'aliment",
  "food.create": "a ajouté l'aliment",
  "seed.recipes": "a ajouté",
  "seed.recipes.publish": "a publié",
  "billing.refund": "a remboursé",
  "billing.cancel": "a annulé l'abonnement de",
  "billing.resume": "a retiré l'annulation de l'abonnement de",
  "shop.product.create": "a ajouté à la boutique",
  "shop.product.edit": "a modifié le produit",
  "shop.settings": "a modifié la livraison ·",
  "broadcast.send": "a envoyé la notification",
  "broadcast.result": "· notification reçue :",
  "recipe.create": "a créé la recette",
  "recipe.delete": "a supprimé la recette",
  "food.delete": "a supprimé l'aliment",
  "recipe.edit": "a modifié la recette",
  "coach.edit": "a réécrit le conseil du coach",
  "training-program.create": "a créé le programme",
  "training-program.edit": "a modifié le programme",
  "training-program.delete": "a supprimé le programme",
  "studio.copy": "a créé en brouillon",
  "studio.review": "a soumis à la révision",
  "studio.changes": "a demandé des corrections à",
  "studio.approved": "a approuvé",
};
/** Why a correction was asked for (Admin › Studio). */
const REASON: Record<string, string> = { content: "contenu à compléter", dose: "quantités à revoir", photo: "visuels à revoir", author: "attribution ou qualifications à vérifier" };
const ROLE: Record<string, string> = { admin: "Admin", content: "Contenu", pro: "Pro" };

/** Who did what, and when (Law 25: no health data here). */
export default function AuditPage() {
  const [list, setList] = useState<AuditEntry[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => { adminApi.audit().then(setList).catch(() => setError("Impossible de charger le journal.")); }, []);
  const day = (s: string) => new Date(s).toLocaleDateString("fr-CA", { weekday: "long", day: "numeric", month: "long" });
  return (
    <>
      <PageHead title="Journal des actions" sub="Les 200 dernières actions de l'équipe." />
      {error && <ErrorNote>{error}</ErrorNote>}
      {!list ? <Spinner /> : list.length === 0 ? <p className="rounded-2xl bg-white px-4 py-5 text-spruce/65">Aucune action pour l&apos;instant.</p> : (
        <ol className="space-y-2">
          {list.map((a, i) => {
            const newDay = i === 0 || day(list[i - 1].at) !== day(a.at);
            return (
              <li key={`${a.at}-${i}`}>
                {newDay && <p className="mb-2 mt-4 text-xs font-bold uppercase tracking-[0.08em] text-spruce/50 first-letter:uppercase">{day(a.at)}</p>}
                <div className="flex items-baseline gap-3 rounded-2xl bg-white px-4 py-3 ring-1 ring-spruce/[0.05]">
                  <time className="shrink-0 text-[13px] tabular-nums text-spruce/50" dateTime={a.at}>{new Date(a.at).toLocaleTimeString("fr-CA", { hour: "2-digit", minute: "2-digit" })}</time>
                  <p className="min-w-0 text-[15px]">
                    <b>{a.actorEmail}</b> {ACTION[a.action] ?? a.action}{a.details && a.action.startsWith("role.") ? ` ${ROLE[a.details] ?? a.details}` : ""} {a.action.startsWith("role.") ? "à" : ""} <b>{a.target}</b>
                    {a.details && !a.action.startsWith("role.") && <span className="text-spruce/60"> ({a.action === "studio.changes" ? REASON[a.details] ?? a.details : a.details})</span>}
                  </p>
                </div>
              </li>
            );
          })}
        </ol>
      )}
    </>
  );
}
