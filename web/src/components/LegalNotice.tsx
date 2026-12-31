import { isPlaceholder, SITE } from "@/lib/site";

/** Shown while the company information has not been filled in. Disappears once lib/site.ts is complete. */
export function LegalDraftNotice() {
  const missing = [SITE.legalName, SITE.email, SITE.privacyOfficer, SITE.address, SITE.phone, SITE.refundPolicy, SITE.deliveryPolicy].some(isPlaceholder);
  if (!missing) return null;
  return (
    <div className="mb-10 rounded-2xl border border-citrus/50 bg-[#fff7e3] p-5 text-sm">
      <strong>Version préliminaire.</strong> Les éléments surlignés doivent être complétés, et ce texte doit être relu par un juriste avant le lancement.
    </div>
  );
}

/** Displays a site value, highlighted if it is still a placeholder. */
export function Fill({ v }: { v: string }) {
  return isPlaceholder(v) ? <span className="placeholder">{v}</span> : <>{v}</>;
}
