"use client";

import Image from "next/image";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { ErrorNote, ICONS, Ico, PageHead, Skeleton } from "@/components/app/ui";
import { contentApi, shopAdminApi, type AdminSheet, type AdminShop, type AdminShopProduct, type ShopProductEdit } from "@/lib/api";
import { compressImage } from "@/lib/compressImage";
import { formatMoney } from "@/lib/shop";
import { FALLBACK_JAR } from "@/lib/supplements";
import { TrialPrices } from "@/components/admin/TrialPrices";
import { LaunchChecklist } from "@/components/admin/LaunchChecklist";

const input = "mt-1.5 block h-11 w-full rounded-xl border border-spruce/15 bg-white px-3 text-base outline-none focus:border-leaf";
/** "59,99" → 5999; empty → null (not decided); anything else → undefined (invalid). */
function toCents(s: string): number | null | undefined {
  const t = s.trim().replace(/\s|\$/g, "").replace(",", ".");
  if (t === "") return null;
  return /^\d+(\.\d{1,2})?$/.test(t) ? Math.round(Number(t) * 100) : undefined;
}
const toText = (c: number | null) => (c === null ? "" : (c / 100).toFixed(2).replace(".", ","));
const NEW: ShopProductEdit = { name: "", brand: "I AM NUTRITION", format: null, priceCents: null, imageUrl: null, isActive: true };

/** Supplements shop: what is on sale, at what price, and the shipping fee. The price here is the one charged. */
export default function AdminShopPage() {
  const [shop, setShop] = useState<AdminShop | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  /** Text typed in a product's page and not saved yet: saving the price must not close the panel and lose it. */
  const [writing, setWriting] = useState(false);
  /** Counts the changes of invented prices: the delivery form then starts again from what is saved. */
  const [trial, setTrial] = useState(0);
  const load = useCallback(() => shopAdminApi.get().then(setShop).catch(() => setError("Impossible de charger la boutique.")), []);
  useEffect(() => { load(); }, [load]);

  if (!shop) return <><PageHead title="Boutique" />{error ? <ErrorNote>{error}</ErrorNote> : <Skeleton className="h-[420px] !rounded-[24px]" />}</>;
  const onSale = shop.products.filter((p) => p.isActive);
  const missing = [
    ...(shop.shippingCents === null ? ["les frais de livraison"] : []),
    ...(onSale.every((p) => p.priceCents === null) ? ["au moins un prix"] : []),
    ...(!shop.stripeReady ? ["les clés Stripe (Railway)"] : []),
  ];
  const noPrice = onSale.filter((p) => p.priceCents === null).length;

  async function move(i: number, by: number) {
    const ids = shop!.products.map((p) => p.id);
    const j = i + by;
    if (j < 0 || j >= ids.length) return;
    [ids[i], ids[j]] = [ids[j], ids[i]];
    try { await shopAdminApi.order(ids); await load(); } catch { setError("L'ordre n'a pas été enregistré."); }
  }

  return (
    <>
      <PageHead title="Boutique" sub="Les suppléments en vente sur le site. Le prix inscrit ici est celui qui est facturé; les taxes s'ajoutent au paiement." />
      {error && <div className="mb-4"><ErrorNote>{error}</ErrorNote></div>}
      <p role="status" className={`mb-4 flex items-start gap-3 rounded-2xl px-4 py-3 text-sm ${missing.length ? "bg-[#fdf1dc] text-[#5c3a0a]" : "bg-sprout text-spruce"}`}>
        <Ico d={missing.length ? ICONS.shield : ICONS.check} size={18} className="mt-0.5 shrink-0" />
        <span>{missing.length
          ? <><strong>La boutique est fermée.</strong> Il manque : {missing.join(", ")}. Les produits s&apos;affichent, mais on ne peut pas payer.</>
          : <><strong>La boutique est ouverte.</strong> {noPrice > 0 ? `${noPrice} produit${noPrice > 1 ? "s" : ""} sans prix : affiché${noPrice > 1 ? "s" : ""} « Prix à venir », pas achetable${noPrice > 1 ? "s" : ""}.` : "Tous les produits en vente ont un prix."}</>}</span>
      </p>

      <TrialPrices shop={shop} onChanged={async () => { await load(); setTrial((n) => n + 1); }} />
      <LaunchChecklist shop={shop} />

      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-[minmax(0,1fr)_320px] lg:items-start">
        <section aria-labelledby="produits" className="rounded-[24px] bg-white ring-1 ring-spruce/[0.05]">
          <h2 id="produits" className="px-5 pt-4 font-display text-lg font-bold sm:px-6">Produits</h2>
          <ul className="mt-2 divide-y divide-spruce/[0.07]">
            {shop.products.map((p, i) => (
              <li key={p.id} className="px-5 py-3 sm:px-6">
                <div className="flex items-center gap-3">
                  <Thumb url={p.imageUrl} />
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-semibold">{p.name} {!p.isActive && <span className="ml-1 rounded-full bg-spruce/10 px-2 py-0.5 text-[11px] font-bold text-spruce/70">Retiré de la vente</span>}</div>
                    <div className="truncate text-[13px] text-spruce/70">{p.brand}{p.format ? ` · ${p.format}` : ""} · {p.priceCents === null ? "prix à venir" : formatMoney(p.priceCents)}</div>
                  </div>
                  <button type="button" aria-label={`Monter ${p.name}`} disabled={i === 0} onClick={() => move(i, -1)} className="grid h-9 w-9 place-items-center rounded-full text-spruce/70 hover:bg-spruce/5 disabled:opacity-25"><Ico d="m6 15 6-6 6 6" size={16} /></button>
                  <button type="button" aria-label={`Descendre ${p.name}`} disabled={i === shop.products.length - 1} onClick={() => move(i, 1)} className="grid h-9 w-9 place-items-center rounded-full text-spruce/70 hover:bg-spruce/5 disabled:opacity-25"><Ico d="m6 9 6 6 6-6" size={16} /></button>
                  <button type="button" aria-expanded={open === p.id} onClick={() => setOpen(open === p.id ? null : p.id)} className="min-h-9 rounded-full border border-spruce/12 px-3 text-sm font-semibold">{open === p.id ? "Fermer" : "Modifier"}</button>
                </div>
                {open === p.id && <ProductForm key={p.id} initial={p} label={`Enregistrer ${p.name}`} onSave={async (e) => { await shopAdminApi.save(p.id, e); await load(); if (!writing) setOpen(null); }} />}
                {open === p.id && <SheetForm key={`${p.id}-fiche`} p={p} onSaved={load} onWriting={setWriting} />}
              </li>
            ))}
          </ul>
          <div className="border-t border-spruce/[0.07] px-5 py-4 sm:px-6">
            {open === "+" ? <ProductForm initial={NEW} label="Ajouter le produit" onSave={async (e) => { await shopAdminApi.create(e); await load(); setOpen(null); }} />
              : <button type="button" onClick={() => setOpen("+")} className="btn-ghost min-h-11 border-spruce/15 bg-white !px-4"><Ico d={ICONS.plus} size={17} />Ajouter un produit</button>}
          </div>
        </section>

        <Shipping key={trial} shop={shop} onSaved={load} />
      </div>
    </>
  );
}

