"use client";

import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { MealType, UnitSystem } from "@/lib/api";
import { kgToLb } from "@/lib/format";

export const MEAL_LABEL: Record<MealType, string> = { Breakfast: "Déjeuner", Lunch: "Dîner", Dinner: "Souper", Snack: "Collations" };
export const MEALS: MealType[] = ["Breakfast", "Lunch", "Dinner", "Snack"];
/** The meal most likely being eaten at this hour (the member can change it). */
export function mealNow(): MealType {
  const h = new Date().getHours();
  return h < 10 ? "Breakfast" : h < 14 ? "Lunch" : h < 17 ? "Snack" : h < 21 ? "Dinner" : "Snack";
}
export const nf0 = new Intl.NumberFormat("fr-CA", { maximumFractionDigits: 0 });
export const nf1 = new Intl.NumberFormat("fr-CA", { maximumFractionDigits: 1 });

/** Weight shown in the user's unit (storage is in kg). */
export const fmtWeight = (kg: number, u: UnitSystem) => (u === "Metric" ? `${nf1.format(kg)} kg` : `${nf1.format(kgToLb(kg))} lb`);
export const fmtWeightDelta = (kg: number, u: UnitSystem) => {
  const v = u === "Metric" ? kg : kgToLb(kg);
  return `${v > 0 ? "+" : v < 0 ? "−" : ""}${nf1.format(Math.abs(v))} ${u === "Metric" ? "kg" : "lb"}`;
};

export function Card({ children, className = "", as: As = "section" }: { children: React.ReactNode; className?: string; as?: "section" | "div" }) {
  return <As className={`rounded-[28px] border border-spruce/[0.05] bg-white p-5 shadow-[0_1px_2px_rgba(18,55,42,.04),0_24px_48px_-32px_rgba(18,55,42,.32)] sm:p-6 ${className}`}>{children}</As>;
}

