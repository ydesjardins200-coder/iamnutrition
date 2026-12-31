"use client";

import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import "./shop-compare.css";
import { useMemo, useRef, useState } from "react";
import { formatMoney } from "@/lib/shop";
import { hasConcept, type Product } from "@/lib/supplements";
import { ArrowIcon, DrawnCheck, EASE, Rise, Tilt } from "../home/fx";
import { useCart } from "./CartProvider";
import { ConceptImage } from "./ConceptImage";

/** Decorative contours shared by the masthead and empty photo areas. */
function Contours() {
  return (
    <svg aria-hidden viewBox="0 0 360 220" preserveAspectRatio="none" className="absolute inset-0 h-full w-full" fill="none">
      {Array.from({ length: 17 }, (_, i) => (
        <path key={i} d={`M-5 ${184 + i * 3} C105 ${44 + i * 10} 202 ${290 - i * 9} 365 ${18 + i * 4} V260 H-5 Z`}
          stroke="currentColor" strokeOpacity=".42" strokeWidth=".8" fill="currentColor" fillOpacity={i % 8 === 0 ? ".15" : ".025"} />
      ))}
    </svg>
  );
}

const normalize = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();

// Editorial collections only. Every new product stays discoverable in the full catalogue.
const collections = [
  { label: "Nutrition", ids: ["proteine", "greens", "esto-control", "probio-7", "synermag"] },
  { label: "Entraînement", ids: ["proteine", "electrolytes", "pre-entrainement", "creatine", "cool-down"] },
];

