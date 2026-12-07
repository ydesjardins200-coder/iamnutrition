import Link from "next/link";

const DOCS = [
  { href: "/conditions", label: "Conditions d'utilisation" },
  { href: "/confidentialite", label: "Politique de confidentialité" },
  { href: "/avis-legal", label: "Avis légal" },
];

/** Frame of the legal pages, in the manner of the site: title, date, the text on a white card, the other documents beside it. */
export function LegalPage({ title, current, updated, children }: { title: string; current: string; updated?: string; children: React.ReactNode }) {
  return (
    <article className="mx-auto w-full max-w-[1240px] px-5 pb-16 pt-8 sm:px-8 lg:pb-20 lg:pt-14">
      <p className="fade-up text-[0.78rem] font-bold uppercase tracking-[0.14em] text-leaf-dark">Légal</p>
      <h1 className="mt-3 font-display text-[2.3rem] font-bold leading-[1.04] sm:text-[3.1rem]">
        <span className="block overflow-hidden pb-[0.1em]"><span className="line-up block">{title}</span></span>
      </h1>
      {updated && <p className="mt-3 text-[#44604f]">Dernière mise à jour : {updated}</p>}
      <div className="mt-8 grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_280px] lg:gap-8">
        <div className="slide-up rounded-[26px] border border-line bg-surface p-6 sm:p-10">
          <div className="prose-iam [&>:first-child]:mt-0">{children}</div>
        </div>
        <aside className="rounded-[26px] border border-line bg-surface p-5 lg:sticky lg:top-28">
          <h2 className="text-[0.8rem] font-bold uppercase tracking-[0.1em] text-[#44604f]">Documents</h2>
          <ul className="mt-2 flex flex-col">
            {DOCS.map((d) => (
              <li key={d.href}>
                <Link href={d.href} aria-current={d.href === current ? "page" : undefined}
                  className={`flex min-h-11 items-center rounded-xl px-3 text-[0.95rem] transition-colors ${d.href === current ? "bg-sprout-2 font-semibold text-spruce" : "text-spruce hover:bg-paper"}`}>
                  {d.label}
                </Link>
              </li>
            ))}
          </ul>
          <p className="mt-4 border-t border-line pt-4 text-[0.9rem] text-[#44604f]">
            Une question sur ces textes? <Link href="/contact" className="font-semibold text-leaf-dark underline underline-offset-4">Écris-nous</Link>.
          </p>
        </aside>
      </div>
    </article>
  );
}
