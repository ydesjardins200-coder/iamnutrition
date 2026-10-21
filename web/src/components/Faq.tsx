import { FAQ } from "@/lib/content";

export function Faq({ items = FAQ, dark = false }: { items?: { q: string; a: string }[]; dark?: boolean }) {
  if (dark) {
    return (
      <div className="divide-y divide-white/10">
        {items.map((f) => (
          <details key={f.q} className="group py-3">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-[0.95rem] font-medium">
              {f.q}
              <span className="text-lg leading-none transition-transform group-open:rotate-45" aria-hidden>+</span>
            </summary>
            <p className="mt-2 text-sm text-sprout/80">{f.a}</p>
          </details>
        ))}
      </div>
    );
  }
  return (
    <div className="divide-y divide-line border-y border-line">
      {items.map((f) => (
        <details key={f.q} className="group py-5">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-6 font-display text-lg font-semibold">
            {f.q}
            <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full border border-line transition-transform group-open:rotate-45" aria-hidden>
              <svg width="12" height="12" viewBox="0 0 12 12"><path d="M6 1v10M1 6h10" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /></svg>
            </span>
          </summary>
          <p className="mt-3 max-w-[68ch] text-muted">{f.a}</p>
        </details>
      ))}
    </div>
  );
}