export function ShopPage() {
  const { catalog, openWith, qty, setQty, totals } = useCart();
  const showStudio = ["proteine", "greens", "creatine"].every(id =>
    catalog.products.some(p => p.id === id && hasConcept(p)));
  const [brand, setBrand] = useState("");
  const brands = useMemo(() => [...new Set(catalog.products.map((p) => p.brand))], [catalog.products]);
  const [query, setQuery] = useState("");
  const [path, setPath] = useState("");
  const [chosen, setChosen] = useState<string[]>([]);
  const dialog = useRef<HTMLDialogElement>(null);
  const groups = collections.filter(c => catalog.products.some(p => c.ids.includes(p.id)));
  const collection = groups.find(c => c.label === path);
  const pair = chosen.flatMap(id => catalog.products.filter(p => p.id === id));
  function toggle(id: string) {
    const ids = pair.map(p => p.id);
    setChosen(ids.includes(id) ? ids.filter(x => x !== id) : [...ids, id].slice(0, 2));
  }
  const term = normalize(query);
  const list = catalog.products.filter(p => (!collection || collection.ids.includes(p.id)) && (!brand || p.brand === brand) &&
    normalize([p.name, p.brand, p.format].join(" ")).includes(term));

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
      <section id="produits" aria-labelledby="produits-titre" className="mx-auto w-full max-w-[1240px] scroll-mt-28 px-5 pb-16 pt-6 sm:px-8">
        <header className="relative isolate overflow-hidden rounded-[30px] bg-[#12372a] px-5 py-6 text-white sm:px-10 lg:py-14 sm:flex sm:min-h-[30vw] sm:flex-col sm:justify-center xl:min-h-[392px]">
          {showStudio ? (
            <div aria-hidden className="absolute inset-0 -z-10 bg-[#0b160e] bg-[url('/boutique-studio.webp')] bg-[length:145%_auto] bg-[position:right_0_bottom_105px] bg-no-repeat sm:bg-[length:100%_100%] sm:bg-center" />
          ) : (
            <div className="absolute inset-0 -z-10 text-[#c6ee9f] [mask-image:linear-gradient(to_right,transparent_10%,black_90%)]">
              <Contours />
            </div>
          )}
          <p className="text-xs font-bold uppercase tracking-[.2em] text-[#cfedb7]">Boutique</p>
          <h1 className="mt-4 font-display text-[clamp(1.65rem,5vw,4rem)] font-bold leading-[.98] tracking-tight">Nos <br className="hidden sm:block" />suppléments<span className="text-[#ffb660]">.</span></h1>
          {showStudio && <div aria-hidden className="h-[43vw] sm:hidden" />}
          <label className="relative mt-6 flex sm:w-[46%] items-center gap-3 rounded-full bg-white px-5 text-[#12372a] focus-within:ring-4 focus-within:ring-[#ffb660]">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden><circle cx="10" cy="10" r="7"/><path d="m15 15 6 6"/></svg>
            <input type="search" aria-label="Rechercher un produit" placeholder="Nom, marque ou format" className="h-13 min-w-0 flex-1 bg-transparent outline-none placeholder:text-[#496454]" value={query} onChange={e => setQuery(e.target.value)} />
          </label>
          {showStudio && <p className="mt-3 text-xs font-medium text-white/90">Emballages illustrés à titre indicatif.</p>}
        </header>
        {groups.length > 0 && <div className="shop-paths" role="group" aria-label="Explorer la boutique">
          <button type="button" aria-pressed={!collection} onClick={() => setPath("")}>Tout voir</button>
          {groups.map(c => <button type="button" key={c.label} aria-pressed={collection === c} onClick={() => setPath(c.label)}>
            {c.label}<span aria-hidden>{catalog.products.filter(p => c.ids.includes(p.id)).length}</span>
          </button>)}
        </div>}
        {/* Filters: one chip per brand found in the products */}
        <div className="relative mt-7 flex flex-wrap items-center gap-2 lg:gap-3" role="group" aria-label="Filtrer par marque">
          <h2 id="produits-titre" className="w-full font-display text-2xl lg:w-auto lg:mr-4 font-bold sm:text-[1.75rem]">Tous les produits</h2>
          {brands.length > 1 && ["", ...brands].map((b) => {
            const on = brand === b;
            return (
              <button key={b || "tous"} type="button" aria-pressed={on} onClick={() => setBrand(b)}
                className={`relative min-h-11 rounded-full border px-3 sm:px-[18px] text-[0.93rem] font-semibold transition-colors ${on ? "border-spruce text-white" : "border-[#c9d6c2] bg-surface text-spruce hover:border-leaf"}`}>
                {on && <motion.span layoutId="brand-pill" className="absolute inset-0 rounded-full bg-spruce" transition={{ type: "spring", stiffness: 320, damping: 28 }} />}
                <span className="relative">{b || "Tous"}</span>
              </button>
            );
          })}
          <p className="absolute right-0 top-2 text-sm text-[#44604f] lg:static lg:ml-auto" aria-live="polite">{list.length} produit{list.length > 1 ? "s" : ""}</p>
        </div>

        {!list.length && (
          <div className="mt-6 rounded-3xl bg-sprout-2 p-8 text-center">
            <p role="status">{catalog.products.length ? "Aucun produit ne correspond à ta recherche." : "Le catalogue sera bientôt disponible."}</p>
            {(brand || query || collection) && <button type="button" className="mt-2 min-h-11 font-bold underline" onClick={() => { setBrand(""); setQuery(""); setPath(""); }}>Réinitialiser les filtres</button>}
          </div>
        )}
        <ul className="mt-4 grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-3">
          <AnimatePresence mode="popLayout" initial={false}>
            {list.map((p, i) => (
              <motion.li key={p.id} layout initial={{ opacity: 0, y: 24, scale: 0.96 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, scale: 0.94 }}
                transition={{ duration: 0.45, delay: Math.min(i, 8) * 0.04, ease: EASE }}>
                <Card p={p} picked={chosen.includes(p.id)} full={pair.length === 2} onPick={() => toggle(p.id)} inCart={qty(p.id)} max={catalog.maxQty} onAdd={() => openWith(p.id)} onQty={(q) => setQty(p.id, q)} />
              </motion.li>
            ))}
          </AnimatePresence>
        </ul>

        {pair.length > 0 && <div className="shop-picks">
          <div role="status"><strong>{pair.map(p => p.name).join(" · ")}</strong>
            <small>{pair.length === 1 ? "Choisis un deuxième produit" : "2 produits sélectionnés"}</small>
          </div>
          {pair.length === 2 && <button type="button" className="shop-open" onClick={() => dialog.current?.showModal()}>Comparer</button>}
          <button type="button" className="shop-clear" aria-label="Effacer la sélection" onClick={() => setChosen([])}>×</button>
        </div>}
        {pair.length === 2 && <dialog className="shop-compare" ref={dialog} aria-labelledby="shop-compare-title">
          <header><h2 id="shop-compare-title">Comparer les produits</h2>
            <button type="button" aria-label="Fermer le comparatif" onClick={() => dialog.current?.close()}>×</button>
          </header>
          <table>
            <thead><tr>{pair.map(p => <th scope="col" key={p.id}>
              <div className="shop-photo"><ProductImage p={p} className="h-full w-full object-contain p-3" /></div>
              <small>{p.brand}</small>{p.name}
            </th>)}</tr></thead>
            <tbody>
              <tr><th colSpan={2}>Format</th></tr>
              <tr>{pair.map(p => <td key={p.id}>{p.format?.trim() || "Non précisé"}</td>)}</tr>
              <tr><th colSpan={2}>Prix avant taxes</th></tr>
              <tr>{pair.map(p => <td key={p.id}><strong>{p.priceCents == null ? "Prix à venir" : formatMoney(p.priceCents)}</strong></td>)}</tr>
              <tr>{pair.map(p => <td key={p.id}>
                <button className="shop-add" type="button" aria-label={`Ajouter ${p.name} au panier`}
                  disabled={p.priceCents == null || qty(p.id) >= catalog.maxQty}
                  onClick={() => { dialog.current?.close(); openWith(p.id); }}>
                  {p.priceCents == null ? "À venir" : qty(p.id) >= catalog.maxQty ? "Maximum atteint" : "Ajouter"}
                </button>
                {p.hasSheet && <Link aria-label={`Voir la fiche de ${p.name}`} href={`/boutique/${p.id}`}>Voir la fiche</Link>}
              </td>)}</tr>
            </tbody>
          </table>
          <footer><span>{delivery}</span><button type="button" onClick={() => { dialog.current?.close(); setChosen([]); }}>Recommencer</button></footer>
        </dialog>}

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


    </div>
  );
}

