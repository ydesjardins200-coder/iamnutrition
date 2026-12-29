/** Building blocks of the guides: plain server-rendered text and tables, nothing to load. */
export function Section({ id, title, children }: { id: string; title: string; children: React.ReactNode }) {
  return (
    <section aria-labelledby={id} className="flex flex-col gap-4">
      <h2 id={id} className="font-display text-[1.7rem] font-bold leading-tight sm:text-[2.1rem]">{title}</h2>
      {children}
    </section>
  );
}

export const P = ({ children }: { children: React.ReactNode }) => <p className="text-[1.05rem] leading-relaxed text-[#33503f]">{children}</p>;

/** The answer, first thing under the title. */
export const Answer = ({ children }: { children: React.ReactNode }) => (
  <div className="rounded-[26px] bg-sprout-2 p-6 sm:p-8">
    <h2 className="text-[0.78rem] font-bold uppercase tracking-[0.14em] text-leaf-dark">En bref</h2>
    <div className="mt-3 flex flex-col gap-3 text-[1.1rem] leading-relaxed">{children}</div>
  </div>
);

export function Table({ caption, head, rows, note }: { caption: string; head: string[]; rows: { label: React.ReactNode; cells: string[] }[]; note?: React.ReactNode }) {
  return (
    <figure className="flex flex-col gap-3">
      <div className="overflow-hidden rounded-[22px] border border-line bg-surface">
        <table className="w-full border-collapse text-left text-[0.93rem] sm:text-base">
          <caption className="sr-only">{caption}</caption>
          <thead>
            <tr className="border-b border-line text-[0.82rem] text-[#44604f] sm:text-[0.9rem]">
              {head.map((h, i) => <th key={h} scope="col" className={`px-3 py-3 align-bottom font-semibold sm:px-5 ${i ? "text-right" : ""}`}>{h}</th>)}
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {rows.map((r, i) => (
              <tr key={i}>
                <th scope="row" className="px-3 py-3 font-semibold sm:px-5">{r.label}</th>
                {r.cells.map((c, j) => <td key={j} className="whitespace-nowrap px-3 py-3 text-right tabular-nums sm:px-5">{c}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {note && <figcaption className="text-[0.9rem] leading-relaxed text-[#44604f]">{note}</figcaption>}
    </figure>
  );
}

export const Steps = ({ items }: { items: { title: string; text: React.ReactNode }[] }) => (
  <ol className="flex flex-col gap-4">
    {items.map((s, i) => (
      <li key={s.title} className="flex gap-4">
        <span aria-hidden className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-spruce font-display text-base font-bold text-white">{i + 1}</span>
        <span className="pt-1 text-[1.05rem] leading-relaxed text-[#33503f]"><strong className="text-spruce">{s.title}</strong> {s.text}</span>
      </li>
    ))}
  </ol>
);

export const Out = ({ href, children }: { href: string; children: React.ReactNode }) => (
  <a href={href} target="_blank" rel="noopener" className="font-semibold text-leaf-dark underline underline-offset-4">{children}<span className="sr-only"> (nouvel onglet)</span></a>
);
