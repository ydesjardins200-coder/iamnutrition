"use client";

/** Shared building blocks of the marketing pages (Fonctionnalités, Professionnels). */
import { useEffect, useRef, useState } from "react";

export type Status = "dispo" | "dev" | "venir" | "prevu";
export const STATUS: Record<Status, { label: string; cls: string }> = {
  dispo: { label: "Disponible", cls: "bg-[#e3f2df] text-[#235c26] ring-[#3e8e41]/25" },
  dev: { label: "En développement", cls: "bg-[#fcefd6] text-[#7a4c0c] ring-[#e9a23b]/30" },
  venir: { label: "À venir", cls: "bg-[#efe6f2] text-[#5a3b65] ring-[#7d5a86]/25" },
  prevu: { label: "Prévu au portail", cls: "bg-[#fcefd6] text-[#7a4c0c] ring-[#e9a23b]/30" },
};

export const Glass = ({ children, className = "" }: { children: React.ReactNode; className?: string }) => (
  <div className={`plan-glass rounded-[26px] ${className}`}>{children}</div>
);

export function Kicker({ icon, label }: { icon: React.ReactNode; label: string }) {
  return (
    <span className="inline-flex items-center gap-2.5 font-semibold text-leaf">
      <span className="grid h-10 w-10 place-items-center rounded-2xl border border-white bg-[linear-gradient(135deg,#ffffff,#d6ebc4)] shadow-[0_8px_16px_-10px_rgba(62,142,65,.8),inset_0_1px_0_#fff]">{icon}</span>
      {label}
    </span>
  );
}

export function StatusChip({ s, small = false }: { s: Status; small?: boolean }) {
  return <span className={`inline-flex shrink-0 items-center rounded-full font-semibold ring-1 ${STATUS[s].cls} ${small ? "ml-1 px-2 py-0.5 text-[11px] align-middle" : "px-2.5 py-1 text-xs"}`}>{STATUS[s].label}</span>;
}

export function Bullet({ children }: { children: React.ReactNode }) {
  return (
    <li className="flex gap-3 text-spruce">
      <span className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-sprout text-leaf"><svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="m5 12 5 5L20 7" /></svg></span>
      <span>{children}</span>
    </li>
  );
}

export function Reveal({ children, className = "", delay = 0 }: { children: React.ReactNode; className?: string; delay?: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setSeen(true); io.disconnect(); } }, { threshold: 0.15 });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return (
    <div ref={ref} style={{ transitionDelay: seen ? `${delay * 100}ms` : "0ms" }}
      className={`transition-[opacity,transform] duration-700 ease-[cubic-bezier(.2,.8,.2,1)] motion-reduce:transition-none ${seen ? "translate-y-0 opacity-100" : "translate-y-4 opacity-0 motion-reduce:translate-y-0 motion-reduce:opacity-100"} ${className}`}>
      {children}
    </div>
  );
}

export const Arrow = ({ down = false }: { down?: boolean }) => <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={down ? "M12 5v14M6 13l6 6 6-6" : "M5 12h14M13 6l6 6-6 6"} /></svg>;