/** Card heading with an icon tile, an optional line of text and an action on the right. */
export function CardTitle({ icon, title, sub, action, tone = "leaf" }: { icon?: string; title: React.ReactNode; sub?: React.ReactNode; action?: React.ReactNode; tone?: "leaf" | "danger" | "citrus" | "sky" }) {
  const t = { leaf: "bg-sprout-2 text-leaf-dark", danger: "bg-[#fbeceb] text-[#a3321f]", citrus: "bg-[#fcefd6] text-[#8a5410]", sky: "bg-[#eef5fb] text-[#1d4f7a]" }[tone];
  return (
    <div className="flex items-start gap-3">
      {icon && <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-[14px] ${t}`}><Ico d={icon} size={19} /></span>}
      <div className="min-w-0 flex-1">
        <h2 className={`font-display text-lg font-bold leading-tight ${tone === "danger" ? "text-[#8a2a20]" : ""} ${icon ? "pt-0.5" : ""}`}>{title}</h2>
        {sub && <p className="mt-1 text-sm text-spruce/65">{sub}</p>}
      </div>
      {action}
    </div>
  );
}

/** Empty state: soft illustration, title, one line, actions. */
export function EmptyState({ icon, title, children, actions, className = "" }: { icon: string; title: string; children?: React.ReactNode; actions?: React.ReactNode; className?: string }) {
  return (
    <Card className={`app-rise flex flex-col items-center px-6 py-10 text-center sm:py-12 ${className}`}>
      <svg width="132" height="104" viewBox="0 0 132 104" aria-hidden className="text-leaf-dark">
        <ellipse cx="66" cy="96" rx="40" ry="5" fill="#12372a" fillOpacity=".06" />
        <path d="M24 52c0-26 18-44 42-44s44 16 44 40-20 42-46 42S24 78 24 52Z" fill="#eaf4e1" />
        <circle cx="104" cy="22" r="5" fill="#fcefd6" /><circle cx="22" cy="30" r="3.5" fill="#efe6f1" /><circle cx="114" cy="66" r="3" fill="#d6ebc4" />
        <path d="M96 14c6 0 9 4 9 9-6 0-9-4-9-9Z" fill="#a6dc8c" />
        <circle cx="66" cy="50" r="27" fill="#fff" />
        <g transform="translate(54 38)"><svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><path d={icon} /></svg></g>
      </svg>
      <h2 className="mt-4 font-display text-2xl font-bold">{title}</h2>
      {children && <div className="mx-auto mt-2 max-w-md text-spruce/70">{children}</div>}
      {actions && <div className="mt-6 flex flex-wrap justify-center gap-2">{actions}</div>}
    </Card>
  );
}

/** Floating confirmation, above the mobile tab bar. */
export function Toast({ children }: { children: React.ReactNode }) {
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-[calc(96px+env(safe-area-inset-bottom))] z-40 flex justify-center px-4 lg:bottom-8">
      <p role="status" className="app-rise pointer-events-auto flex max-w-md items-center gap-2 rounded-full bg-spruce px-5 py-3 text-sm font-semibold text-white shadow-[0_18px_40px_-14px_rgba(6,24,17,.7)]">
        <span className="grid h-5 w-5 place-items-center rounded-full bg-[#a6dc8c] text-spruce"><Ico d="m5 12 5 5L20 7" size={12} /></span>{children}
      </p>
    </div>
  );
}

/**
 * The page's main action repeated at the bottom of the content (mobile/tablet only), so it is not
 * confused with the tab bar's central "+" (which always adds a food).
 */
export function BottomAction({ children }: { children: React.ReactNode }) {
  return <div className="mt-6 lg:hidden [&>*]:w-full [&>*]:justify-center">{children}</div>;
}

export function PageHead({ title, sub, action, kicker }: { title: string; sub?: React.ReactNode; action?: React.ReactNode; kicker?: string }) {
  return (
    <div className="app-rise mb-5 flex flex-wrap items-end justify-between gap-3 sm:mb-7">
      <div>
        {kicker && <p className="mb-1 text-[12px] font-bold uppercase tracking-[0.14em] text-spruce/60">{kicker}</p>}
        <h1 className="font-display text-[2.1rem] font-bold leading-[1.05] tracking-[-0.02em] text-spruce sm:text-[2.6rem]">{title}</h1>
        {sub && <p className="mt-1.5 max-w-2xl text-[15px] text-spruce/70 sm:text-base">{sub}</p>}
      </div>
      {action}
    </div>
  );
}

/** True after the first paint: lets rings and bars animate from empty. */
export function useMounted() {
  const [m, setM] = useState(false);
  useEffect(() => { const r = requestAnimationFrame(() => setM(true)); return () => cancelAnimationFrame(r); }, []);
  return m;
}

const reducedMotion = () => typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

/** Number that counts up to its value (eased, ~0.9 s). Instant with reduced motion. */
export function useCountUp(value: number, ms = 900) {
  const [shown, setShown] = useState(() => (reducedMotion() ? value : 0));
  const from = useRef(shown);
  useEffect(() => {
    if (reducedMotion()) { setShown(value); return; }
    const start = performance.now(), a = from.current;
    let raf = 0;
    const step = (t: number) => {
      const p = Math.min(1, (t - start) / ms), e = 1 - Math.pow(1 - p, 3);
      const v = a + (value - a) * e;
      from.current = v; setShown(v);
      if (p < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [value, ms]);
  return shown;
}

/** Calorie ring: consumed / target. Fills from empty on mount. */
export function Ring({ value, target, size = 168, stroke = 14, color = "#a6dc8c", children }: { value: number; target: number; size?: number; stroke?: number; color?: string; children?: React.ReactNode }) {
  const mounted = useMounted();
  const r = (size - stroke) / 2, c = 2 * Math.PI * r;
  const pct = target > 0 ? Math.min(value / target, 1) : 0;
  const over = target > 0 && value > target * 1.05;
  return (
    <div className="relative grid shrink-0 place-items-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90" aria-hidden>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="currentColor" strokeOpacity=".12" strokeWidth={stroke} />
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={over ? "#e9a23b" : color} strokeWidth={stroke} strokeLinecap="round"
          strokeDasharray={c} strokeDashoffset={mounted ? c * (1 - pct) : c} className="transition-[stroke-dashoffset] duration-[1100ms] ease-[cubic-bezier(.2,.8,.2,1)] motion-reduce:transition-none" />
      </svg>
      <div className="absolute inset-0 grid place-items-center text-center">{children}</div>
    </div>
  );
}

/** Small macro ring with its %, label and grams (dark background by default). */
export function MiniRing({ label, value, target, color, dark = true }: { label: string; value: number; target: number; color: string; dark?: boolean }) {
  const pct = target > 0 ? Math.round((value / target) * 100) : 0;
  return (
    <div className="flex flex-col items-center gap-1.5 text-center" role="group" aria-label={`${label} : ${nf0.format(value)} sur ${nf0.format(target)} g`}>
      <Ring value={value} target={target} size={56} stroke={6} color={color}>
        <span className="text-[13px] font-bold tabular-nums">{pct}%</span>
      </Ring>
      <span className={`text-[13px] ${dark ? "text-[#c9e3b8]" : "text-spruce/65"}`}>{label}</span>
      <span className="text-sm font-bold tabular-nums">{nf0.format(value)}<span className={`font-medium ${dark ? "text-[#c9e3b8]" : "text-spruce/60"}`}> / {nf0.format(target)} g</span></span>
    </div>
  );
}

/** Loading placeholder with the shape of the content. */
export function Skeleton({ className = "" }: { className?: string }) {
  return <div className={`skeleton ${className}`} aria-hidden />;
}

export function MacroBar({ label, value, target, color, dark = false }: { label: string; value: number; target: number; color: string; dark?: boolean }) {
  const mounted = useMounted();
  const pct = target > 0 ? Math.min((value / target) * 100, 100) : 0;
  return (
    <div>
      <div className={`flex items-baseline justify-between text-sm ${dark ? "text-white/80" : "text-spruce/75"}`}>
        <span>{label}</span>
        <span className="tabular-nums"><b className={dark ? "text-white" : "text-spruce"}>{nf0.format(value)}</b> / {nf0.format(target)} g</span>
      </div>
      <div className={`mt-1.5 h-2 overflow-hidden rounded-full ${dark ? "bg-white/15" : "bg-spruce/[0.08]"}`} role="progressbar" aria-label={label} aria-valuenow={Math.round(value)} aria-valuemin={0} aria-valuemax={Math.round(target)}>
        <div className="h-full rounded-full transition-[width] duration-[900ms] ease-[cubic-bezier(.2,.8,.2,1)] motion-reduce:transition-none" style={{ width: `${mounted ? pct : 0}%`, background: color }} />
      </div>
    </div>
  );
}

export function Spinner({ label = "Chargement" }: { label?: string }) {
  return (
    <div className="grid place-items-center py-16" role="status">
      <span className="h-8 w-8 animate-spin rounded-full border-[3px] border-leaf/25 border-t-leaf motion-reduce:animate-none" aria-hidden />
      <span className="sr-only">{label}</span>
    </div>
  );
}

export function ErrorNote({ children }: { children: React.ReactNode }) {
  return <p role="alert" className="rounded-xl bg-[#fbeceb] px-4 py-3 text-sm text-[#8a2a20]">{children}</p>;
}

/**
 * Accessible sheet: bottom sheet on mobile, right panel on desktop.
 * Escape and the backdrop close it; focus moves inside and returns to the trigger.
 */
export function Sheet({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: React.ReactNode }) {
  const id = useId();
  const panel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const prev = document.activeElement as HTMLElement | null;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key === "Tab" && panel.current) {
        const f = panel.current.querySelectorAll<HTMLElement>("button,input,select,textarea,a[href],[tabindex]:not([tabindex='-1'])");
        if (!f.length) return;
        const first = f[0], last = f[f.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    };
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    requestAnimationFrame(() => (panel.current?.querySelector<HTMLElement>("[data-autofocus]") ?? panel.current?.querySelector<HTMLElement>("input,button"))?.focus());
    return () => { document.removeEventListener("keydown", onKey); document.body.style.overflow = ""; prev?.focus?.(); };
  }, [open, onClose]);
  if (!open) return null;
  return createPortal(
    <div className="fixed inset-0 z-50">
      <div className="sheet-fade absolute inset-0 bg-[#0b2419]/45 backdrop-blur-[2px]" onClick={onClose} aria-hidden />
      <div ref={panel} role="dialog" aria-modal="true" aria-labelledby={id}
        className="sheet-up absolute inset-x-0 bottom-0 flex max-h-[88svh] flex-col rounded-t-[28px] bg-paper shadow-2xl md:inset-y-0 md:left-auto md:right-0 md:max-h-none md:w-[440px] md:rounded-none md:rounded-l-[28px]">
        <div className="flex items-center justify-between gap-3 border-b border-spruce/10 px-5 pb-3 pt-4">
          <span aria-hidden className="absolute left-1/2 top-2 h-1 w-10 -translate-x-1/2 rounded-full bg-spruce/20 md:hidden" />
          <h2 id={id} className="font-display text-xl font-bold text-spruce">{title}</h2>
          <button type="button" onClick={onClose} aria-label="Fermer" className="grid h-11 w-11 place-items-center rounded-full text-spruce/70 hover:bg-spruce/5">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden><path d="M6 6l12 12M18 6 6 18" /></svg>
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-4">{children}</div>
      </div>
    </div>,
    document.body,
  );
}

export const Ico = ({ d, size = 20, className = "" }: { d: string; size?: number; className?: string }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden className={className}><path d={d} /></svg>
);

export const ICONS = {
  today: "M3 11 12 4l9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1v-9Z",
  journal: "M3 2v7c0 1.1.9 2 2 2h4a2 2 0 0 0 2-2V2M7 2v20M21 15V2a5 5 0 0 0-5 5v6c0 1.1.9 2 2 2h3Zm0 0v7",
  progress: "M4 20V10M10 20V4M16 20v-7M22 20H2",
  profile: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM4 21a8 8 0 0 1 16 0",
  plan: "M12 2 15 8.5 22 9.3 17 14 18.2 21 12 17.8 5.8 21 7 14 2 9.3 9 8.5 12 2Z",
  account: "M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1Z",
  pro: "M8 8a3 3 0 1 0 0-.01M2 20v-2a6 6 0 0 1 12 0v2M16 9a2.5 2.5 0 1 0 0-.01M14 15a5 5 0 0 1 8 4v1",
  planMeal: "M7 3v3M17 3v3M4 8h16M5 5h14a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1ZM8 12h3M8 16h6",
  copy: "M8 8h12v12H8zM4 16V4h12",
  print: "M6 9V3h12v6M6 18H4a1 1 0 0 1-1-1v-6a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v6a1 1 0 0 1-1 1h-2M7 14h10v7H7z",
  back: "M19 12H5M11 6l-6 6 6 6",
  note: "M4 4h16v12l-4 4H4zM16 16v4M8 9h8M8 13h5",
  form: "M5 3h14v18H5zM9 8h6M9 12h6M9 16h4",
  fridge: "M6 2h12a1 1 0 0 1 1 1v18a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V3a1 1 0 0 1 1-1ZM5 10h14M9 5v2M9 13v3",
  cart: "M3 4h2l2.4 11.2a2 2 0 0 0 2 1.6h7.7a2 2 0 0 0 2-1.5L21 8H6M10 21a1 1 0 1 0 0-.01M17 21a1 1 0 1 0 0-.01",
  logout: "M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9",
  plus: "M12 5v14M5 12h14",
  heart: "M12 20s-7.5-4.6-9.2-9.1C1.6 7.6 3.7 4.5 7 4.5c2 0 3.6 1.1 5 3 1.4-1.9 3-3 5-3 3.3 0 5.4 3.1 4.2 6.4C19.5 15.4 12 20 12 20Z",
  chevL: "m15 18-6-6 6-6",
  chevR: "m9 18 6-6-6-6",
  water: "M12 2.7 6.3 8.4a8 8 0 1 0 11.4 0L12 2.7Z",
  flame: "M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.4-.5-2-1-3-1.1-2.1-.2-4 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.2.4-2.3 1-3.3.4 1.4 1.4 2.8 2.5 2.8Z",
  scale: "M3 6h18M7 6l-4 8a4 4 0 0 0 8 0L7 6Zm10 0-4 8a4 4 0 0 0 8 0l-4-8ZM12 3v18M8 21h8",
  check: "m5 12 5 5L20 7",
  trash: "M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6",
  search: "M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14ZM20 20l-3.5-3.5",
  barcode: "M3 7V5a2 2 0 0 1 2-2h2M17 3h2a2 2 0 0 1 2 2v2M21 17v2a2 2 0 0 1-2 2h-2M7 21H5a2 2 0 0 1-2-2v-2M7 8v8M10 8v8M14 8v8M17 8v8",
  redo: "M3 12a9 9 0 1 0 3-6.7L3 8M3 3v5h5",
  down: "M12 5v14M19 12l-7 7-7-7",
  up: "M12 19V5M5 12l7-7 7 7",
  book: "M4 19.5V5a2 2 0 0 1 2-2h14v14H6.5A2.5 2.5 0 0 0 4 19.5ZM4 19.5A2.5 2.5 0 0 0 6.5 22H20v-5",
  shield: "M12 3 4 6v6c0 5 3.4 8.4 8 9 4.6-.6 8-4 8-9V6l-8-3Z",
  lock: "M6 11h12v10H6zM8 11V7a4 4 0 0 1 8 0v4",
  bell: "M6 16V11a6 6 0 1 1 12 0v5l2 2H4l2-2ZM10 21h4",
  download: "M12 3v12M7 10l5 5 5-5M4 21h16",
  mail: "M3 6h18v12H3zM3 7l9 6 9-6",
  phone: "M8 2h8a2 2 0 0 1 2 2v16a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2ZM11 18h2",
  bulb: "M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2V16h5v-.1c0-.8.4-1.5 1-2A6 6 0 0 0 12 3Z",
  user: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM4 21a8 8 0 0 1 16 0",
  activity: "M3 12h4l3-8 4 16 3-8h4",
  dumbbell: "M6 7v10M18 7v10M3 10v4M21 10v4M6 12h12",
  camera: "M3 8a2 2 0 0 1 2-2h2l2-2h6l2 2h2a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8ZM12 17a4 4 0 1 0 0-8 4 4 0 0 0 0 8Z",
  mic: "M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3ZM5 11a7 7 0 0 0 14 0M12 18v3M8 21h8",
  clock: "M12 7v5l3 2M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z",
  sparkle: "M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9L12 3ZM19 16l.8 2.2L22 19l-2.2.8L19 22l-.8-2.2L16 19l2.2-.8L19 16Z",
  swap: "M7 4 3 8l4 4M3 8h13a4 4 0 0 1 4 4M17 20l4-4-4-4M21 16H8a4 4 0 0 1-4-4",
  stop: "M7 7h10v10H7z",
};

/** A row of tabs wider than the phone: the one we are on is brought into view, sideways only, never moving the page. */
export function useActiveInView(at: string) {
  const row = useRef<HTMLElement>(null);
  useEffect(() => {
    const el = row.current, on = el?.querySelector<HTMLElement>("[aria-current=page]");
    if (el && on && (on.offsetLeft < el.scrollLeft || on.offsetLeft + on.offsetWidth > el.scrollLeft + el.clientWidth)) el.scrollLeft = on.offsetLeft - (el.clientWidth - on.offsetWidth) / 2;
  }, [at]);
  return row;
}
