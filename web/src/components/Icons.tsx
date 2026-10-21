// Line icons, 24×24, stroke = currentColor.
const base = { width: 24, height: 24, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.7, strokeLinecap: "round" as const, strokeLinejoin: "round" as const, "aria-hidden": true };

export const IconScan = () => <svg {...base}><path d="M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3" /><path d="M8 9v6M11 9v6M14 9v6M17 9v6" /></svg>;
export const IconDatabase = () => <svg {...base}><ellipse cx="12" cy="6" rx="7" ry="2.5" /><path d="M5 6v6c0 1.4 3.1 2.5 7 2.5s7-1.1 7-2.5V6M5 12v6c0 1.4 3.1 2.5 7 2.5s7-1.1 7-2.5v-6" /></svg>;
export const IconRecipe = () => <svg {...base}><path d="M5 11h14a7 7 0 0 1-14 0Z" /><path d="M9 7c0-1.5 1-2 1-3M13 7c0-1.5 1-2 1-3" /></svg>;
export const IconDrop = () => <svg {...base}><path d="M12 3.5s6 6.4 6 10.5a6 6 0 0 1-12 0c0-4.1 6-10.5 6-10.5Z" /><path d="M9 14.5a3 3 0 0 0 3 3" /></svg>;
export const IconBell = () => <svg {...base}><path d="M6 10a6 6 0 1 1 12 0c0 4 1.5 5.5 2 6H4c.5-.5 2-2 2-6Z" /><path d="M10 19a2 2 0 0 0 4 0" /></svg>;
export const IconTarget = () => <svg {...base}><circle cx="12" cy="12" r="8" /><circle cx="12" cy="12" r="4" /><circle cx="12" cy="12" r="0.8" fill="currentColor" /></svg>;
export const IconOffline = () => <svg {...base}><path d="M4 9.5a12 12 0 0 1 16 0M7 13a7.5 7.5 0 0 1 10 0M10.2 16.4a3 3 0 0 1 3.6 0" /><path d="M3 3l18 18" /></svg>;
export const IconShield = () => <svg {...base}><path d="M12 3 5 6v5c0 4.6 3 8.4 7 10 4-1.6 7-5.4 7-10V6l-7-3Z" /><path d="m9 12 2 2 4-4" /></svg>;
export const IconRefresh = () => <svg {...base}><path d="M20 11a8 8 0 0 0-14.6-4.5L4 8M4 4v4h4M4 13a8 8 0 0 0 14.6 4.5L20 16M20 20v-4h-4" /></svg>;
export const IconCheck = ({ className = "" }: { className?: string }) => (
  <svg {...base} width={18} height={18} className={className}><path d="m5 12.5 4.5 4.5L19 7.5" strokeWidth={2.2} /></svg>
);
export const IconMaple = () => <svg {...base}><path d="M12 3l1.6 3.4 2.4-1-.6 4.1 3.1-1.9-.3 2.4 2.3.9-3.8 3.2.7 1.6-4.4-.7L12 21l-1-6-4.4.7.7-1.6-3.8-3.2 2.3-.9-.3-2.4 3.1 1.9L8 5.4l2.4 1L12 3Z" /></svg>;
export const IconClipboard = () => <svg {...base}><rect x="5" y="4.5" width="14" height="16" rx="2" /><path d="M9 4.5V3.5h6v1M9 11h6M9 15h4" /></svg>;
export const IconArrow = ({ className = "" }: { className?: string }) => <svg {...base} width={40} height={16} viewBox="0 0 40 16" className={className}><path d="M2 8h34M30 3l6 5-6 5" strokeDasharray="0" /></svg>;
