import type { MemberAccess } from "@/lib/api";

export const ACCESS: Record<MemberAccess, { label: string; cls: string }> = {
  premium: { label: "Premium", cls: "bg-[#fcefd6] text-[#7a4c0c]" },
  trial: { label: "Essai", cls: "bg-[#fff3dc] text-[#6b410c]" },
  offered: { label: "Premium offert", cls: "bg-[#efe6f2] text-[#5a3b65]" },
  past_due: { label: "Paiement en retard", cls: "bg-[#fbeceb] text-[#8a2a20]" },
  canceled: { label: "Désabonné", cls: "bg-spruce/[0.06] text-spruce/60" },
  free: { label: "Gratuit", cls: "bg-sprout-2 text-leaf-dark" },
};

export function AccessChip({ access }: { access: MemberAccess }) {
  const a = ACCESS[access];
  return <span className={`inline-flex shrink-0 items-center rounded-full px-2.5 py-1 text-[12px] font-bold ${a.cls}`}>{a.label}</span>;
}

/** "il y a 3 jours", "aujourd'hui", or "jamais". */
export function ago(iso: string | null) {
  if (!iso) return "jamais";
  const days = Math.floor((Date.now() - new Date(iso).getTime()) / 864e5);
  return days <= 0 ? "aujourd'hui" : days === 1 ? "hier" : days < 30 ? `il y a ${days} jours` : new Date(iso).toLocaleDateString("fr-CA", { day: "numeric", month: "short", year: "numeric" });
}
