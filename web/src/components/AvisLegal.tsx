/** Dom's legal notice (text given at the meeting of December 1, 2026), shown on the site, in the app and at sign-up. */
export function AvisLegal({ compact = false }: { compact?: boolean }) {
  return (
    <div className={compact ? "space-y-2 text-[13px] leading-relaxed" : "space-y-4"}>
      <p>
        Aucune application ni information en ligne ne peut remplacer l&apos;expertise et le jugement d&apos;un professionnel de la santé.
        Les informations partagées sont fournies à titre informatif seulement.
      </p>
      <p>
        <strong>Avis important :</strong> Aucune application, aucun outil numérique ni aucune information obtenue en ligne ne peut remplacer
        l&apos;expertise, le jugement et l&apos;évaluation personnalisée d&apos;un professionnel de la santé. Les informations partagées ici sont
        fournies à titre éducatif et informatif uniquement et ne constituent en aucun cas un diagnostic, une consultation ou une recommandation
        médicale. Pour toute question concernant votre état de santé, veuillez toujours consulter un professionnel de la santé qualifié.
      </p>
    </div>
  );
}

/** The question set of the health check, yes/no buttons per question (sign-up and "Mon bilan de santé"). */
export function YesNo({ label, value, onChange, id, missing = false }: {
  label: string; value: boolean | undefined; onChange: (v: boolean) => void;
  /** Lets a form bring the question into view (focus goes to its "Oui"). */
  id?: string;
  /** Asked to answer, and still waiting for it. */
  missing?: boolean;
}) {
  const btn = (on: boolean) => `min-h-11 min-w-[56px] rounded-xl px-3 text-sm font-bold transition-colors ${on ? "bg-spruce text-white" : "bg-white text-spruce ring-1 ring-spruce/15 hover:ring-spruce/40"}`;
  return (
    <div id={id} className={`flex items-center gap-3 rounded-2xl bg-white p-3 pl-4 ${missing ? "ring-2 ring-[#a3321f]" : "ring-1 ring-spruce/[0.06]"}`}>
      <p className="flex-1 text-[14.5px] leading-snug">{label}{missing && <span className="mt-0.5 block text-[13px] font-bold text-[#a3321f]">Réponse manquante</span>}</p>
      <div role="group" aria-label={label} className="flex shrink-0 gap-1.5">
        <button type="button" aria-pressed={value === true} onClick={() => onChange(true)} className={btn(value === true)}>Oui</button>
        <button type="button" aria-pressed={value === false} onClick={() => onChange(false)} className={btn(value === false)}>Non</button>
      </div>
    </div>
  );
}