function Card({ p, inCart, max, onAdd, onQty, picked, full, onPick }: {
  picked: boolean; full: boolean; onPick: () => void; p: Product; inCart: number; max: number; onAdd: () => void; onQty: (q: number) => void }) {

  return (
    <Tilt max={4} className="h-full rounded-[26px]">
      <article className="group flex h-full flex-col rounded-[22px] border border-line bg-surface p-2.5 shadow-[0_24px_50px_-42px_rgba(18,55,42,.55)] transition-shadow duration-300 hover:shadow-[0_30px_56px_-36px_rgba(18,55,42,.6)] sm:rounded-[26px] sm:p-4">
        <div className="relative aspect-square overflow-hidden rounded-2xl bg-sprout-2">
          {p.hasSheet && <Link href={`/boutique/${p.id}`} aria-hidden tabIndex={-1} className="absolute inset-0 z-10" />}
          <ProductImage p={p} className="h-full w-full object-contain p-4 transition-transform motion-safe:group-hover:scale-105" />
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
          <button type="button" className="shop-pick" aria-label={`Comparer ${p.name}`} aria-pressed={picked}
            disabled={full && !picked} onClick={onPick}>{picked ? "✓ Sélectionné" : "+ Comparer"}</button>
        </div>
      </article>
    </Tilt>
  );
}

export function ProductImage({ p, className, eager = false }: { p: Product; className: string; eager?: boolean }) {
  if (hasConcept(p)) return (
    <div className="absolute inset-0 overflow-hidden">
      <ConceptImage p={p} label={`Illustration temporaire de ${p.name}, ${p.brand}`} className="scale-[1.012] transition-transform duration-500 motion-safe:group-hover:scale-105" />
      <span className="absolute bottom-0.5 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-white/90 px-2 py-0.5 text-[.64rem] font-semibold text-[#274535] sm:bottom-1 sm:px-3 sm:py-1 sm:text-xs">Photo à venir</span>
    </div>
  );
  if (!p.imageUrl) {
    const tones = [
      ["#c4dfa7", "#7ca653", "#204832"],
      ["#bbdedb", "#64b9ac", "#1a5149"],
    ];
    const [paper, color, ink] = tones[p.brand === "XPN" ? 1 : 0];
    return (
      <div className="absolute inset-0 isolate grid place-items-center overflow-hidden"
        style={{ background: `linear-gradient(145deg,#fff9,transparent),${paper}`, color: ink }}>
        <div className="absolute inset-0 -z-10 transition-transform duration-500 motion-safe:group-hover:scale-110" style={{ color }}>
          <Contours />
        </div>
        <span aria-hidden className="max-w-full truncate px-3 pb-5 font-display text-[clamp(1.9rem,6vw,5rem)] font-extrabold tracking-tighter">
          {p.brand === "I AM NUTRITION" ? "I AM" : p.brand}
        </span>
        <span className="absolute bottom-[7%] rounded-full bg-white/90 px-2.5 py-0.5 text-[.69rem] font-semibold text-[#274535] sm:px-4 sm:py-1 sm:text-sm">Photo à venir</span>
      </div>
    );
  }
  // eslint-disable-next-line @next/next/no-img-element -- photos uploaded in the admin (/api/images)
  return <img src={p.imageUrl} alt={`${p.name}, ${p.brand}`} loading={eager ? "eager" : "lazy"} className={className} />;
}
