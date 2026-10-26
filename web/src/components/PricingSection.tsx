"use client";

import { useEffect, useRef, useState } from "react";
import { PREMIUM_LIST } from "@/lib/content";
import { PlanCards } from "./PlanCards";

/** Icons for the Premium list (same order as PREMIUM_LIST). */
const ICONS = [
  "M3 2v7c0 1.1.9 2 2 2h4a2 2 0 0 0 2-2V2M7 2v20M21 15V2a5 5 0 0 0-5 5v6c0 1.1.9 2 2 2h3Zm0 0v7",
  "M7 3v3M17 3v3M4 8h16M5 5h14a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1ZM8 12h3M8 16h6",
  "M4 20V10M10 20V4M16 20v-7M22 20H2",
  "M5 11h14a7 7 0 0 1-14 0ZM9 7c0-1.5 1-2 1-3M13 7c0-1.5 1-2 1-3",
  "M12 3l2.5 5.5L20 9l-4 4 1 6-5-3-5 3 1-6-4-4 5.5-.5Z",
  "M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0ZM17 6h3v2a3 3 0 0 1-3 3M7 6H4v2a3 3 0 0 0 3 3",
  "M21 11.5a8.4 8.4 0 0 1-9 8.4 8.6 8.6 0 0 1-3.9-1L3 20l1.1-4.6A8.4 8.4 0 1 1 21 11.5Z",
];

/** "Des forfaits qui s'adaptent à tes objectifs": premium Floating Glass, same language as "Dans ta poche". */
export function PricingSection() {
  const root = useRef<HTMLElement>(null);
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setVisible(true); io.disconnect(); } }, { threshold: 0.12 });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  const reveal = (i: number, extra = "") => ({
    className: `${extra} transition-[opacity,transform] duration-700 ease-[cubic-bezier(.2,.8,.2,1)] motion-reduce:transition-none ${visible ? "opacity-100 translate-y-0" : "opacity-0 translate-y-4 motion-reduce:opacity-100 motion-reduce:translate-y-0"}`,
    style: { transitionDelay: visible ? `${i * 90}ms` : "0ms" },
  });

  return (
    <section ref={root} aria-labelledby="forfaits" className="pricing-bg relative isolate overflow-hidden py-20 sm:py-28">
      <div aria-hidden className="pointer-events-none absolute inset-0 -z-10 bg-[url('/images/pricing/vagues.svg')] bg-[length:100%_100%]" />
      <div className="mx-auto w-full max-w-[1200px] px-5 sm:px-8">
        <div {...reveal(0, "max-w-3xl")}>
          <h2 id="forfaits" className="font-display text-4xl font-extrabold leading-[1.05] text-spruce sm:text-5xl xl:text-[3.6rem]">Des forfaits qui s&apos;adaptent à tes objectifs</h2>
          <p className="mt-4 max-w-xl text-lg text-spruce/75">Choisis le plan qui te convient. Commence gratuitement, puis passe à Premium quand tu veux.</p>
        </div>

        <div {...reveal(1, "mt-12")}>
          <PlanCards withFree glass />
        </div>

        <div {...reveal(2, "mt-6")}><PremiumPanel /></div>
      </div>
    </section>
  );
}

/** Benefits common to the Premium plans (validated list, lib/content.ts). */
export function PremiumPanel() {
  return (
          <div className="plan-glass rounded-[26px] p-5 sm:p-7">
            <p className="font-display text-base font-bold text-spruce sm:text-lg">Inclus dans les forfaits Premium, en plus de tout ce qui est gratuit :</p>
            <ul className="mt-4 flex flex-wrap gap-2.5">
              {PREMIUM_LIST.map((f, i) => (
                <li key={f.label} className="flex items-center gap-2 rounded-full border border-white bg-white/75 px-3.5 py-2 text-sm text-spruce shadow-[0_6px_14px_-10px_rgba(18,55,42,.5)]">
                  <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" className="shrink-0 text-leaf" aria-hidden><path d={ICONS[i] ?? ICONS[0]} /></svg>
                  {f.label}
                  {f.soon && <span className="rounded-full bg-[#fcefd6] px-2 py-0.5 text-xs font-semibold text-[#7a4c0c]">Bientôt</span>}
                </li>
              ))}
            </ul>
            <p className="mt-4 text-xs text-spruce/65">Prix en dollars canadiens, taxes en sus. Annulable en tout temps.</p>
          </div>
  );
}
