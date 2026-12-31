"use client";

import { useCallback, useEffect, useState } from "react";
import { ApiError, proApi, type CareScope, type ClientAppData, type ClientSupplement, type LinkStatus } from "@/lib/api";
import { useShopCatalog } from "@/lib/shop";
import { addDays, dayLabel, todayISO } from "@/lib/day";
import { unitOf } from "@/lib/format";
import { Card, ErrorNote, ICONS, Ico, MacroBar, MEAL_LABEL, Spinner, nf0, nf1 } from "../app/ui";
import { WeightChart } from "../app/WeightChart";

const dt = (iso: string) => new Date(iso).toLocaleDateString("fr-CA", { dateStyle: "long" });

export const SCOPES: { scope: CareScope; label: string; sub: string }[] = [
  { scope: { nutrition: true, training: false }, label: "Nutrition", sub: "Repas et pesées" },
  { scope: { nutrition: false, training: true }, label: "Exercice", sub: "Séances et charges" },
  { scope: { nutrition: true, training: true }, label: "Les deux", sub: "Suivi complet" },
];
const same = (a: CareScope, b: CareScope) => a.nutrition === b.nutrition && a.training === b.training;

function ScopePicker({ value, onPick, disabled }: { value: CareScope; onPick: (s: CareScope) => void; disabled?: boolean }) {
  return (
    <div role="group" aria-label="Tu le suis pour quoi?" className="grid grid-cols-3 gap-2">
      {SCOPES.map((o) => {
        const on = same(o.scope, value);
        return (
          <button key={o.label} type="button" aria-pressed={on} disabled={disabled} onClick={() => !on && onPick(o.scope)}
            className={`min-h-[68px] min-w-0 rounded-2xl border-2 px-2.5 py-2 text-left transition-colors sm:px-3 ${on ? "border-spruce bg-sprout-2" : "border-spruce/10 bg-white hover:border-spruce/30"}`}>
            <span className="block text-sm font-bold sm:text-base">{o.label}</span><span className="block text-[12px] leading-tight text-spruce/65">{o.sub}</span>
          </button>
        );
      })}
    </div>
  );
}

