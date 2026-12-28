"use client";

import { AnimatePresence, motion } from "motion/react";
import Image from "next/image";
import Link from "next/link";
import { useMemo, useState } from "react";
import podium from "@/assets/supplements/fond-podium.jpg";
import { formatMoney } from "@/lib/shop";
import { FALLBACK_JAR, photoPending, type Product } from "@/lib/supplements";
import { FinalCta } from "../home/HomeClosing";
import { ArrowIcon, DrawnCheck, EASE, Rise, Tilt } from "../home/fx";
import { PageHero } from "../marketing/PageHero";
import { useCart } from "./CartProvider";

/**
 * /boutique: the shop's products (names, prices, formats and photos come from Admin › Boutique), in the manner of
 * the rest of the site: hero, a "where to start" banner, brand filters built from the products, a grid of cards
 * that go to the cart, delivery and payment facts. No health claim: a product is its name, brand, format and price.
 */
export function ShopPage() {
  const { catalog, openWith, qty, setQty, totals } = useCart();
  const [brand, setBrand] = useState("");
  const brands = useMemo(() => [...new Set(catalog.products.map((p) => p.brand))], [catalog.products]);
  const list = brand ? catalog.products.filter((p) => p.brand === brand) : catalog.products;
  const hero = catalog.products.find((p) => p.id === "proteine") ?? catalog.products[0];

  const delivery = catalog.shippingCents == null ? "Frais confirmés à la caisse"
    : catalog.shippingCents === 0 ? "Livraison gratuite"
    : catalog.freeShippingFromCents != null ? `${formatMoney(catalog.shippingCents)}, gratuite dès ${formatMoney(catalog.freeShippingFromCents)}`
    : `${formatMoney(catalog.shippingCents)} par commande`;
  const FACTS = [
    { title: "Paiement sécurisé", text: "Par Stripe, sur une page chiffrée", icon: "M5 11h14v10H5zM8 11V7a4 4 0 0 1 8 0v4" },
    { title: "Livraison au Canada", text: delivery, icon: "M3 7h11v9H3zM14 10h4l3 3v3h-7zM7 19a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3ZM17.5 19a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3Z" },
    { title: "Taxes en sus", text: "Calculées selon ton adresse", icon: "M4 3h16v18H4zM8 8h8M8 12h2M14 12h2M8 16h2M14 16h2" },
    { title: "Une question?", text: "Réponse en un jour ouvrable, en général", icon: "M21 11.5a8.4 8.4 0 0 1-9 8.4 8.6 8.6 0 0 1-3.9-1L3 20l1.1-4.6A8.4 8.4 0 1 1 21 11.5Z", href: "/contact" },
  ];

  return (
    <div className="relative">
      <PageHero kicker="Boutique" lines={["Nos suppléments,"]} accent="choisis par l'équipe."
        lead="Une sélection courte pour compléter ton alimentation et ton entraînement. Tu commandes en quelques clics, avec ou sans compte."
        primary={{ href: "#produits", label: "Voir les produits" }} secondary={{ href: "/inscription", label: "Créer mon plan gratuit" }}
        ticks={["Paiement sécurisé par Stripe", "Livraison au Canada", "Prix en dollars canadiens"]}
        visual={
          <div className="relative mx-auto h-[300px] w-full overflow-hidden rounded-[28px] sm:h-[380px] lg:h-[440px]">
            <div className="hero-breathe absolute inset-0"><Image src={podium} alt="" fill priority placeholder="blur" sizes="(min-width: 1024px) 590px, 94vw" className="object-cover object-[50%_72%]" /></div>
            {hero && (
              <div className="hero-bob absolute inset-x-0 bottom-[21%] flex justify-center">
                <ProductImage p={hero} className="h-[190px] drop-shadow-[0_18px_18px_rgba(18,55,42,.35)] sm:h-[240px] lg:h-[280px]" eager />
              </div>
            )}
            <div className="absolute left-5 top-5 flex items-center gap-2 rounded-full border border-white/70 bg-white/90 py-1.5 pl-1.5 pr-3.5 text-[0.85rem] font-semibold shadow-[0_14px_30px_-16px_rgba(18,55,42,.55)] backdrop-blur-md">
              <span className="grid h-7 min-w-7 place-items-center rounded-full bg-spruce px-1.5 text-[0.75rem] font-bold text-white">{catalog.products.length}</span>
              produits
            </div>
          </div>
        } />

      <section id="produits" aria-labelledby="produits-titre" className="mx-auto w-full max-w-[1240px] scroll-mt-28 px-5 pb-6 sm:px-8">
        {/* Where to start: the calculator first */}
        <Rise>
          <Link href="/calculateur" className="group grid items-center gap-4 rounded-[28px] border border-line bg-surface p-5 transition-[border-color,box-shadow] duration-300 hover:border-leaf hover:shadow-[0_24px_50px_-36px_rgba(18,55,42,.5)] sm:grid-cols-[auto_1fr_auto] sm:gap-6 sm:p-6">
            <span className="grid h-16 w-16 place-items-center rounded-2xl bg-sprout-2 text-spruce transition-transform duration-300 group-hover:-rotate-6">
              <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM12 17a5 5 0 1 0 0-10 5 5 0 0 0 0 10ZM12 13a1 1 0 1 0 0-2 1 1 0 0 0 0 2Z" /></svg>
            </span>
            <span className="flex flex-col gap-1">
              <span className="self-start rounded-full bg-sprout-2 px-2.5 py-0.5 text-xs font-bold text-leaf-dark">Par où commencer</span>
              <span className="font-display text-[1.45rem] font-bold leading-tight sm:text-[1.7rem]">Pas sûr de ce qu&apos;il te faut?</span>
              <span className="text-[0.97rem] text-[#44604f]">Commence par calculer tes besoins : c&apos;est gratuit et ça prend deux minutes.</span>
            </span>
            <span className="inline-flex items-center gap-2 whitespace-nowrap font-semibold text-leaf-dark">Calculer mes besoins <span className="transition-transform duration-300 group-hover:translate-x-1.5"><ArrowIcon size={16} /></span></span>
          </Link>
        </Rise>

        {/* Filters: one chip per brand found in the products */}
        <div className="mt-8 flex flex-wrap items-center gap-2.5" role="group" aria-label="Filtrer par marque">
          <h2 id="produits-titre" className="mr-2 font-display text-2xl font-bold sm:text-[1.75rem]">Tous les produits</h2>
          {brands.length > 1 && ["", ...brands].map((b) => {
            const on = brand === b;
            return (
              <button key={b || "tous"} type="button" aria-pressed={on} onClick={() => setBrand(b)}
                className={`relative min-h-11 rounded-full border px-[18px] text-[0.93rem] font-semibold transition-colors ${on ? "border-spruce text-white" : "border-[#c9d6c2] bg-surface text-spruce hover:border-leaf"}`}>
                {on && <motion.span layoutId="brand-pill" className="absolute inset-0 rounded-full bg-spruce" transition={{ type: "spring", stiffness: 320, damping: 28 }} />}
                <span className="relative">{b || "Tous"}</span>
              </button>
            );
          })}
          <p className="ml-auto text-sm text-[#44604f]" aria-live="polite">{list.length} produit{list.length > 1 ? "s" : ""}</p>
        </div>

        <ul className="mt-6 grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-3">
          <AnimatePresence mode="popLayout" initial={false}>
            {list.map((p, i) => (
              <motion.li key={p.id} layout initial={{ opacity: 0, y: 24, scale: 0.96 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, scale: 0.94 }}
                transition={{ duration: 0.45, delay: Math.min(i, 8) * 0.04, ease: EASE }}>
                <Card p={p} inCart={qty(p.id)} max={catalog.maxQty} onAdd={() => openWith(p.id)} onQty={(q) => setQty(p.id, q)} />
              </motion.li>
            ))}
          </AnimatePresence>
        </ul>

        {totals.count > 0 && (
          <Rise className="mt-6 flex justify-center">
            <button type="button" onClick={() => openWith()} className="home-sheen inline-flex min-h-[52px] items-center gap-2.5 rounded-full bg-leaf-dark px-7 text-base font-semibold text-white transition hover:bg-spruce">
              Voir mon panier ({totals.count}) <ArrowIcon />
            </button>
          </Rise>
        )}

        <ul className="mt-12 grid grid-cols-1 gap-x-6 gap-y-5 border-t border-line pt-8 min-[480px]:grid-cols-2 lg:grid-cols-4">
          {FACTS.map((f, i) => (
            <motion.li key={f.title} className="flex items-center gap-3.5" initial={{ opacity: 0, y: 14 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, amount: 0.6 }}
              transition={{ duration: 0.6, delay: i * 0.08, ease: EASE }}>
              <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-sprout-2 text-spruce">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={f.icon} /></svg>
              </span>
              <span className="leading-snug">
                <span className="block text-[0.95rem] font-semibold">{f.href ? <Link href={f.href} className="underline-offset-4 hover:underline">{f.title}</Link> : f.title}</span>
                <span className="block text-[0.85rem] text-[#44604f]">{f.text}</span>
              </span>
            </motion.li>
          ))}
        </ul>
        <p className="mt-8 max-w-3xl text-[0.85rem] leading-relaxed text-[#44604f]">
          Les suppléments ne remplacent pas une alimentation variée. Parle à ton médecin ou à ton pharmacien si tu prends des médicaments, si tu es enceinte ou si tu allaites.
        </p>
      </section>

      <div className="pt-12 lg:pt-16">
        <FinalCta title="Un plan d'abord, des suppléments ensuite." text="Calcule tes besoins et suis ta journée : gratuit, sans carte de crédit." />
      </div>
    </div>
  );
}

