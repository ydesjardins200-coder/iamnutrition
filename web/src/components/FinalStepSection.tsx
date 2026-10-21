"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import photo from "@/assets/home/cta_paysage.jpg";
import { FAQ } from "@/lib/content";

/** Last area of the home page: FAQ and final CTA (pricing: PricingSection). */
export function FinalStepSection() {
  const root = useRef<HTMLElement>(null);
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setVisible(true); io.disconnect(); } }, { threshold: 0.08 });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  const reveal = (i: number, extra = "") => ({
    className: `${extra} transition-[opacity,transform] duration-700 ease-[cubic-bezier(.2,.8,.2,1)] motion-reduce:transition-none ${visible ? "opacity-100 translate-y-0" : "opacity-0 translate-y-4 motion-reduce:opacity-100 motion-reduce:translate-y-0"}`,
    style: { transitionDelay: visible ? `${i * 90}ms` : "0ms" },
  });

  return (
    <section ref={root} className="relative isolate overflow-hidden pb-6 pt-16 sm:pt-20" aria-labelledby="faq">

      <div className="container-site">
        <div className="grid gap-5 lg:grid-cols-[1.05fr_1fr]">
          <div {...reveal(0, "rounded-[28px] bg-spruce p-6 text-white shadow-[0_30px_60px_-34px_rgba(18,55,42,.8)] sm:p-8")}>
            <h2 id="faq" className="font-display text-2xl font-bold sm:text-3xl">Questions fréquentes</h2>
            <Accordion />
          </div>

          <div {...reveal(1, "relative min-h-[420px] overflow-hidden rounded-[28px] shadow-[0_30px_60px_-34px_rgba(18,55,42,.8)]")}>
            <Image src={photo} alt="Randonneuse assise sur un rocher qui contemple un lac et les montagnes au coucher du soleil"
              fill sizes="(min-width:1024px) 50vw, 100vw" placeholder="blur" className="object-cover object-[45%_40%]" />
            <div aria-hidden className="absolute inset-0 bg-[linear-gradient(180deg,rgba(18,55,42,0)_30%,rgba(18,55,42,.55)_62%,rgba(18,55,42,.9)_100%)]" />
            <div className="absolute inset-x-0 bottom-0 flex flex-col items-start gap-5 p-6 text-white sm:p-8">
              <h2 className="max-w-md font-display text-3xl font-bold leading-tight sm:text-4xl">Tes besoins en deux minutes. Gratuitement.</h2>
              <Link href="/calculateur" className="btn-light inline-flex min-h-11 items-center gap-2 !px-6 !py-3">
                Calculer mes besoins
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M5 12h14M13 6l6 6-6 6" /></svg>
              </Link>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

/** Accessible accordion (buttons + aria-expanded), animated height via grid-rows, no jump. */
function Accordion() {
  const [open, setOpen] = useState<number | null>(null);
  const id = useId();
  return (
    <div className="mt-4 divide-y divide-white/10 border-t border-white/10">
      {FAQ.map((f, i) => {
        const isOpen = open === i;
        return (
          <div key={f.q}>
            <h3>
              <button type="button" id={`${id}-b${i}`} aria-expanded={isOpen} aria-controls={`${id}-p${i}`}
                onClick={() => setOpen(isOpen ? null : i)}
                className="flex min-h-12 w-full items-center justify-between gap-4 rounded-lg py-3 text-left text-[0.98rem] font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#9fdc76]">
                {f.q}
                <span aria-hidden className={`grid size-7 shrink-0 place-items-center rounded-full bg-white/10 transition-transform duration-300 motion-reduce:transition-none ${isOpen ? "rotate-45" : ""}`}>
                  <svg width="12" height="12" viewBox="0 0 12 12"><path d="M6 1v10M1 6h10" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /></svg>
                </span>
              </button>
            </h3>
            <div id={`${id}-p${i}`} role="region" aria-labelledby={`${id}-b${i}`}
              className={`grid transition-[grid-template-rows] duration-300 ease-out motion-reduce:transition-none ${isOpen ? "grid-rows-[1fr]" : "grid-rows-[0fr]"}`}>
              <div className="overflow-hidden" inert={!isOpen}>
                <p className="pb-4 pr-10 text-sm leading-relaxed text-sprout/85">{f.a}</p>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
