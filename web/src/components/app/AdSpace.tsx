"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { adsApi, type AdCard } from "@/lib/ads";
import { ICONS, Ico } from "./ui";

/**
 * One of the 2 ad spaces (Aujourd'hui, Journal): a native card marked "Conseil" (ours) or "Commandité" (an advertiser,
 * approved by the team). Counts one view when half visible, and the click; nothing about the member is sent.
 */
export function AdSpace({ slot, className = "" }: { slot: "Today" | "Journal"; className?: string }) {
  const [ad, setAd] = useState<AdCard | null>(null);
  const box = useRef<HTMLElement>(null);
  useEffect(() => { adsApi.get(slot).then(setAd).catch(() => {}); }, [slot]);
  useEffect(() => {
    const el = box.current;
    if (!ad || !el) return;
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { adsApi.view(ad.id).catch(() => {}); io.disconnect(); } }, { threshold: 0.5 });
    io.observe(el);
    return () => io.disconnect();
  }, [ad]);
  if (!ad) return null;
  const sponsored = ad.kind === "Sponsored";
  const external = /^https:\/\//.test(ad.url);
  const inner = (
    <>
      {ad.imageUrl
        // eslint-disable-next-line @next/next/no-img-element -- uploaded in the admin (/api/images)
        ? <img src={ad.imageUrl} alt="" className="h-16 w-16 shrink-0 rounded-2xl object-cover" />
        : <span className={`grid h-14 w-14 shrink-0 place-items-center rounded-2xl ${sponsored ? "bg-[#eef2ec] text-spruce/70" : "bg-[#d6ebc4] text-leaf-dark"}`}><Ico d={sponsored ? ICONS.sparkle : ICONS.bulb} size={24} /></span>}
      <span className="min-w-0 flex-1">
        <span className={`block text-[11px] font-bold uppercase tracking-[0.1em] ${sponsored ? "text-spruce/60" : "text-leaf-dark"}`}>{sponsored ? `Commandité · ${ad.advertiserName}` : "Conseil"}</span>
        <span className="block font-semibold leading-snug">{ad.title}</span>
        {ad.body && <span className="block text-[13px] text-spruce/65">{ad.body}</span>}
        <span className="mt-1 inline-flex items-center gap-1 text-[13px] font-bold text-leaf-dark">{ad.ctaLabel}<Ico d={ICONS.chevR} size={14} /></span>
      </span>
    </>
  );
  const cls = `app-rise app-press flex items-center gap-3 rounded-[22px] p-4 ${sponsored ? "bg-white ring-1 ring-spruce/[0.08]" : "bg-sprout-2"}`;
  const click = () => { adsApi.click(ad.id).catch(() => {}); };
  return (
    <aside ref={box} aria-label={sponsored ? "Commandité" : "Conseil"} className={className}>
      {external
        ? <a href={ad.url} target="_blank" rel="noopener noreferrer sponsored" onClick={click} className={cls}>{inner}</a>
        : <Link href={ad.url} onClick={click} className={cls}>{inner}</Link>}
    </aside>
  );
}