function Card({ p, inCart, max, onAdd, onQty }: { p: Product; inCart: number; max: number; onAdd: () => void; onQty: (q: number) => void }) {
  const pending = photoPending(p);
  return (
    <Tilt max={4} className="h-full rounded-[26px]">
      <article className="group flex h-full flex-col rounded-[22px] border border-line bg-surface p-2.5 shadow-[0_24px_50px_-42px_rgba(18,55,42,.55)] transition-shadow duration-300 hover:shadow-[0_30px_56px_-36px_rgba(18,55,42,.6)] sm:rounded-[26px] sm:p-4">
        <div className="relative aspect-[4/3.4] overflow-hidden rounded-2xl bg-sprout-2">
          <span aria-hidden className="absolute bottom-[5%] left-1/2 h-4 w-[46%] -translate-x-1/2 rounded-[50%] bg-[radial-gradient(closest-side,rgba(18,55,42,.32),transparent)] transition-transform duration-300 group-hover:scale-90" />
          <div className="absolute inset-x-0 bottom-[8%] top-[11%] flex justify-center transition-transform duration-300 ease-out group-hover:-translate-y-2">
            <ProductImage p={p} className={`h-full ${pending ? "opacity-45" : ""}`} />
          </div>
          {pending && <span className="absolute left-2.5 top-2.5 rounded-full bg-white/90 px-2.5 py-0.5 text-[0.7rem] font-semibold text-[#44604f]">Photo à venir</span>}
          <AnimatePresence>
            {inCart > 0 && (
              <motion.span key="n" initial={{ scale: 0 }} animate={{ scale: 1 }} exit={{ scale: 0 }} transition={{ type: "spring", stiffness: 360, damping: 16 }}
                className="absolute right-2.5 top-2.5 grid h-7 min-w-7 place-items-center rounded-full bg-spruce px-1.5 text-[0.78rem] font-bold text-white">{inCart}</motion.span>
            )}
          </AnimatePresence>
        </div>
        <div className="flex flex-1 flex-col gap-0.5 px-1.5 pb-1 pt-3 sm:px-2 sm:pt-4">
          <p className="text-[0.7rem] font-bold uppercase tracking-[0.1em] text-leaf-dark sm:text-[0.75rem]">{p.brand}</p>
          <h3 lang="fr" className="hyphens-auto font-display text-[1.05rem] font-bold leading-tight sm:text-xl">
            {p.hasSheet ? <Link href={`/boutique/${p.id}`} className="underline-offset-4 hover:underline">{p.name}</Link> : p.name}
          </h3>
          {p.format && <p className="text-[0.85rem] text-[#44604f]">{p.format}</p>}
          <p className="mt-1.5 text-[1.02rem] font-bold tabular-nums sm:text-lg">
            {p.priceCents != null ? formatMoney(p.priceCents) : <span className="text-[0.92rem] font-semibold text-[#44604f]">Prix à venir</span>}
          </p>
          {p.hasSheet && <Link href={`/boutique/${p.id}`} aria-label={`Voir la fiche de ${p.name}`} className="inline-flex min-h-11 items-center gap-1.5 self-start text-[0.9rem] font-semibold text-leaf-dark underline-offset-4 hover:underline">Voir la fiche <ArrowIcon size={14} /></Link>}
          <div className="mt-auto pt-3">
            {inCart > 0 ? (
              <div className="flex min-h-11 items-center justify-between rounded-full border border-spruce bg-surface p-1" role="group" aria-label={`Quantité de ${p.name}`}>
                <button type="button" onClick={() => onQty(inCart - 1)} aria-label={`Retirer un ${p.name}`} className="grid h-9 w-9 place-items-center rounded-full bg-sprout-2 text-lg font-bold leading-none text-spruce transition hover:bg-sprout sm:w-11">−</button>
                <span className="flex items-center gap-1.5 text-[0.9rem] font-semibold tabular-nums" aria-live="polite"><span className="hidden text-leaf-dark sm:inline"><DrawnCheck on size={14} stroke={3.2} /></span>{inCart}<span className="hidden sm:inline"> au panier</span></span>
                <button type="button" onClick={() => onQty(inCart + 1)} disabled={inCart >= max} aria-label={`Ajouter un ${p.name}`} className="grid h-9 w-9 place-items-center rounded-full bg-spruce text-lg font-bold leading-none text-white transition hover:bg-spruce-2 disabled:opacity-40 sm:w-11">+</button>
              </div>
            ) : (
              <button type="button" onClick={onAdd} aria-label={`Ajouter ${p.name} au panier`} className="min-h-11 w-full rounded-full bg-leaf-dark px-3 text-[0.9rem] font-semibold text-white transition hover:bg-spruce">
                <span className="sm:hidden">Ajouter</span><span className="hidden sm:inline">Ajouter au panier</span>
              </button>
            )}
          </div>
        </div>
      </article>
    </Tilt>
  );
}

export function ProductImage({ p, className, eager = false }: { p: Product; className: string; eager?: boolean }) {
  const cls = `w-auto max-w-full object-contain ${className}`;
  // eslint-disable-next-line @next/next/no-img-element -- photos uploaded in the admin (/api/images)
  if (p.imageUrl) return <img src={p.imageUrl} alt={`${p.name}, ${p.brand}`} loading={eager ? "eager" : "lazy"} className={cls} />;
  return <Image src={FALLBACK_JAR} alt={photoPending(p) ? "" : `Pot ${p.name}, ${p.brand}`} sizes="(min-width: 1024px) 300px, 45vw" priority={eager} className={cls} />;
}