function Thumb({ url }: { url: string | null }) {
  return (
    <span className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-spruce/[0.04] ring-1 ring-spruce/[0.06]">
      {url
        // eslint-disable-next-line @next/next/no-img-element
        ? <img src={url} alt="" className="h-11 w-auto object-contain" />
        : <Image src={FALLBACK_JAR} alt="" sizes="56px" className="h-11 w-auto object-contain opacity-40" />}
    </span>
  );
}

function ProductForm({ initial, label, onSave }: { initial: ShopProductEdit | AdminShopProduct; label: string; onSave: (e: ShopProductEdit) => Promise<void> }) {
  const [f, setF] = useState<ShopProductEdit>({ name: initial.name, brand: initial.brand, format: initial.format, priceCents: initial.priceCents, imageUrl: initial.imageUrl, isActive: initial.isActive });
  const [price, setPrice] = useState(toText(initial.priceCents));
  const [state, setState] = useState<"idle" | "busy" | "upload">("idle");
  const [error, setError] = useState<string | null>(null);
  const cents = toCents(price);

  async function upload(file: File | undefined) {
    if (!file) return;
    setState("upload"); setError(null);
    try { const { url } = await contentApi.uploadImage(await compressImage(file, 900)); setF((x) => ({ ...x, imageUrl: url })); }
    catch (e) { setError(e instanceof Error ? e.message : "Le téléversement n'a pas fonctionné."); }
    finally { setState("idle"); }
  }
  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (cents === undefined) { setError("Prix : un montant comme 59,99 (ou vide si le prix n'est pas décidé)."); return; }
    setState("busy"); setError(null);
    try { await onSave({ ...f, name: f.name.trim(), brand: f.brand.trim(), format: f.format?.trim() || null, priceCents: cents }); setState("idle"); }
    catch (err) { setError(err instanceof Error ? err.message : "L'enregistrement n'a pas fonctionné."); setState("idle"); }
  }
  return (
    <form onSubmit={save} className="mt-3 space-y-3 rounded-2xl bg-spruce/[0.03] p-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="text-sm font-bold">Nom<input value={f.name} maxLength={80} required onChange={(e) => setF({ ...f, name: e.target.value })} className={input} /></label>
        <label className="text-sm font-bold">Marque<input value={f.brand} maxLength={60} onChange={(e) => setF({ ...f, brand: e.target.value })} className={input} /></label>
        <label className="text-sm font-bold">Format <span className="font-normal text-spruce/55">(facultatif)</span><input value={f.format ?? ""} maxLength={80} placeholder="1 kg, 30 portions" onChange={(e) => setF({ ...f, format: e.target.value })} className={input} /></label>
        <label className="text-sm font-bold">Prix avant taxes ($)<input value={price} inputMode="decimal" placeholder="vide = prix à venir" onChange={(e) => setPrice(e.target.value)} className={`${input} tabular-nums`} /></label>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <Thumb url={f.imageUrl} />
        <label className={`btn-ghost min-h-10 cursor-pointer border-spruce/15 bg-white !px-4 text-sm ${state === "upload" ? "pointer-events-none opacity-50" : ""}`}>
          <Ico d={ICONS.camera} size={16} />{state === "upload" ? "Envoi…" : "Téléverser une photo"}
          <input type="file" accept="image/*" className="sr-only" onChange={(e) => { upload(e.target.files?.[0]); e.target.value = ""; }} />
        </label>
        {f.imageUrl && <button type="button" onClick={() => setF({ ...f, imageUrl: null })} className="min-h-10 rounded-full px-3 text-sm font-semibold text-[#a3321f]">Retirer la photo</button>}
        <span className="text-[13px] text-spruce/60">Idéal : pot sur fond transparent (PNG).</span>
      </div>
      <label className="flex cursor-pointer items-center gap-3 text-sm font-semibold">
        <input type="checkbox" checked={f.isActive} onChange={(e) => setF({ ...f, isActive: e.target.checked })} className="h-5 w-5 accent-[#3e8e41]" />En vente sur le site
      </label>
      {error && <p role="alert" className="rounded-xl bg-[#fbeae6] px-3 py-2 text-[13px] text-[#7a2415]">{error}</p>}
      <button type="submit" disabled={state !== "idle"} className="btn-primary min-h-11 !px-5 disabled:opacity-50">{state === "busy" ? "Enregistrement…" : label}</button>
    </form>
  );
}

