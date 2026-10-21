"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import bgDesktop from "@/assets/supplements/fond-desktop.jpg";
import bgMobile from "@/assets/supplements/fond-mobile.jpg";
import { SUPPLEMENT_PRODUCTS as PRODUCTS } from "@/lib/supplements";

/**
 * "Nos suppléments" section.
 * Desktop ≥1280: the 9 products stand on the stone shelf of the background (stage at the image ratio 12:5,
 * so the shelf stays exactly under the products). Below: scroll-snap carousel of glass cards.
 * The background contains no product: the real photos (lib/supplements.ts) are placed on top.
 */
export function SupplementsSection() {
  const root = useRef<HTMLElement>(null);
  const track = useRef<HTMLUListElement>(null);
  const [visible, setVisible] = useState(false);
  const [active, setActive] = useState(0);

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
    <>
      <h2 id="supplements" className="font-display text-4xl font-bold text-spruce sm:text-5xl">Nos suppléments</h2>
      <p className="mt-3 text-base text-spruce/75 sm:text-lg">Des produits de qualité pour t&apos;accompagner dans ton parcours.</p>
    </>
  );

  return (
    <section ref={root} aria-labelledby="supplements" className="relative overflow-hidden bg-paper">
      {/* ---------- Desktop: stage at the ratio of the background (3840×1600) ---------- */}
      <div className="relative hidden aspect-[12/5] w-full xl:block">
        <Image src={bgDesktop} alt="" fill sizes="100vw" quality={80} className="object-cover" placeholder="blur" />
        <div {...reveal(0, "absolute inset-x-0 top-[7%] mx-auto max-w-[1440px] px-20")}>{header}</div>

        {/* Products: their base rests on the shelf top (65% of the stage); labels on its front face (70–86%). */}
        <ul className="absolute inset-x-0 bottom-[14%] top-[33%] mx-auto grid max-w-[1440px] grid-cols-9 gap-3 px-16">
          {PRODUCTS.map((p, i) => (
            <li key={p.name} {...reveal(i + 1, "group relative")}>
              <div className="absolute inset-x-0 top-0 bottom-[39.6%] flex items-end justify-center">
                <span aria-hidden className="absolute inset-x-[8%] bottom-0 top-[6%] rounded-t-full border border-b-0 border-white/60 bg-white/[0.18] backdrop-blur-[2px]" />
                <span aria-hidden className="absolute bottom-[-7px] left-1/2 h-4 w-[64%] -translate-x-1/2 rounded-[50%] bg-[radial-gradient(closest-side,rgba(18,55,42,.4),transparent)] transition-[transform,opacity] duration-300 group-hover:scale-90 group-hover:opacity-70 motion-reduce:transition-none" />
                <Product p={p} className="relative h-[72%] transition-transform duration-300 ease-out group-hover:-translate-y-1.5 motion-reduce:transition-none" sizes="160px" />
              </div>
              <div className="absolute inset-x-0 top-[69.8%] flex min-h-[68px] flex-col justify-center rounded-2xl border border-white/70 bg-white/40 px-2 py-2 text-center shadow-[0_6px_18px_-10px_rgba(18,55,42,.35)] backdrop-blur-md">
                <div className="font-display text-[15px] font-bold leading-tight text-spruce [overflow-wrap:anywhere]">{p.name}</div>
                <div className="mt-0.5 text-[11px] font-medium tracking-wide text-spruce/65">{p.brand}</div>
              </div>
            </li>
          ))}
        </ul>
      </div>

      {/* ---------- Mobile / tablet: carousel ---------- */}
      <div className="relative py-16 xl:hidden">
        <Image src={bgMobile} alt="" fill sizes="100vw" quality={75} className="object-cover object-bottom" placeholder="blur" />
        <div {...reveal(0, "container-site relative")}>{header}</div>

        <ul
          ref={track}
          onScroll={onScroll}
          onKeyDown={onKey}
          tabIndex={0}
          role="region"
          aria-roledescription="carrousel"
          aria-label="Nos suppléments (flèches gauche et droite pour défiler)"
          className="relative mt-10 flex snap-x snap-mandatory gap-4 overflow-x-auto scroll-smooth px-[calc(50%-130px)] pb-4 outline-none [scrollbar-width:none] focus-visible:ring-2 focus-visible:ring-leaf/60 sm:px-8 [&::-webkit-scrollbar]:hidden"
        >
          {PRODUCTS.map((p, i) => (
            <li key={p.name} aria-label={`${i + 1} sur ${PRODUCTS.length}`} {...reveal(i + 1, "w-[260px] shrink-0 snap-center")}>
              <div className="flex h-full flex-col items-center rounded-[28px] border border-white/70 bg-white/50 p-5 shadow-[0_18px_40px_-24px_rgba(18,55,42,.45)] backdrop-blur-md">
                <div className="relative flex h-52 w-full items-end justify-center">
                  <span aria-hidden className="absolute inset-x-[16%] bottom-0 top-0 rounded-t-full bg-gradient-to-b from-sprout/50 to-white/10" />
                  <span aria-hidden className="absolute bottom-[-4px] left-1/2 h-3.5 w-[46%] -translate-x-1/2 rounded-[50%] bg-[radial-gradient(closest-side,rgba(18,55,42,.35),transparent)]" />
                  <Product p={p} className="relative h-[80%]" sizes="200px" />
                </div>
                <div className="mt-5 text-center">
                  <div className="font-display text-lg font-bold text-spruce">{p.name}</div>
                  <div className="text-xs font-medium tracking-wide text-spruce/65">{p.brand}</div>
                </div>
              </div>
            </li>
          ))}
        </ul>

        <div className="container-site relative mt-4 flex items-center justify-center gap-3">
          <ArrowButton dir="prev" disabled={active === 0} onClick={() => scrollTo(active - 1)} />
          <div className="flex items-center" role="group" aria-label="Choisir un produit">
            {PRODUCTS.map((p, i) => (
              <button key={p.name} type="button" onClick={() => scrollTo(i)} aria-label={`Voir ${p.name}`} aria-current={i === active}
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

function Product({ p, className, sizes }: { p: (typeof PRODUCTS)[number]; className: string; sizes: string }) {
  return (
    <Image
      src={p.image}
      alt={`Pot ${p.name}, ${p.brand}`}
      sizes={sizes}
      className={`w-auto max-w-full object-contain drop-shadow-[0_10px_12px_rgba(18,55,42,.22)] ${className}`}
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
