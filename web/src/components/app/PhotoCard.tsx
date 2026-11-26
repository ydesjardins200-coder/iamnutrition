import Link from "next/link";
import { ICONS, Ico } from "./ui";

/** Color of a card without photo, and of the band at the bottom of every card. */
export type Tone = "coral" | "plum" | "amber" | "leaf" | "teal" | "spruce";
const TONES: Record<Tone, { bg: string; band: string; glow: string }> = {
  coral: { bg: "from-[#f6c8b4] to-[#e98b6d]", band: "bg-[#c8664a]/85", glow: "bg-[#ffd9c9]" },
  plum: { bg: "from-[#cdb3d6] to-[#7d5a86]", band: "bg-[#4e3357]/85", glow: "bg-[#ead7f0]" },
  amber: { bg: "from-[#f8dca6] to-[#e9a23b]", band: "bg-[#b06f14]/85", glow: "bg-[#fff0cf]" },
  leaf: { bg: "from-[#c9e6b8] to-[#3e8e41]", band: "bg-[#245c27]/85", glow: "bg-[#e5f5da]" },
  teal: { bg: "from-[#bfe3d6] to-[#2e7d68]", band: "bg-[#1d5547]/85", glow: "bg-[#dcf3eb]" },
  spruce: { bg: "from-[#9fbfae] to-[#12372a]", band: "bg-[#12372a]/85", glow: "bg-[#cfe3d7]" },
};

/**
 * Big card with a cover photo (or a colored placeholder with the icon until the photo exists), tags on top
 * and a tinted band at the bottom with the title and a few facts. Used for plan templates and recipes.
 */
export function PhotoCard({ href, image, tone, icon, tags, title, badge, meta, compact = false, heading = "h2", eager = false }: {
  /** Without a link: a cover (e.g. at the top of a plan's page). */
  href?: string; image?: string | null; tone: Tone; icon: string; tags: string[]; title: string; badge?: string;
  meta: { icon: string; text: string }[]; compact?: boolean; heading?: "h1" | "h2";
  /** First card on screen (the page's largest image): load at once, high priority. */
  eager?: boolean;
}) {
  const t = TONES[tone];
  const H = heading;
  const cls = `group relative block overflow-hidden rounded-[28px] bg-gradient-to-br shadow-[0_24px_48px_-30px_rgba(18,55,42,.55)] ${t.bg} ${compact ? "aspect-[4/3]" : "aspect-[16/11] sm:aspect-[16/10]"}`;
  const body = (
    <>
      {image ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={image} alt="" loading={eager ? "eager" : "lazy"} fetchPriority={eager ? "high" : "auto"} className="absolute inset-0 h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]" />
      ) : (
        <span aria-hidden>
          <span className={`absolute -right-10 -top-10 h-48 w-48 rounded-full opacity-60 ${t.glow}`} />
          <span className="absolute right-6 top-12 text-white/35"><Ico d={icon} size={compact ? 84 : 120} /></span>
        </span>
      )}
      <div className="absolute inset-x-3 top-3 flex items-start justify-between gap-2">
        <div className="flex flex-wrap gap-1.5">
          {tags.map((x) => <span key={x} className="rounded-full bg-black/35 px-2.5 py-1 text-[12px] font-semibold text-white backdrop-blur-sm">{x}</span>)}
        </div>
        {href && <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-black/35 text-white backdrop-blur-sm"><Ico d={ICONS.chevR} size={17} /></span>}
      </div>
      <div className={`absolute inset-x-0 bottom-0 px-4 pb-3.5 pt-3 text-white backdrop-blur-[2px] ${t.band}`}>
        <div className="flex items-center gap-2">
          <H className={`min-w-0 truncate font-display font-bold leading-tight ${compact ? "text-[1.05rem]" : heading === "h1" ? "text-[1.7rem] sm:text-[2rem]" : "text-[1.35rem]"}`}>{title}</H>
          {badge && <span className="shrink-0 rounded-md bg-[#ffe24d] px-1.5 py-0.5 text-[11px] font-extrabold uppercase text-[#2a2200]">{badge}</span>}
        </div>
        <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-[13px] text-white/90">
          {meta.map((m) => <span key={m.text} className="inline-flex items-center gap-1.5"><Ico d={m.icon} size={15} />{m.text}</span>)}
        </div>
      </div>
    </>
  );
  return href ? <Link href={href} className={`app-press ${cls}`}>{body}</Link> : <div className={cls}>{body}</div>;
}
