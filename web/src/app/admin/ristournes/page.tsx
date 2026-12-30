"use client";

import { useCallback, useEffect, useState } from "react";
import { Card, CardTitle, EmptyState, ErrorNote, ICONS, PageHead, Spinner, Toast } from "@/components/app/ui";
import { ApiError } from "@/lib/api";
import { referralApi, type AdminReferralRow, type AdminReferrals } from "@/lib/referrals";
import { formatMoney } from "@/lib/shop";

const num = (s: string) => Number(s.replace(",", "."));

/** Admin › Ristournes: the commission rates of the pros' promo codes, what each pro is owed, and "paid". */
export default function AdminReferralsPage() {
  const [data, setData] = useState<AdminReferrals | null>(null);
  const [sub, setSub] = useState("");
  const [shop, setShop] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [armed, setArmed] = useState<string | null>(null);
  const load = useCallback(() => referralApi.admin().then((d) => { setData(d); setSub(String(d.subscriptionRatePct).replace(".", ",")); setShop(String(d.shopRatePct).replace(".", ",")); })
    .catch(() => setError("Impossible de charger les ristournes.")), []);
  useEffect(() => { load(); }, [load]);
  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(null), 2500); return () => clearTimeout(t); }, [toast]);

  async function saveRates(e: React.FormEvent) {
    e.preventDefault(); setError(null);
    const a = num(sub), b = num(shop);
    if (!Number.isFinite(a) || !Number.isFinite(b)) { setError("Entre un taux en chiffres, par exemple 10 ou 12,5."); return; }
    try { await referralApi.setRates(a, b); setToast("Taux enregistrés"); await load(); }
    catch (err) { setError(err instanceof ApiError ? err.message : "Impossible d'enregistrer les taux."); }
  }
  async function pay(r: AdminReferralRow) {
    if (armed !== r.proUserId) { setArmed(r.proUserId); return; }
    setArmed(null); setError(null);
    try { const x = await referralApi.markPaid(r.proUserId); setToast(`${formatMoney(x.paidCents)} marqués comme versés`); await load(); }
    catch (err) { setError(err instanceof ApiError ? err.message : "Impossible de marquer comme versé."); }
  }
  async function toggle(r: AdminReferralRow) {
    try { await referralApi.setActive(r.proUserId, !r.isActive); await load(); } catch { setError("Impossible de modifier ce code."); }
  }

  async function commission(r: AdminReferralRow) {
    setError(null);
    try { await referralApi.setNoCommission(r.proUserId, !r.noCommission); setToast(r.noCommission ? "Ristourne permise" : "Réglé sans ristourne"); await load(); } catch { setError("Impossible de changer ce réglage."); }
  }

  const owed = data?.pros.reduce((s, r) => s + Math.max(0, r.earned.owedCents), 0) ?? 0;
  return (
    <>
      <PageHead title="Ristournes" sub="Les codes promo des professionnels : les taux, ce que chaque code a apporté et ce qu'il reste à verser." />
      {error && <div className="mb-4"><ErrorNote>{error}</ErrorNote></div>}
      {!data ? (!error && <Spinner />) : (
        <div className="flex flex-col gap-4">
          <Card>
            <CardTitle icon={ICONS.plan} title="Taux de ristourne" sub="Sur ce que le membre paie, avant taxes et livraison. Un changement vaut pour les prochains paiements seulement. 0 = aucune ristourne." />
            <form onSubmit={saveRates} className="mt-4 flex flex-wrap items-end gap-3">
              <Rate id="taux-abo" label="Abonnements (%)" value={sub} onChange={setSub} />
              <Rate id="taux-boutique" label="Boutique (%)" value={shop} onChange={setShop} />
              <button type="submit" className="btn-primary min-h-12 !px-6">Enregistrer</button>
            </form>
          </Card>

          <Card className="!p-0">
            <div className="flex flex-wrap items-baseline justify-between gap-2 px-5 pb-2 pt-4">
              <h2 className="font-display text-lg font-bold">Professionnels</h2>
              <p className="text-sm text-spruce/65">À verser en tout : <strong className="text-spruce">{formatMoney(owed)}</strong></p>
            </div>
            {data.pros.length === 0 ? (
              <div className="px-5 pb-5"><EmptyState icon={ICONS.pro} title="Aucun professionnel pour l'instant">Les professionnels paraissent ici dès que leur accès est activé.</EmptyState></div>
            ) : (
              <ul className="divide-y divide-spruce/[0.07]">
                {data.pros.map((r) => (
                  <li key={r.proUserId} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-4">
                    <div className="min-w-0 flex-1 basis-56">
                      <p className="font-semibold">{r.proName} {r.noCommission && <span className="ml-1 rounded-full bg-[#fcefd6] px-2 py-0.5 text-[11.5px] font-bold text-[#7a4c0c]">Sans ristourne</span>}{r.code && <span className={`ml-1 rounded-full px-2 py-0.5 text-[11.5px] font-bold ${r.isActive ? "bg-sprout text-[#17683a]" : "bg-spruce/10 text-spruce/60"}`}>{r.code}{r.isActive ? "" : " · arrêté"}</span>}</p>
                      <p className="truncate text-[13px] text-spruce/60">{r.email ?? ""}</p>
                      <p className="mt-1 text-[13px] text-spruce/70">
                        {r.members} membre{r.members > 1 ? "s" : ""} · abonnements {formatMoney(r.earned.subscriptionCents)} · boutique {formatMoney(r.earned.shopCents)} · déjà versé {formatMoney(r.earned.paidCents)}{r.earned.refundedCents > 0 ? ` · retiré après remboursement ${formatMoney(r.earned.refundedCents)}` : ""}
                      </p>
                    </div>
                    <div className="sm:text-right">
                      <p className="text-[12.5px] font-semibold text-spruce/60">{r.earned.owedCents < 0 ? "À déduire du prochain versement" : "À verser"}</p>
                      <p className="font-display text-xl font-bold tabular-nums">{formatMoney(Math.abs(r.earned.owedCents))}</p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {r.earned.owedCents > 0 && (
                        <button type="button" onClick={() => pay(r)} aria-label={armed === r.proUserId ? `Confirmer le versement à ${r.proName}` : `Marquer comme versé à ${r.proName}`}
                          className={`min-h-11 rounded-full px-4 text-sm font-semibold ${armed === r.proUserId ? "bg-leaf text-white" : "ring-1 ring-leaf/40 text-leaf"}`}>
                          {armed === r.proUserId ? `Confirmer ${formatMoney(r.earned.owedCents)}` : "Marquer comme versé"}
                        </button>
                      )}
                      <button type="button" onClick={() => commission(r)} aria-label={r.noCommission ? `Permettre la ristourne à ${r.proName}` : `Régler ${r.proName} sans ristourne`} className="btn-ghost min-h-11 !px-4 text-sm">{r.noCommission ? "Permettre la ristourne" : "Mettre sans ristourne"}</button>
                      {r.code && <button type="button" onClick={() => toggle(r)} aria-label={r.isActive ? `Arrêter le code de ${r.proName}` : `Réactiver le code de ${r.proName}`} className="btn-ghost min-h-11 !px-4 text-sm">{r.isActive ? "Arrêter le code" : "Réactiver"}</button>}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Card>
          <p className="text-[13px] text-spruce/60">« Sans ristourne » : rien de nouveau n&apos;est crédité, par exemple pour une nutritionniste membre de l&apos;Ordre, à qui le code de déontologie l&apos;interdit. C&apos;est le réglage de départ de ce métier. Une invitation acceptée rattache le client au pro, comme son code.</p>
          <p className="text-[13px] text-spruce/60">« Marquer comme versé » note seulement que tu as payé le professionnel : le virement se fait hors de l&apos;app. Quand un membre est remboursé, la ristourne de ce paiement est retirée toute seule, en proportion. Si elle était déjà versée, elle est déduite du prochain versement.</p>
        </div>
      )}
      {toast && <Toast>{toast}</Toast>}
    </>
  );
}

function Rate({ id, label, value, onChange }: { id: string; label: string; value: string; onChange: (v: string) => void }) {
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm font-bold">{label}</label>
      <input id={id} inputMode="decimal" value={value} onChange={(e) => onChange(e.target.value)} required className="h-12 w-36 rounded-xl border border-spruce/15 bg-white px-4 text-base tabular-nums outline-none focus:border-leaf" />
    </div>
  );
}
