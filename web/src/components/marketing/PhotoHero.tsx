"use client";

import { motion, useScroll, useTransform } from "motion/react";
import Image, { type StaticImageData } from "next/image";
import Link from "next/link";
import { useRef } from "react";
import { usePrefersReducedMotion } from "../hero/shared";

/**
 * Full-screen photo hero for internal pages (Pexels photos, free license).
 * Slow zoom (Ken Burns) + scroll parallax on the photo, staggered text entry,
 * floating glass element on the right (`aside`). Reduced motion respected.
 */
export function PhotoHero({ image, alt, position = "50% 50%", kicker, title, accent, text, primary, secondary, trust, aside }: {
  image: StaticImageData; alt: string; position?: string;
  kicker: string; title: string; accent?: string; text: string;
  primary: { href: string; label: string }; secondary?: { href: string; label: string };
  trust?: string[]; aside?: React.ReactNode;
}) {
  const root = useRef<HTMLElement>(null);
  const reduced = usePrefersReducedMotion();
  const { scrollYProgress } = useScroll({ target: root, offset: ["start start", "end start"] });
  const y = useTransform(scrollYProgress, [0, 1], ["0%", reduced ? "0%" : "12%"]);
  const fade = useTransform(scrollYProgress, [0, 0.7], [1, reduced ? 1 : 0.2]);

  const item = (i: number) => ({
    initial: reduced ? false : { opacity: 0, y: 22 },
    animate: { opacity: 1, y: 0 },
    transition: { duration: 0.7, delay: 0.15 + i * 0.1, ease: [0.2, 0.8, 0.2, 1] as const },
  });

  return (
    <section ref={root} className="relative isolate flex min-h-[88svh] items-end overflow-hidden bg-spruce lg:min-h-[92svh] lg:items-center">
      <motion.div aria-hidden={false} className="absolute inset-0 -z-10" style={{ y }}>
        <div className={`absolute -inset-[4%] ${reduced ? "" : "hero-kenburns"}`}>
          <Image src={image} alt={alt} fill priority placeholder="blur" sizes="100vw" className="object-cover" style={{ objectPosition: position }} />
        </div>
      </motion.div>
      {/* Spruce gradient: left (desktop) / bottom (mobile) for legibility */}
      <div aria-hidden className="absolute inset-0 -z-10 bg-[linear-gradient(180deg,rgba(12,38,29,.4)_0%,rgba(12,38,29,0)_22%,rgba(12,38,29,.55)_48%,rgba(12,38,29,.92)_80%)] lg:bg-[linear-gradient(90deg,rgba(12,38,29,.9)_0%,rgba(12,38,29,.7)_34%,rgba(12,38,29,.15)_62%,rgba(12,38,29,0)_78%),linear-gradient(0deg,rgba(12,38,29,.55),rgba(12,38,29,0)_35%)]" />

      <motion.div style={{ opacity: fade }} className="mx-auto grid w-full max-w-[1320px] items-center gap-10 px-6 pb-14 pt-28 sm:px-8 lg:grid-cols-[1.1fr_0.9fr] lg:pb-20 lg:pt-32 xl:px-12">
        <div className="text-white">
          <motion.p {...item(0)} className="inline-flex items-center gap-2 rounded-full bg-white/12 px-3.5 py-1.5 text-sm font-semibold text-[#9fdc76] ring-1 ring-white/25 backdrop-blur">
            <span className="h-1.5 w-1.5 rounded-full bg-[#9fdc76]" />{kicker}
          </motion.p>
          <motion.h1 {...item(1)} className="mt-5 max-w-[15ch] font-display text-[2.7rem] font-extrabold leading-[1.02] sm:text-6xl xl:text-[4.4rem]">
            {title}{accent && <span className="block text-[#9fdc76]">{accent}</span>}
          </motion.h1>
          <motion.p {...item(2)} className="mt-5 max-w-xl text-lg text-white/90">{text}</motion.p>
          <motion.div {...item(3)} className="mt-8 flex flex-wrap gap-3">
            <Link href={primary.href} className="btn-primary min-h-12 !px-6 text-base shadow-[0_14px_34px_-10px_rgba(62,142,65,.9)]">
              {primary.label}<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M5 12h14M13 6l6 6-6 6" /></svg>
            </Link>
            {secondary && (
              <a href={secondary.href} className="inline-flex min-h-12 items-center rounded-full bg-white/12 px-6 font-semibold text-white ring-1 ring-white/40 backdrop-blur transition hover:bg-white/20">{secondary.label}</a>
            )}
          </motion.div>
          {trust && (
            <motion.ul {...item(4)} className="mt-8 flex flex-wrap gap-x-6 gap-y-2 text-sm text-white/85">
              {trust.map((t) => (
                <li key={t} className="flex items-center gap-2">
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#9fdc76" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="m5 12 5 5L20 7" /></svg>{t}
                </li>
              ))}
            </motion.ul>
          )}
        </div>
        {aside && (
          <motion.div initial={reduced ? false : { opacity: 0, y: 40, rotateY: -12 }} animate={{ opacity: 1, y: 0, rotateY: 0 }}
            transition={{ duration: 0.9, delay: 0.45, ease: [0.2, 0.8, 0.2, 1] }} className="hidden justify-center [perspective:1400px] lg:flex">
            <div className="hero-bob">{aside}</div>
          </motion.div>
        )}
      </motion.div>

      <a href="#suite" aria-label="Défiler vers la suite" className="absolute bottom-6 left-1/2 hidden -translate-x-1/2 text-white/70 transition hover:text-white lg:block">
        <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" className="hero-scroll" aria-hidden><path d="M12 5v14M6 13l6 6 6-6" /></svg>
      </a>
    </section>
  );
}