/** The product's own page on the site. Saved apart from the price and the photo. */
function SheetForm({ p, onSaved, onWriting }: { p: AdminShopProduct; onSaved: () => Promise<unknown>; onWriting: (v: boolean) => void }) {
  const [f, setF] = useState<AdminSheet>(p.sheet);
  const [state, setState] = useState<"idle" | "busy" | "saved">("idle");
  const [error, setError] = useState<string | null>(null);
  const set = (x: Partial<AdminSheet>) => { setF((v) => ({ ...v, ...x })); setState("idle"); onWriting(true); };
  useEffect(() => () => onWriting(false), [onWriting]);
  const area = `${input} !h-auto py-2.5 font-normal leading-relaxed`;
  const live = p.sheet.on && p.isActive;
  async function save(e: React.FormEvent) {
    e.preventDefault();
    setState("busy"); setError(null);
    try { setF((await shopAdminApi.saveSheet(p.id, f)).sheet); onWriting(false); await onSaved(); setState("saved"); }
    catch (err) { setError(err instanceof Error ? err.message : "L'enregistrement n'a pas fonctionné."); setState("idle"); }
  }
  return (
    <form onSubmit={save} aria-label={`Fiche de ${p.name}`} className="mt-3 space-y-3 rounded-2xl bg-spruce/[0.03] p-4">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="font-display text-base font-bold">Fiche du produit</h3>
        <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${live ? "bg-sprout text-spruce" : "bg-spruce/10 text-spruce/70"}`}>{live ? "Sur le site" : "Cachée"}</span>
        {live && <Link href={`/boutique/${p.id}`} target="_blank" className="ml-auto inline-flex min-h-11 items-center text-sm font-semibold text-leaf-dark underline-offset-4 hover:underline">Voir la page</Link>}
      </div>
      <p className="text-[13px] text-spruce/70">Recopie l&apos;étiquette pour les ingrédients, le mode d&apos;emploi et les mises en garde. Dans la description, aucune promesse de santé : pas de «&nbsp;soigne&nbsp;», «&nbsp;prévient&nbsp;» ou «&nbsp;fait maigrir&nbsp;».</p>
      <p className="text-[13px] text-spruce/70">Pour afficher les valeurs du fabricant à part, termine la description par « Valeur nutritive » sur une ligne, suivie de la portion et des valeurs exactes de l’étiquette.</p>
      <label className="block text-sm font-bold">Description<textarea value={f.description ?? ""} rows={4} maxLength={2000} onChange={(e) => set({ description: e.target.value, ...(e.target.value.trim() ? {} : { on: false }) })} className={area} /></label>
      <label className="block text-sm font-bold">Ingrédients<textarea value={f.ingredients ?? ""} rows={3} maxLength={2000} onChange={(e) => set({ ingredients: e.target.value })} className={area} /></label>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block text-sm font-bold">Mode d&apos;emploi<textarea value={f.directions ?? ""} rows={3} maxLength={1000} onChange={(e) => set({ directions: e.target.value })} className={area} /></label>
        <label className="block text-sm font-bold">Mises en garde<textarea value={f.warnings ?? ""} rows={3} maxLength={1000} onChange={(e) => set({ warnings: e.target.value })} className={area} /></label>
      </div>
      <label className="block text-sm font-bold sm:max-w-[240px]">NPN <span className="font-normal text-spruce/60">(8 chiffres, s&apos;il y en a un)</span><input value={f.npn ?? ""} inputMode="numeric" maxLength={11} onChange={(e) => set({ npn: e.target.value })} className={`${input} tabular-nums`} /></label>
      <label className={`flex items-center gap-3 text-sm font-semibold ${f.description?.trim() ? "cursor-pointer" : "opacity-50"}`}>
        <input type="checkbox" checked={f.on} disabled={!f.description?.trim()} onChange={(e) => set({ on: e.target.checked })} className="h-5 w-5 accent-[#3e8e41]" />Afficher la fiche sur le site
      </label>
      {error && <p role="alert" className="rounded-xl bg-[#fbeae6] px-3 py-2 text-[13px] text-[#7a2415]">{error}</p>}
      <div className="flex items-center gap-3">
        <button type="submit" disabled={state === "busy"} className="btn-primary min-h-11 !px-5 disabled:opacity-50">{state === "busy" ? "Enregistrement…" : "Enregistrer la fiche"}</button>
        {state === "saved" && <span role="status" className="text-sm font-semibold text-leaf-dark">Fiche enregistrée</span>}
      </div>
    </form>
  );
}

function Shipping({ shop, onSaved }: { shop: AdminShop; onSaved: () => Promise<unknown> }) {
  const [fee, setFee] = useState(toText(shop.shippingCents));
  const [free, setFree] = useState(toText(shop.freeShippingFromCents));
  const [state, setState] = useState<"idle" | "busy" | "saved">("idle");
  const [error, setError] = useState<string | null>(null);
  async function save(e: React.FormEvent) {
    e.preventDefault();
    const a = toCents(fee), b = toCents(free);
    if (a === undefined || b === undefined) { setError("Un montant comme 12,00 (ou vide)."); return; }
    setState("busy"); setError(null);
    try { await shopAdminApi.settings({ shippingCents: a, freeShippingFromCents: b }); await onSaved(); setState("saved"); }
    catch (err) { setError(err instanceof Error ? err.message : "L'enregistrement n'a pas fonctionné."); setState("idle"); }
  }
  return (
    <form onSubmit={save} className="space-y-3 rounded-[24px] bg-white p-5 ring-1 ring-spruce/[0.05]">
      <h2 className="font-display text-lg font-bold">Livraison</h2>
      <label className="block text-sm font-bold">Frais fixes ($)
        <input value={fee} inputMode="decimal" placeholder="vide = boutique fermée" onChange={(e) => { setFee(e.target.value); setState("idle"); }} className={`${input} tabular-nums`} /></label>
      <label className="block text-sm font-bold">Gratuite à partir de ($)
        <input value={free} inputMode="decimal" placeholder="vide = jamais gratuite" onChange={(e) => { setFree(e.target.value); setState("idle"); }} className={`${input} tabular-nums`} /></label>
      <p className="text-[13px] text-spruce/60">Livraison au Canada. Le montant « gratuite à partir de » se compare au sous-total avant taxes.</p>
      {error && <p role="alert" className="rounded-xl bg-[#fbeae6] px-3 py-2 text-[13px] text-[#7a2415]">{error}</p>}
      <div className="flex items-center gap-3">
        <button type="submit" disabled={state === "busy"} className="btn-primary min-h-11 !px-5 disabled:opacity-50">Enregistrer la livraison</button>
        {state === "saved" && <span role="status" className="text-sm font-semibold text-leaf">Enregistré</span>}
      </div>
    </form>
  );
}
