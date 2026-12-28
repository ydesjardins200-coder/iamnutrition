import type { ProductSheet } from "@/lib/server";

type Text = Pick<ProductSheet, "ingredients" | "directions" | "warnings" | "npn">;

/** The label's information, each part only when it is written. Line breaks typed in the admin are kept. */
export function SheetText({ s, className = "" }: { s: Text; className?: string }) {
  const parts = [
    { title: "Ingrédients", text: s.ingredients },
    { title: "Mode d'emploi", text: s.directions },
    { title: "Mises en garde", text: s.warnings },
  ].filter((x) => x.text);
  return (
    <div className={`divide-y divide-line ${className}`}>
      {parts.map((x) => (
        <section key={x.title} className="py-5 first:pt-0 last:pb-0">
          <h2 className="font-display text-lg font-bold">{x.title}</h2>
          <p className="mt-1.5 whitespace-pre-line break-words leading-relaxed text-spruce/80">{x.text}</p>
        </section>
      ))}
      {s.npn && <p className="py-5 text-sm text-spruce/70 first:pt-0 last:pb-0">Numéro de produit naturel (NPN) : <span className="tabular-nums">{s.npn}</span></p>}
    </div>
  );
}
