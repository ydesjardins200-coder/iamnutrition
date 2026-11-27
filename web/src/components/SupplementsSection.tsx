"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import podium from "@/assets/supplements/fond-podium.jpg";
import { formatMoney } from "@/lib/shop";
import { FALLBACK_JAR, photoPending, type Product as ShopProduct } from "@/lib/supplements";
import { useCart } from "./shop/CartProvider";

/**
 * "Nos suppléments" section.
 * Desktop ≥1280: compact 2:1 stage, the podium photo (square) is framed so that the stone podium
 * is always at the same place (top at ~66 %, front face 70–96 %); the products on sale stand on it
 * (9 fill the podium; fewer are centred, more get narrower).
 * Clicking a product opens the purchase drawer.
 * Below: scroll-snap carousel of glass cards on the same photo.
 * The background contains no product: the photos (uploaded in Admin › Boutique) are placed on top.
 */
export function SupplementsSection() {
  const root = useRef<HTMLElement>(null);
  const track = useRef<HTMLUListElement>(null);
  const [visible, setVisible] = useState(false);
  const [active, setActive] = useState(0);
  const { openWith, qty, catalog } = useCart();
  const PRODUCTS = catalog.products;

  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setVisible(true); io.disconnect(); } }, { threshold: 0.15 });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  const onScroll = () => {
    const t = track.current;
    if (!t) return;
    const center = t.scrollLeft + t.clientWidth / 2;
    let best = 0, dist = Infinity;
    (Array.from(t.children) as HTMLElement[]).forEach((it, i) => {
      const d = Math.abs(it.offsetLeft + it.offsetWidth / 2 - center);
      if (d < dist) { dist = d; best = i; }
    });
    setActive(best);
  };

  const scrollTo = (i: number) => {
    const t = track.current;
    const it = t?.children[Math.max(0, Math.min(PRODUCTS.length - 1, i))] as HTMLElement | undefined;
    if (t && it) t.scrollTo({ left: it.offsetLeft - (t.clientWidth - it.offsetWidth) / 2, behavior: "smooth" });
  };

  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowRight") { e.preventDefault(); scrollTo(active + 1); }
    if (e.key === "ArrowLeft") { e.preventDefault(); scrollTo(active - 1); }
  };

  const reveal = (i: number, extra = "") => ({
    className: `${extra} transition-[opacity,transform] duration-700 ease-[cubic-bezier(.2,.8,.2,1)] motion-reduce:transition-none ${visible ? "opacity-100 translate-y-0" : "opacity-0 translate-y-4 motion-reduce:opacity-100 motion-reduce:translate-y-0"}`,
    style: { transitionDelay: visible ? `${i * 60}ms` : "0ms" },
  });

  const header = (
    <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <h2 id="supplements" className="font-display text-4xl font-bold text-spruce sm:text-5xl">Nos suppléments</h2>
        <p className="mt-3 text-base text-spruce/75 sm:text-lg">Des produits de qualité pour t&apos;accompagner dans ton parcours.</p>
      </div>
      <button type="button" onClick={() => openWith()}
        className="btn-primary min-h-12 shrink-0 gap-2 !px-6 text-base shadow-[0_14px_30px_-12px_rgba(62,142,65,.8)]">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M5 7h14l-1.2 11.2a2 2 0 0 1-2 1.8H8.2a2 2 0 0 1-2-1.8Z" /><path d="M9 10V6a3 3 0 0 1 6 0v4" /></svg>
        Acheter nos produits
      </button>
    </div>
  );

  return (
    <section ref={root} aria-labelledby="supplements" className="relative overflow-hidden bg-paper">
      {/* ---------- Desktop: 16:9 stage, podium framed at a fixed position ---------- */}
      <div className="relative hidden aspect-[2/1] w-full xl:block">
        <Image src={podium} alt="" fill sizes="100vw" quality={82} placeholder="blur" className="object-cover object-[50%_68.7%]" />
        {/* Legibility of the title on the mountains */}
        <div aria-hidden className="absolute inset-x-0 top-0 h-[46%] bg-gradient-to-b from-paper/92 via-paper/60 to-transparent" />
        <div {...reveal(0, "absolute inset-x-0 top-[11%] mx-auto max-w-[1440px] px-20")}>{header}</div>

        {/* Products on the top of the podium (base at 66 %), labels on its front face. */}
        <ul className="absolute bottom-[9%] left-[13%] right-[12%] top-[36%] flex justify-center gap-[0.9%]">
          {PRODUCTS.map((p, i) => (
            <li key={p.id} {...reveal(i + 1, "group relative")} style={{ ...reveal(i + 1).style, width: `${100 / Math.max(9, PRODUCTS.length)}%` }}>
              <button type="button" onClick={() => openWith(p.id)} aria-label={`${p.name} (${p.brand}) : ajouter au panier`}
                className="absolute inset-0 z-10 rounded-2xl focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-leaf" />
              <div className="absolute inset-x-0 top-0 bottom-[45.5%] flex items-end justify-center">
                <span aria-hidden className="absolute bottom-[-6px] left-1/2 h-4 w-[70%] -translate-x-1/2 rounded-[50%] bg-[radial-gradient(closest-side,rgba(18,55,42,.45),transparent)] transition-[transform,opacity] duration-300 group-hover:scale-90 group-hover:opacity-70 motion-reduce:transition-none" />
                <Product p={p} className="relative max-h-[82%] transition-transform duration-300 ease-out group-hover:-translate-y-1.5 motion-reduce:transition-none" sizes="(min-width:1280px) 10vw, 200px" />
              </div>
              <div className="absolute inset-x-0 top-[61%] flex min-h-[88px] flex-col justify-center rounded-2xl border border-white/70 bg-white/60 px-1 py-2 text-center shadow-[0_8px_20px_-12px_rgba(18,55,42,.45)] backdrop-blur-md">
                <div lang="fr" className="hyphens-auto font-display text-[clamp(12px,1.02vw,15px)] font-bold leading-tight text-spruce">{p.name}</div>
                <div className="mt-0.5 text-[11px] font-medium tracking-wide text-spruce/70">{p.brand}</div>
                {p.priceCents !== null && <div className="mt-0.5 text-[12px] font-bold text-spruce">{formatMoney(p.priceCents)}</div>}
                {photoPending(p) && <Pending />}
                {qty(p.id) > 0 && <span className="absolute -right-1.5 -top-2 grid h-6 min-w-6 place-items-center rounded-full bg-leaf px-1.5 text-[11px] font-bold text-white shadow">{qty(p.id)}</span>}
              </div>
              <span aria-hidden className="pointer-events-none absolute left-1/2 top-[44%] -translate-x-1/2 rounded-full bg-spruce px-3 py-1.5 text-[11px] font-semibold text-white opacity-0 shadow-lg transition-opacity duration-200 group-hover:opacity-100">+ Panier</span>
            </li>
          ))}
        </ul>
      </div>

      {/* ---------- Mobile / tablet: carousel ---------- */}
      <div className="relative py-14 xl:hidden">
        <Image src={podium} alt="" fill sizes="100vw" quality={75} className="object-cover object-[50%_60%]" placeholder="blur" />
        <div aria-hidden className="absolute inset-x-0 top-0 h-72 bg-gradient-to-b from-paper via-paper/85 to-transparent sm:h-80" />
        <div {...reveal(0, "container-site relative")}>{header}</div>

        <div role="region" aria-roledescription="carrousel" aria-label="Nos suppléments (flèches gauche et droite pour défiler)">
        <ul
          ref={track}
          onScroll={onScroll}
          onKeyDown={onKey}
          tabIndex={0}
          className="relative mt-8 flex snap-x snap-mandatory gap-4 overflow-x-auto scroll-smooth px-[calc(50%-130px)] pb-4 outline-none [scrollbar-width:none] focus-visible:ring-2 focus-visible:ring-leaf/60 sm:px-8 [&::-webkit-scrollbar]:hidden"
        >
          {PRODUCTS.map((p, i) => (
            <li key={p.id} aria-label={`${i + 1} sur ${PRODUCTS.length}`} {...reveal(i + 1, "w-[260px] shrink-0 snap-center")}>
              <div className="flex h-full flex-col items-center rounded-[28px] border border-white/70 bg-white/50 p-5 shadow-[0_18px_40px_-24px_rgba(18,55,42,.45)] backdrop-blur-md">
                <div className="relative flex h-52 w-full items-end justify-center">
                  <span aria-hidden className="absolute inset-x-[16%] bottom-0 top-0 rounded-t-full bg-gradient-to-b from-sprout/50 to-white/10" />
                  <span aria-hidden className="absolute bottom-[-4px] left-1/2 h-3.5 w-[46%] -translate-x-1/2 rounded-[50%] bg-[radial-gradient(closest-side,rgba(18,55,42,.35),transparent)]" />
                  <Product p={p} className="relative h-[80%]" sizes="200px" />
                </div>
                <div className="mt-5 flex-1 text-center">
                  <div className="font-display text-lg font-bold text-spruce">{p.name}</div>
                  <div className="text-xs font-medium tracking-wide text-spruce/65">{p.brand}</div>
                  {p.priceCents !== null && <div className="mt-1 font-bold text-spruce">{formatMoney(p.priceCents)}</div>}
                  {photoPending(p) && <Pending />}
                </div>
                <button type="button" onClick={() => openWith(p.id)}
                  className="mt-4 min-h-11 w-full rounded-full bg-spruce px-4 text-sm font-semibold text-white transition hover:bg-leaf">
                  {qty(p.id) > 0 ? `Dans ton panier (${qty(p.id)})` : "Ajouter au panier"}
                </button>
              </div>
            </li>
          ))}
        </ul>
        </div>

        <div className="container-site relative mt-4 flex items-center justify-center gap-3">
          <ArrowButton dir="prev" disabled={active === 0} onClick={() => scrollTo(active - 1)} />
          <div className="flex items-center rounded-full border border-white/70 bg-white/70 px-1.5 shadow-sm backdrop-blur" role="group" aria-label="Choisir un produit">
            {PRODUCTS.map((p, i) => (
              <button key={p.id} type="button" onClick={() => scrollTo(i)} aria-label={`Voir ${p.name}`} aria-current={i === active}
                className="grid h-11 w-6 place-items-center rounded-full focus-visible:outline-2 focus-visible:outline-leaf">
                <span className={`block h-2 rounded-full transition-all duration-300 motion-reduce:transition-none ${i === active ? "w-5 bg-spruce" : "w-2 bg-spruce/25"}`} />
              </button>
            ))}
          </div>
          <ArrowButton dir="next" disabled={active === PRODUCTS.length - 1} onClick={() => scrollTo(active + 1)} />
        </div>
      </div>
    </section>
  );
}

