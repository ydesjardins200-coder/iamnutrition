import { BrandMark } from "../BrandLogo";

/**
 * I AM NUTRITION branded phone (code-drawn, no image): spruce bezel, status bar,
 * app header with the logo, optional bottom navigation bar.
 * Base size 260 × 540; scale with CSS (zoom/transform) at the call site.
 */
export function BrandPhone({ children, title, subtitle, tab, className = "", dark = false }:
  { children: React.ReactNode; title?: string; subtitle?: string; tab?: TabId; className?: string; dark?: boolean }) {
  return (
    <div className={`relative w-[260px] shrink-0 rounded-[40px] bg-[linear-gradient(145deg,#1d4d3a,#0c271d)] p-[9px] shadow-[0_40px_80px_-30px_rgba(6,24,17,.75),inset_0_1px_0_rgba(255,255,255,.18)] ${className}`}>
      {/* Side buttons */}
      <span aria-hidden className="absolute -left-[3px] top-24 h-10 w-[3px] rounded-l bg-[#0c271d]" />
      <span aria-hidden className="absolute -right-[3px] top-32 h-16 w-[3px] rounded-r bg-[#0c271d]" />
      <div className={`phone-ui relative flex h-[522px] flex-col overflow-hidden rounded-[32px] text-[12px] leading-snug ${dark ? "bg-[#0b1f17] text-white" : "bg-[#f7faf5] text-spruce"}`}>
        <div className="flex items-center justify-between px-6 pb-1 pt-3 text-[10px] font-semibold">
          <span>9:41</span>
          <span aria-hidden className="h-[18px] w-20 rounded-full bg-[#0b1f17]" />
          <span className="flex items-center gap-1" aria-hidden>
            <svg width="14" height="9" viewBox="0 0 14 9" fill="currentColor"><rect x="0" y="6" width="2.5" height="3" rx=".6" /><rect x="3.8" y="4" width="2.5" height="5" rx=".6" /><rect x="7.6" y="2" width="2.5" height="7" rx=".6" /><rect x="11.4" y="0" width="2.5" height="9" rx=".6" /></svg>
            <span className="inline-block h-[9px] w-[18px] rounded-[3px] border border-current p-[1px]"><span className="block h-full w-full rounded-[1.5px] bg-current" /></span>
          </span>
        </div>
        {title && (
          <div className="flex items-center gap-2.5 px-4 pb-2 pt-2">
            <BrandMark size={26} />
            <div className="min-w-0">
              <div className="truncate font-display text-[15px] font-bold leading-tight">{title}</div>
              {subtitle && <div className={`text-[10px] ${dark ? "text-white/60" : "text-spruce/70"}`}>{subtitle}</div>}
            </div>
          </div>
        )}
        <div className="relative flex min-h-0 flex-1 flex-col gap-2 overflow-hidden px-4 pb-3">{children}</div>
        {tab && <TabBar active={tab} dark={dark} />}
      </div>
    </div>
  );
}

export type TabId = "today" | "plan" | "progress" | "profile";

const TABS: { id: TabId; label: string; d: string }[] = [
  { id: "today", label: "Aujourd'hui", d: "M4 11.5 12 5l8 6.5V20a1 1 0 0 1-1 1h-4v-6H9v6H5a1 1 0 0 1-1-1Z" },
  { id: "plan", label: "Plan", d: "M7 3v3M17 3v3M4 8h16M5 5h14a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1Z" },
  { id: "progress", label: "Progrès", d: "M4 19h16M7 16v-5M12 16V7M17 16v-8" },
  { id: "profile", label: "Profil", d: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM5 21a7 7 0 0 1 14 0" },
];

function TabBar({ active, dark }: { active: TabId; dark: boolean }) {
  return (
    <div className={`relative grid grid-cols-5 items-center border-t px-2 pb-3 pt-2 text-[9px] ${dark ? "border-white/10 bg-[#0b1f17]" : "border-spruce/10 bg-white"}`}>
      {TABS.slice(0, 2).map((t) => <Tab key={t.id} t={t} on={t.id === active} dark={dark} />)}
      <span className="mx-auto -mt-6 grid h-11 w-11 place-items-center rounded-full bg-leaf text-white shadow-[0_8px_16px_-6px_rgba(62,142,65,.8)]" aria-hidden>
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round"><path d="M12 5v14M5 12h14" /></svg>
      </span>
      {TABS.slice(2).map((t) => <Tab key={t.id} t={t} on={t.id === active} dark={dark} />)}
    </div>
  );
}

function Tab({ t, on, dark }: { t: (typeof TABS)[number]; on: boolean; dark: boolean }) {
  return (
    <span className={`flex flex-col items-center gap-0.5 ${on ? "font-semibold text-leaf-dark" : dark ? "text-white/70" : "text-spruce/70"}`}>
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={t.d} /></svg>
      {t.label}
    </span>
  );
}
