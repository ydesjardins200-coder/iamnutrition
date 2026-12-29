import { conceptIndex, type Product } from "@/lib/supplements";

/**
 * The temporary illustration of a product, cut out of the studio sheet (3 by 3). Fills its parent, which must be positioned. Nothing when the
 * product has a real photo, or no illustration of its own: check hasConcept first. No label = decorative (the name is written beside it).
 */
export function ConceptImage({ p, label, className = "" }: { p: Product; label?: string; className?: string }) {
  const i = conceptIndex(p);
  if (i < 0) return null;
  return (
    <span {...(label ? { role: "img", "aria-label": label } : { "aria-hidden": true })} data-concept={p.id} className={`absolute inset-0 bg-no-repeat ${className}`}
      style={{ backgroundImage: "url('/boutique-concepts.webp')", backgroundSize: "300% 300%", backgroundPosition: `${(i % 3) * 50}% ${Math.floor(i / 3) * 50}%` }} />
  );
}
