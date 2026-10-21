"use client";

import type { LucideIcon } from "lucide-react";
import { AnimatePresence, motion, useMotionValue, useSpring, useTransform } from "motion/react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { usePrefersReducedMotion } from "./hero/shared";

export interface FeatureDetail {
  Icon: LucideIcon;
  title: string;
  text: string;
  soon?: boolean;
  long: string;
  points: string[];
  Mock: () => React.ReactElement;
}

/**
 * Feature lightbox: 3D phone (tilt + float + pointer), floating glass chips,
 * description on the right, navigation between the 9 features (arrows, ← → keys), Esc to close.
 */
export function FeatureLightbox({ items, index, onClose, onIndex }:
  { items: FeatureDetail[]; index: number | null; onClose: () => void; onIndex: (i: number) => void }) {
  const reduced = usePrefersReducedMotion();
  const closeBtn = useRef<HTMLButtonElement>(null);
  const opener = useRef<Element | null>(null);
  const open = index !== null;

  // Focus, scroll lock, keyboard.
  useEffect(() => {
    if (!open) return;
    opener.current = document.activeElement;
    closeBtn.current?.focus();
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = prev; (opener.current as HTMLElement | null)?.focus?.(); };
  }, [open]);

  useEffect(() => {
    if (index === null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key === "ArrowRight") onIndex((index + 1) % items.length);
      if (e.key === "ArrowLeft") onIndex((index - 1 + items.length) % items.length);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [index, items.length, onClose, onIndex]);

  // 3D tilt following the pointer.
  const mx = useMotionValue(0), my = useMotionValue(0);
  const sx = useSpring(mx, { stiffness: 90, damping: 16 }), sy = useSpring(my, { stiffness: 90, damping: 16 });
  const rotY = useTransform(sx, (v) => -16 + v * 10);
  const rotX = useTransform(sy, (v) => 6 - v * 8);
  const onMove = (e: React.PointerEvent) => {
    if (reduced || e.pointerType !== "mouse") return;
    const r = e.currentTarget.getBoundingClientRect();
    mx.set(((e.clientX - r.left) / r.width) * 2 - 1);
    my.set(((e.clientY - r.top) / r.height) * 2 - 1);
  };

  const f = index !== null ? items[index] : null;

  // Portal into <body>: an ancestor with backdrop-filter/transform would otherwise trap position:fixed.
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  if (!mounted) return null;

  return createPortal(
    <AnimatePresence>
      {f && index !== null && (
        <motion.div key="lightbox" className="fixed inset-0 z-[100] flex items-center justify-center p-3 sm:p-6"
          initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: reduced ? 0 : 0.25 }}>
          <div aria-hidden className="absolute inset-0 bg-[radial-gradient(circle_at_30%_40%,rgba(62,142,65,.35),rgba(6,22,16,.88)_60%)] backdrop-blur-md" onClick={onClose} />

          <motion.div role="dialog" aria-modal="true" aria-labelledby="lightbox-title"
            className="relative grid max-h-[94svh] w-full max-w-5xl overflow-y-auto overflow-x-hidden rounded-[32px] border border-white/20 bg-[linear-gradient(150deg,rgba(255,255,255,.96),rgba(236,246,230,.92))] shadow-[0_60px_120px_-40px_rgba(0,0,0,.7)] md:grid-cols-[1.05fr_1fr] md:overflow-hidden"
            initial={reduced ? false : { opacity: 0, y: 40, scale: 0.96, rotateX: 8 }} animate={{ opacity: 1, y: 0, scale: 1, rotateX: 0 }}
            exit={reduced ? undefined : { opacity: 0, y: 24, scale: 0.97 }} transition={{ duration: 0.45, ease: [0.2, 0.8, 0.2, 1] }}
            style={{ transformPerspective: 1400 }}>

            <button ref={closeBtn} type="button" onClick={onClose} aria-label="Fermer"
              className="sticky right-3 top-3 z-20 col-span-full -mb-11 ml-auto mr-3 mt-3 grid h-11 w-11 place-items-center rounded-full bg-white/85 text-spruce shadow-md backdrop-blur transition hover:bg-white focus-visible:outline-2 focus-visible:outline-leaf md:absolute md:m-0">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden><path d="M6 6l12 12M18 6 6 18" /></svg>
            </button>

            {/* 3D stage */}
            <div onPointerMove={onMove} onPointerLeave={() => { mx.set(0); my.set(0); }}
              className="relative flex min-h-[340px] items-center justify-center overflow-hidden bg-[radial-gradient(circle_at_50%_45%,#2f6e48,#12372a_55%,#0a2219)] py-8 md:min-h-[600px] [perspective:1300px]">
              <span aria-hidden className="absolute left-1/2 top-1/2 h-[380px] w-[380px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[radial-gradient(circle,rgba(159,220,118,.35),transparent_65%)] blur-2xl" />
              <span aria-hidden className="absolute bottom-[8%] left-1/2 h-8 w-56 -translate-x-1/2 rounded-[50%] bg-black/40 blur-xl" />
              <AnimatePresence mode="wait">
                <motion.div key={index} className="relative [transform-style:preserve-3d]"
                  initial={reduced ? false : { opacity: 0, rotateY: -45, y: 30 }} animate={{ opacity: 1, rotateY: 0, y: 0 }}
                  exit={reduced ? undefined : { opacity: 0, rotateY: 30, y: -10 }} transition={{ duration: 0.55, ease: [0.2, 0.8, 0.2, 1] }}>
                  <motion.div style={{ rotateY: reduced ? -12 : rotY, rotateX: reduced ? 4 : rotX }} className="lb-float [transform-style:preserve-3d]">
                    <div className="[zoom:0.56] sm:[zoom:0.8] md:[zoom:1]">
                      <f.Mock />
                    </div>
                    {/* Floating chips in front of the phone */}
                    <span aria-hidden className="absolute -left-10 top-[22%] hidden items-center gap-2 rounded-2xl border border-white/60 bg-white/80 px-3 py-2 text-xs font-semibold text-spruce shadow-xl backdrop-blur md:flex"
                      style={{ transform: "translateZ(70px)" }}>
                      <f.Icon size={16} className="text-leaf" /> {f.title}
                    </span>
                    <span aria-hidden className="absolute -right-8 bottom-[18%] hidden rounded-2xl border border-white/60 bg-white/80 px-3 py-2 text-xs font-semibold text-spruce shadow-xl backdrop-blur md:block"
                      style={{ transform: "translateZ(90px)" }}>
                      {f.soon ? "Bientôt" : "Inclus"}
                    </span>
                  </motion.div>
                </motion.div>
              </AnimatePresence>
            </div>

            {/* Description */}
            <div className="relative flex flex-col p-6 sm:p-9">
              <AnimatePresence mode="wait">
                <motion.div key={index} className="flex flex-1 flex-col"
                  initial={reduced ? false : { opacity: 0, x: 24 }} animate={{ opacity: 1, x: 0 }} exit={reduced ? undefined : { opacity: 0, x: -16 }}
                  transition={{ duration: 0.35, ease: [0.2, 0.8, 0.2, 1] }}>
                  <span className="grid h-14 w-14 place-items-center rounded-2xl border border-white bg-[linear-gradient(135deg,#ffffff,#d6ebc4)] text-leaf shadow-[0_10px_20px_-10px_rgba(62,142,65,.8),inset_0_1px_0_#fff]">
                    <f.Icon size={28} strokeWidth={2} aria-hidden />
                  </span>
                  <h2 id="lightbox-title" className="mt-5 flex flex-wrap items-center gap-3 pr-10 font-display text-3xl font-extrabold text-spruce">
                    {f.title}
                    {f.soon && <span className="rounded-full bg-[#fcefd6] px-2.5 py-1 text-sm font-semibold text-[#7a4c0c]">Bientôt</span>}
                  </h2>
                  <p className="mt-3 text-lg text-spruce/80">{f.long}</p>
                  <ul className="mt-5 flex flex-col gap-2.5">
                    {f.points.map((pt, i) => (
                      <motion.li key={pt} className="flex items-start gap-3 text-base text-spruce"
                        initial={reduced ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15 + i * 0.08 }}>
                        <span className="mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full bg-sprout text-leaf">
                          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="m5 12 5 5L20 7" /></svg>
                        </span>
                        {pt}
                      </motion.li>
                    ))}
                  </ul>
                  <div className="mt-auto flex flex-wrap items-center gap-3 pt-8">
                    {f.soon ? (
                      <span className="rounded-full bg-spruce/[0.06] px-5 py-3 text-sm font-semibold text-spruce/70">Arrive bientôt dans l&apos;app</span>
                    ) : (
                      <Link href="/inscription" className="btn-primary min-h-12 !px-6">Essayer gratuitement</Link>
                    )}
                  </div>
                </motion.div>
              </AnimatePresence>

              {/* Navigation between the 9 features */}
              <div className="mt-6 flex items-center justify-between border-t border-spruce/10 pt-4">
                <button type="button" onClick={() => onIndex((index - 1 + items.length) % items.length)} aria-label="Fonctionnalité précédente"
                  className="grid h-11 w-11 place-items-center rounded-full border border-spruce/15 bg-white text-spruce transition hover:border-leaf">
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden><path d="M19 12H5M11 6l-6 6 6 6" /></svg>
                </button>
                <div className="flex items-center gap-1.5" aria-label={`${index + 1} sur ${items.length}`}>
                  {items.map((it, i) => (
                    <button key={it.title} type="button" onClick={() => onIndex(i)} aria-label={it.title} aria-current={i === index ? "true" : undefined}
                      className="grid h-11 w-4 place-items-center">
                      <span className={`block h-2 rounded-full transition-all ${i === index ? "w-5 bg-leaf" : "w-2 bg-spruce/20"}`} />
                    </button>
                  ))}
                </div>
                <button type="button" onClick={() => onIndex((index + 1) % items.length)} aria-label="Fonctionnalité suivante"
                  className="grid h-11 w-11 place-items-center rounded-full border border-spruce/15 bg-white text-spruce transition hover:border-leaf">
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden><path d="M5 12h14M13 6l6 6-6 6" /></svg>
                </button>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}