function Pending() {
  return <span className="mx-auto mt-1 inline-block rounded-full bg-citrus/20 px-2 py-0.5 text-[10px] font-semibold text-[#7a4c0c]">Photo à venir</span>;
}

function Product({ p, className, sizes }: { p: ShopProduct; className: string; sizes: string }) {
  const cls = `w-auto max-w-full object-contain drop-shadow-[0_10px_12px_rgba(18,55,42,.22)] ${className}`;
  // eslint-disable-next-line @next/next/no-img-element
  if (p.imageUrl) return <img src={p.imageUrl} alt={`${p.name}, ${p.brand}`} loading="lazy" className={cls} />;
  return (
    <Image
      src={FALLBACK_JAR}
      alt={photoPending(p) ? `Photo à venir pour ${p.name} (${p.brand}) : pot I AM NUTRITION temporaire` : `Pot ${p.name}, ${p.brand}`}
      sizes={sizes}
      className={cls}
    />
  );
}

function ArrowButton({ dir, disabled, onClick }: { dir: "prev" | "next"; disabled: boolean; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} disabled={disabled} aria-label={dir === "prev" ? "Produit précédent" : "Produit suivant"}
      className="grid size-11 place-items-center rounded-full border border-white/80 bg-white/70 text-spruce shadow-sm backdrop-blur transition hover:bg-white disabled:opacity-35 focus-visible:outline-2 focus-visible:outline-leaf">
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        {dir === "prev" ? <path d="M15 18l-6-6 6-6" /> : <path d="M9 18l6-6-6-6" />}
      </svg>
    </button>
  );
}