/** Sticky conversion bar: appears after the hero, hides at the bottom of the page. */
export function StickyCta({ text, primary, secondary }: { text: string; primary: { href: string; label: string }; secondary?: { href: string; label: string } }) {
  const { scrollY } = useScroll();
  const reduced = usePrefersReducedMotion();
  const show = useTransform(scrollY, (v) => {
    if (typeof window === "undefined") return 0;
    const max = document.documentElement.scrollHeight - window.innerHeight;
    return v > window.innerHeight * 0.75 && v < max - 700 ? 1 : 0;
  });
  const yv = useTransform(show, (s) => (s ? 0 : reduced ? 0 : 90));
  return (
    <motion.div style={{ opacity: show, y: yv, pointerEvents: useTransform(show, (s) => (s ? "auto" : "none")) }}
      transition={{ duration: 0.3 }} className="fixed inset-x-3 bottom-3 z-30 sm:inset-x-auto sm:bottom-6 sm:right-6">
      <div className="flex items-center gap-3 rounded-full border border-white/20 bg-[rgba(12,38,29,.88)] py-2 pl-5 pr-2 text-white shadow-[0_24px_50px_-20px_rgba(0,0,0,.6)] backdrop-blur-xl">
        <span className="hidden whitespace-nowrap text-sm font-medium sm:block">{text}</span>
        {secondary && <Link href={secondary.href} className="hidden min-h-10 items-center whitespace-nowrap rounded-full px-4 text-sm font-semibold text-white/85 hover:text-white md:inline-flex">{secondary.label}</Link>}
        <Link href={primary.href} className="btn-primary min-h-11 flex-1 whitespace-nowrap !px-5 text-sm sm:flex-none">{primary.label}</Link>
      </div>
    </motion.div>
  );
}

/** Mid-page conversion band (light glass). */
export function CtaBand({ title, text, primary, secondary }: { title: string; text: string; primary: { href: string; label: string }; secondary?: { href: string; label: string } }) {
  return (
    <div className="plan-glass flex flex-col items-start gap-5 rounded-[26px] p-6 sm:p-8 md:flex-row md:items-center md:justify-between">
      <div>
        <p className="font-display text-xl font-bold text-spruce sm:text-2xl">{title}</p>
        <p className="mt-1 text-spruce/75">{text}</p>
      </div>
      <div className="flex flex-wrap gap-3">
        {secondary && <Link href={secondary.href} className="btn-ghost min-h-12 border-[#c9d6c2] bg-white !px-5">{secondary.label}</Link>}
        <Link href={primary.href} className="btn-primary min-h-12 !px-6">{primary.label}</Link>
      </div>
    </div>
  );
}