/** Link between the file and the client's account: invite, status, revoke. */
export function LinkCard({ clientId, hasEmail, onGoJournal }: { clientId: string; hasEmail: boolean; onGoJournal: () => void }) {
  const [s, setS] = useState<LinkStatus | null>(null);
  const [link, setLink] = useState<{ url: string; emailed: boolean } | null>(null);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [armed, setArmed] = useState(false);
  /** Chosen here for the next invitation; until then, what the server knows. */
  const [pick, setPick] = useState<CareScope | null>(null);
  const load = useCallback(() => proApi.link(clientId).then(setS).catch(() => setS({ status: "none", since: null, expiresAt: null, nutrition: true, training: true, sharesJournal: false, sharesSessions: false })), [clientId]);
  useEffect(() => { load(); }, [load]);

  const scope: CareScope = pick ?? (s && s.status !== "none" ? { nutrition: s.nutrition, training: s.training } : { nutrition: true, training: true });
  async function rescope(next: CareScope) {
    setError(null);
    try { await proApi.setScope(clientId, next); await load(); }
    catch (e) { setError(e instanceof Error ? e.message : "Le changement n'a pas fonctionné."); }
  }
  async function invite() {
    setError(null);
    try { const r = await proApi.invite(clientId, scope); setPick(null); setLink({ url: r.link, emailed: r.emailed }); load(); }
    catch (e) { setError(e instanceof Error ? e.message : "L'invitation n'a pas fonctionné."); }
  }
  async function copy() { if (!link) return; try { await navigator.clipboard.writeText(link.url); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { /* clipboard unavailable */ } }

  if (!s) return <Card><Spinner /></Card>;
  return (
    <Card>
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-display text-lg font-bold">Lien avec l&apos;app</h2>
        <span className={`rounded-full px-3 py-1 text-xs font-semibold ${s.status === "linked" ? "bg-sprout text-[#235c26]" : s.status === "pending" ? "bg-[#fcefd6] text-[#7a4c0c]" : "bg-spruce/[0.06] text-spruce/65"}`}>
          {s.status === "linked" ? "Lié" : s.status === "pending" ? "Invitation envoyée" : "Non lié"}
        </span>
      </div>
      {s.status === "linked" ? (
        <>
          <p className="mt-2 text-sm text-spruce/70">Lié depuis le {dt(s.since!)}. Ton client voit tes plans et tes recommandations.</p>
          <div className="mt-3"><ScopePicker value={scope} onPick={rescope} /></div>
          <ul className="mt-3 space-y-1 text-sm">
            {s.nutrition && <Shares on={s.sharesJournal} yes="Partage son journal, ses pesées et ses habitudes" no="Ne partage pas son journal" />}
            {s.training && <Shares on={s.sharesSessions} yes="Partage ses séances" no="Ne partage pas ses séances" />}
          </ul>
          {error && <div className="mt-3"><ErrorNote>{error}</ErrorNote></div>}
          <div className="mt-4 flex flex-wrap gap-2">
            {s.sharesJournal && <button type="button" onClick={onGoJournal} className="btn-primary min-h-11 !px-5">Voir son journal</button>}
            <button type="button" onClick={async () => { if (!armed) { setArmed(true); return; } await proApi.unlink(clientId).catch(() => {}); setArmed(false); load(); }}
              className={`min-h-11 rounded-full px-5 text-sm font-semibold ${armed ? "bg-[#a3321f] text-white" : "text-[#a3321f] ring-1 ring-[#e7b4ac]"}`}>{armed ? "Confirmer" : "Retirer le lien"}</button>
          </div>
        </>
      ) : (
        <>
          <p className="mt-2 text-sm text-spruce/70">
            {s.status === "pending" ? `Invitation envoyée le ${dt(s.since!)}, valide jusqu'au ${dt(s.expiresAt!)}.` : "Choisis ce que tu suis avec ton client. Il verra tes plans dans son app, et décidera ce qu'il partage avec toi."}
          </p>
          <div className="mt-3"><ScopePicker value={scope} onPick={(v) => { setPick(v); setLink(null); }} /></div>
          {s.status === "pending" && pick && !same(pick, s) && <p className="mt-2 text-sm font-semibold text-[#7a4c0c]">Fais une nouvelle invitation pour appliquer ce choix : l&apos;ancien lien ne marchera plus.</p>}
          {link && (
            <div className="mt-3 rounded-2xl bg-spruce/[0.04] p-3 text-sm">
              <p>{link.emailed ? "Invitation envoyée par courriel. Tu peux aussi partager ce lien :" : "Partage ce lien avec ton client (courriel, texto) :"}</p>
              <div className="mt-2 flex gap-2">
                <input readOnly value={link.url} onFocus={(e) => e.currentTarget.select()} aria-label="Lien d'invitation" className="h-10 min-w-0 flex-1 rounded-xl border border-spruce/15 bg-white px-3 text-base" />
                <button type="button" onClick={copy} className="btn-ghost min-h-10 shrink-0 border-spruce/15 bg-white !px-4">{copied ? "Copié" : "Copier"}</button>
              </div>
            </div>
          )}
          {error && <div className="mt-3"><ErrorNote>{error}</ErrorNote></div>}
          <div className="mt-4 flex flex-wrap gap-2">
            <button type="button" onClick={invite} className="btn-primary min-h-11 !px-5">{s.status === "pending" ? "Nouvelle invitation" : "Inviter le client"}</button>
            {s.status === "pending" && <button type="button" onClick={async () => { await proApi.unlink(clientId).catch(() => {}); setLink(null); load(); }} className="min-h-11 rounded-full px-5 text-sm font-semibold text-spruce/70 hover:bg-spruce/5">Annuler l&apos;invitation</button>}
          </div>
          {!hasEmail && s.status === "none" && <p className="mt-2 text-xs text-spruce/55">Sans courriel au dossier, tu partages le lien toi-même.</p>}
        </>
      )}
    </Card>
  );
}

/** What the client agreed to share, or not: their choice, changed from their own account. */
function Shares({ on, yes, no }: { on: boolean; yes: string; no: string }) {
  return <li className={`flex items-start gap-2 ${on ? "font-semibold" : "text-spruce/65"}`}><Ico d={on ? ICONS.check : ICONS.lock} size={16} className={`mt-0.5 shrink-0 ${on ? "text-leaf-dark" : ""}`} />{on ? yes : no}</li>;
}

/** Supplements recommended in the file (shop products). Visible in the client's app once linked. */
export function SupplementsCard({ clientId }: { clientId: string }) {
  const [list, setList] = useState<ClientSupplement[] | null>(null);
  const [product, setProduct] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  useEffect(() => { proApi.supplements(clientId).then(setList).catch(() => setList([])); }, [clientId]);
  const available = useShopCatalog().products.filter((p) => !list?.some((s) => s.productId === p.id));

  async function add(e: React.FormEvent) {
    e.preventDefault();
    if (!product) return;
    setError(null);
    try { const s = await proApi.addSupplement(clientId, product, note.trim() || undefined); setList((l) => [...(l ?? []), s]); setProduct(""); setNote(""); }
    catch (err) { setError(err instanceof Error ? err.message : "L'ajout n'a pas fonctionné."); }
  }

  return (
    <Card>
      <h2 className="font-display text-lg font-bold">Suppléments recommandés</h2>
      {!list ? <Spinner /> : (
        <>
          {list.length > 0 && (
            <ul className="mt-3 divide-y divide-spruce/[0.07]">
              {list.map((s) => (
                <li key={s.id} className="flex items-center gap-3 py-2">
                  <div className="flex-1"><div className="font-semibold">{s.productName}</div>{s.note && <div className="text-sm text-spruce/60">{s.note}</div>}</div>
                  <button type="button" aria-label={`Retirer ${s.productName}`} onClick={async () => { await proApi.deleteSupplement(clientId, s.id).catch(() => {}); setList((l) => (l ?? []).filter((x) => x.id !== s.id)); }} className="grid h-10 w-10 place-items-center rounded-full text-spruce/45 hover:bg-[#fbeceb] hover:text-[#a3321f]"><Ico d={ICONS.trash} size={16} /></button>
                </li>
              ))}
            </ul>
          )}
          {available.length > 0 && (
            <form onSubmit={add} className="mt-3 grid grid-cols-[minmax(0,1fr)_auto] gap-2">
              <select aria-label="Produit" value={product} onChange={(e) => setProduct(e.target.value)} className="col-span-2 h-11 rounded-xl border border-spruce/15 bg-white px-3">
                <option value="">Choisir un produit</option>
                {available.map((p) => <option key={p.id} value={p.id}>{p.name} · {p.brand}</option>)}
              </select>
              <input aria-label="Note" value={note} maxLength={500} onChange={(e) => setNote(e.target.value)} placeholder="Note (ex. : après l'entraînement)" className="h-11 rounded-xl border border-spruce/15 bg-white px-3" />
              <button className="btn-primary min-h-11 !px-4" disabled={!product}>Ajouter</button>
            </form>
          )}
          {error && <div className="mt-3"><ErrorNote>{error}</ErrorNote></div>}
        </>
      )}
    </Card>
  );
}

/** The client's own tracking in the app (linked only). */
export function ClientJournal({ clientId, onInvite }: { clientId: string; onInvite: () => void }) {
  const [date, setDate] = useState(todayISO());
  const [data, setData] = useState<ClientAppData | null | undefined>(undefined);
  const [msg, setMsg] = useState<string | null>(null);
  useEffect(() => {
    setData(undefined); setMsg(null);
    // 404 = not linked; otherwise the API says why (journal not shared, profile not filled in).
    proApi.appData(clientId, date).then(setData).catch((e) => { setData(null); setMsg(e instanceof ApiError && (e.status === 403 || e.status === 409) ? e.message : null); });
  }, [clientId, date]);

  if (data === undefined) return <Spinner />;
  if (data === null) return (
    <Card className="text-center">
      <p className="font-display text-xl font-bold">{msg ?? "Ce client n'a pas lié son compte"}</p>
      {!msg && <><p className="mx-auto mt-2 max-w-md text-spruce/70">Avec son consentement, tu verras ici son journal, ses pesées et ses habitudes.</p><button type="button" onClick={onInvite} className="btn-primary mt-4 min-h-11 !px-5">Inviter le client</button></>}
    </Card>
  );
  const t = data.targets;
  return (
    <>
      <div className="mb-4 flex items-center justify-between gap-2 rounded-2xl bg-white/80 p-1.5">
        <button type="button" onClick={() => setDate(addDays(date, -1))} aria-label="Jour précédent" className="grid h-11 w-11 place-items-center rounded-xl hover:bg-spruce/5"><Ico d={ICONS.chevL} /></button>
        <div className="font-display text-lg font-bold first-letter:uppercase">{dayLabel(date)}</div>
        <button type="button" onClick={() => setDate(addDays(date, 1))} disabled={date >= todayISO()} aria-label="Jour suivant" className="grid h-11 w-11 place-items-center rounded-xl hover:bg-spruce/5 disabled:opacity-30"><Ico d={ICONS.chevR} /></button>
      </div>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_320px] lg:items-start">
        <div className="space-y-4">
          {data.meals.map((m) => (
            <Card key={m.meal} className="!p-0">
              <div className="flex items-center justify-between px-5 pb-2 pt-4"><h3 className="font-display text-lg font-bold">{MEAL_LABEL[m.meal]}</h3><span className="text-sm font-semibold tabular-nums text-spruce/70">{nf0.format(m.totals.kcal)} kcal</span></div>
              {m.entries.length === 0 ? <p className="border-t border-spruce/[0.06] px-5 py-3 text-sm text-spruce/50">Rien d&apos;inscrit</p> : (
                <ul className="divide-y divide-spruce/[0.06] border-t border-spruce/[0.06]">
                  {m.entries.map((e) => <li key={e.id} className="flex items-center gap-3 px-5 py-2.5"><div className="min-w-0 flex-1"><div className="truncate font-medium">{e.food.name}</div><div className="text-xs text-spruce/55">{nf1.format(e.quantity)} {unitOf(e.food)}</div></div><span className="text-sm font-semibold tabular-nums">{nf0.format(e.nutrients.kcal)}</span></li>)}
                </ul>
              )}
            </Card>
          ))}
        </div>
        <div className="space-y-4">
          <Card>
            <h3 className="font-display text-lg font-bold">Journée</h3>
            <p className="mt-1"><span className="font-display text-3xl font-bold tabular-nums">{nf0.format(data.consumed.kcal)}</span> <span className="text-spruce/60">{t ? `/ ${nf0.format(t.targetKcal)} kcal` : "kcal"}</span></p>
            {t && <div className="mt-3 space-y-3"><MacroBar label="Protéines" value={data.consumed.proteinG} target={t.proteinRefG} color="#3e8e41" /><MacroBar label="Glucides" value={data.consumed.carbG} target={t.carbG.mid} color="#e9a23b" /><MacroBar label="Lipides" value={data.consumed.fatG} target={t.fatG.mid} color="#7d5a86" /></div>}
            <p className="mt-3 text-sm text-spruce/60">Série : {data.streak} jour{data.streak > 1 ? "s" : ""} · Cibles de son profil dans l&apos;app</p>
          </Card>
          <Card>
            <h3 className="font-display text-lg font-bold">Habitudes <span className="text-sm font-normal text-spruce/55">{data.habits.done} / {data.habits.total}</span></h3>
            <ul className="mt-2 space-y-1.5 text-sm">
              <li>Eau : {data.habits.waterCups} / {data.habits.waterTargetCups} verres</li>
              {data.habits.habits.filter((h) => h.code !== "water").map((h) => <li key={h.code} className={h.done ? "text-[#235c26]" : "text-spruce/50"}>{h.done ? "✓" : "○"} {h.label}</li>)}
            </ul>
          </Card>
        </div>
        <Card className="lg:col-span-2"><h3 className="font-display text-lg font-bold">Pesées (6 mois)</h3><WeightChart readOnly entries={data.weights} unit={data.unitSystem} /></Card>
      </div>
    </>
  );
}
