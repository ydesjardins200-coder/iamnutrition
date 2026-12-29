"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Ico, nf0 } from "@/components/app/ui";
import { Welcome } from "@/components/app/Welcome";
import { useMe } from "@/components/MeProvider";
import { api, type WeekStory } from "@/lib/api";
import { fromISO } from "@/lib/day";
import { eggs, storyEnd, storyImage, weekRange } from "@/lib/storyImage";

const SLIDE_MS = 6000;

type Slide = { bg: string; ink: string; bar: string; body: React.ReactNode };

const daysLine = (n: number) => n >= 7 ? "Une semaine parfaite. Respect." : n >= 5 ? "Pas pire pantoute." : n >= 3 ? "Bon départ, on continue." : "Chaque repas noté compte.";
const weekday = (iso: string) => fromISO(iso).toLocaleDateString("fr-CA", { weekday: "long" });

function Big({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <p className={`font-display font-bold leading-[0.9] tracking-[-0.04em] ${className}`}>{children}</p>;
}
function Kicker({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <p className={`text-[13px] font-bold uppercase tracking-[0.14em] ${className}`}>{children}</p>;
}

function slides(s: WeekStory, share: React.ReactNode): Slide[] {
  const list: Slide[] = [{
    bg: "bg-[#2f7232]", ink: "text-white", bar: "bg-white",
    body: (
      <>
        <div aria-hidden className="absolute -right-24 top-28 h-72 w-72 rounded-full bg-[#5fbf63]" />
        <div aria-hidden className="absolute right-10 top-64 h-28 w-28 rounded-full bg-[#b6e59e]" />
        <div aria-hidden className="absolute -left-16 bottom-32 h-44 w-44 rounded-full border-[22px] border-[#f2b75a]" />
        <Kicker className="relative mt-8 text-[#d6ebc4]">{weekRange(s.from, s.to)}</Kicker>
        <Big className="relative mt-2 text-[4rem]">{s.firstName},<br />ta<br />semaine.</Big>
        <div className="relative mb-10 ml-auto mt-auto w-[62%]">
          <Big className="text-[5.5rem]">{s.daysLogged}/7</Big>
          <p className="mt-2 text-[1.2rem] font-semibold leading-snug">jours notés au journal.<br />{daysLine(s.daysLogged)}</p>
        </div>
      </>
    ),
  }, {
    bg: "bg-[#f2b75a]", ink: "text-[#2e1a03]", bar: "bg-[#2e1a03]",
    body: (
      <>
        <Kicker className="mt-10">Cette semaine, tu as mangé</Kicker>
        <Big className="mt-2 text-[5.6rem]">{nf0.format(s.proteinTotalG)} g</Big>
        <p className="mt-1 font-display text-[1.9rem] font-bold">de protéines.</p>
        <div aria-hidden className="mt-8 flex flex-wrap gap-2">
          {Array.from({ length: Math.min(eggs(s.proteinTotalG), 24) }, (_, i) => (
            <span key={i} className="story-pop block h-9 w-7 rounded-[50%_50%_46%_46%/60%_60%_40%_40%] bg-[#fff3dc]" style={{ animationDelay: `${i * 40}ms` }} />
          ))}
        </div>
        <p className="mt-4 text-[1.4rem] font-bold leading-snug">Autant que dans {nf0.format(eggs(s.proteinTotalG))} œufs.</p>
        {s.proteinRecordG !== null && s.proteinRecordDate && (
          <div className="mt-auto mb-8 flex items-center gap-4 rounded-[22px] bg-[#2e1a03] p-4 text-[#fff3dc]">
            <span className="font-display text-[2.1rem] font-bold text-[#f2b75a]">{nf0.format(s.proteinRecordG)} g</span>
            <span className="text-[15px] leading-snug">Ton meilleur jour :<br />{weekday(s.proteinRecordDate)}.</span>
          </div>
        )}
      </>
    ),
  }, {
    bg: "bg-[#eaf4e1]", ink: "text-[#12372a]", bar: "bg-[#12372a]",
    body: (
      <>
        <Kicker className="mt-10 text-[#2f7232]">Tes cibles</Kicker>
        <div className="mt-6 space-y-7">
          {s.daysProteinOk > 0 && <div><Big className="text-[5rem] text-[#2f7232]">{s.daysProteinOk}</Big><p className="mt-1 text-[1.2rem] font-semibold">jour{s.daysProteinOk > 1 ? "s" : ""} à ta cible de protéines</p></div>}
          {s.daysOnTarget > 0 && <div><Big className="text-[5rem] text-[#e9a23b]">{s.daysOnTarget}</Big><p className="mt-1 text-[1.2rem] font-semibold">jour{s.daysOnTarget > 1 ? "s" : ""} dans ta cible de calories</p></div>}
          <div><Big className="text-[5rem] text-[#7d5a86]">{s.mealsLogged}</Big><p className="mt-1 text-[1.2rem] font-semibold">repas notés</p></div>
        </div>
        {s.daysProteinOk === 0 && s.targetProteinG !== null && (
          <div className="mb-8 mt-auto rounded-[24px] bg-white p-5">
            <p className="text-[13px] font-bold uppercase tracking-[0.12em] text-[#2f7232]">Ton défi pour la semaine prochaine</p>
            <p className="mt-1 text-[1.15rem] font-semibold leading-snug">Atteins {nf0.format(s.targetProteinG)} g de protéines au moins 3 jours.</p>
          </div>
        )}
      </>
    ),
  }];
  if (s.topFood || s.fridgeUsed > 0) list.push({
    bg: "bg-[#12372a]", ink: "text-white", bar: "bg-white",
    body: (
      <>
        {s.topFood && (
          <>
            <Kicker className="mt-10 text-[#b6e59e]">Ton aliment de la semaine</Kicker>
            <Big className="mt-3 text-[3.4rem] leading-[0.95]">{s.topFood.name}</Big>
            <p className="mt-3 text-[1.2rem] text-[#c9e3b8]">{s.topFood.times} jour{s.topFood.times > 1 ? "s" : ""} sur 7. Un classique.</p>
          </>
        )}
        {s.fridgeUsed > 0 && (
          <div className="mt-auto mb-8 rounded-[24px] bg-white/[0.08] p-5">
            <Big className="text-[3rem] text-[#b6e59e]">{s.fridgeUsed}</Big>
            <p className="mt-1 text-[1.05rem]">aliment{s.fridgeUsed > 1 ? "s" : ""} de ton frigo utilisé{s.fridgeUsed > 1 ? "s" : ""}. Moins de gaspillage, plus d&apos;argent dans tes poches.</p>
          </div>
        )}
      </>
    ),
  });
  const habitsPct = s.habitsPossible > 0 ? Math.round((s.habitsDone / s.habitsPossible) * 100) : 0;
  list.push({
    bg: "bg-[#5e3f68]", ink: "text-white", bar: "bg-white",
    body: (
      <>
        <Kicker className="mt-10 text-[#e7cdef]">Ta semaine en bref</Kicker>
        <Big className="mt-2 text-[2.9rem] leading-[0.98]">{s.daysLogged >= 5 ? `Une semaine solide, ${s.firstName}.` : `On remet ça, ${s.firstName}.`}</Big>
        <div className="mt-6 grid grid-cols-2 gap-2.5">
          {s.topFood && (
            <div className="col-span-2 rounded-[22px] bg-[#f4e8f7] p-4 text-[#2d1a33]">
              <p className="text-[13px] font-bold text-[#6e4c79]">Aliment de la semaine</p>
              <p className="font-display text-[1.5rem] font-bold leading-tight">{s.topFood.name}</p>
            </div>
          )}
          <div className="rounded-[22px] bg-[#f2b75a] p-4 text-[#2e1a03]"><Big className="text-[2.6rem]">{s.streak}</Big><p className="mt-1 text-sm font-semibold">jour{s.streak > 1 ? "s" : ""} de suite</p></div>
          {habitsPct > 0
            ? <div className="rounded-[22px] bg-[#b6e59e] p-4 text-[#12372a]"><Big className="text-[2.6rem]">{habitsPct} %</Big><p className="mt-1 text-sm font-semibold">des habitudes cochées</p></div>
            : <div className="rounded-[22px] bg-[#b6e59e] p-4 text-[#12372a]"><Big className="text-[2.6rem]">{s.mealsLogged}</Big><p className="mt-1 text-sm font-semibold">repas notés</p></div>}
        </div>
        <div className="mt-auto mb-6">{share}</div>
      </>
    ),
  });
  return list;
}

/** "Ta semaine": the week as full-screen story slides (tap to move, hold to pause), with a shareable image at the end. */
export default function StoryPage() {
  const { me } = useMe();
  const router = useRouter();
  const [s, setS] = useState<WeekStory | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [i, setI] = useState(0);
  const [paused, setPaused] = useState(false);
  const [sharing, setSharing] = useState<string | null>(null);
  const end = useMemo(() => storyEnd(), []);

  useEffect(() => {
    if (!me.hasProfile) return;
    api.weekStory(end).then(setS).catch(() => setError("Impossible de charger ta semaine."));
  }, [me.hasProfile, end]);

  const close = useCallback(() => router.push("/app"), [router]);

  async function share() {
    if (!s) return;
    setSharing("Préparation de l'image…");
    try {
      const blob = await storyImage(s);
      const file = new File([blob], "ma-semaine-iam-nutrition.png", { type: "image/png" });
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], title: "Ma semaine I AM NUTRITION" });
        setSharing(null);
      } else {
        const a = document.createElement("a");
        a.href = URL.createObjectURL(blob); a.download = file.name; a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 5000);
        setSharing("Image téléchargée : publie-la en story.");
      }
    } catch (e) {
      setSharing(e instanceof DOMException && e.name === "AbortError" ? null : "Le partage n'a pas fonctionné.");
    }
  }

  const shareBlock = (
    <div className="flex flex-col gap-3">
      <button type="button" onClick={share} className="app-press relative z-20 inline-flex min-h-[54px] items-center justify-center gap-2 rounded-full bg-white text-[17px] font-extrabold text-[#5e3f68]">
        <Ico d="M12 15V3M7 8l5-5 5 5M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6" size={19} />Partager en story
      </button>
      {sharing && <p role="status" className="text-center text-sm text-[#e7cdef]">{sharing}</p>}
      <button type="button" onClick={() => setI(0)} className="app-press relative z-20 min-h-11 text-sm font-bold text-white/80">Revoir</button>
    </div>
  );
  const list = s && s.daysLogged > 0 ? slides(s, shareBlock) : null;
  const n = list?.length ?? 0;
  const go = useCallback((d: number) => setI((x) => Math.min(Math.max(x + d, 0), Math.max(n - 1, 0))), [n]);

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight") go(1); else if (e.key === "ArrowLeft") go(-1); else if (e.key === "Escape") close();
    };
    document.addEventListener("keydown", key);
    return () => document.removeEventListener("keydown", key);
  }, [go, close]);

  if (!me.hasProfile) return <Welcome />;

  const frame = (bg: string, ink: string, children: React.ReactNode) => (
    <div className="fixed inset-0 z-50 flex items-stretch justify-center bg-[#0b2118] sm:items-center sm:py-6">
      <div className={`relative flex h-full w-full max-w-[460px] flex-col overflow-hidden px-6 pb-[calc(16px+env(safe-area-inset-bottom))] pt-[calc(14px+env(safe-area-inset-top))] transition-colors duration-500 sm:h-[min(860px,100%)] sm:rounded-[36px] ${bg} ${ink}`}>
        <h1 className="sr-only">Ta semaine</h1>
        {children}
      </div>
    </div>
  );

  if (error) return frame("bg-spruce", "text-white", <><CloseBtn onClose={close} /><p className="m-auto text-center">{error}</p></>);
  if (!s || !list) {
    if (s && s.daysLogged === 0) return frame("bg-[#2f7232]", "text-white", (
      <>
        <CloseBtn onClose={close} />
        <div className="m-auto text-center">
          <Big className="text-[2.6rem]">Ta semaine commence ici.</Big>
          <p className="mt-3 text-[1.1rem] text-[#d6ebc4]">Note tes repas cette semaine : dimanche soir, ton résumé t&apos;attend.</p>
          <Link href="/app/journal?ajouter=1" className="app-press mt-8 inline-flex min-h-12 items-center rounded-full bg-white px-6 font-bold text-[#2f7232]">Ajouter un aliment</Link>
        </div>
      </>
    ));
    return frame("bg-[#2f7232]", "text-white", <div className="m-auto h-10 w-10 animate-spin rounded-full border-4 border-white/30 border-t-white" role="status" aria-label="Chargement" />);
  }

  const slide = list[i];
  const last = i === n - 1;
  return frame(slide.bg, slide.ink, (
    <>
      <div className="relative z-20 flex gap-1" aria-label={`Écran ${i + 1} sur ${n}`} role="progressbar" aria-valuemin={1} aria-valuemax={n} aria-valuenow={i + 1}>
        {list.map((x, k) => (
          <span key={k} className="h-1 flex-1 overflow-hidden rounded-full" style={{ backgroundColor: "color-mix(in srgb, currentColor 25%, transparent)" }}>
            {k < i && <span className={`block h-full w-full ${slide.bar}`} />}
            {k === i && (
              <span key={`${i}`} className={`story-bar block h-full ${slide.bar}`}
                style={{ animationDuration: `${SLIDE_MS}ms`, animationPlayState: paused || last ? "paused" : "running", width: last ? "100%" : undefined }}
                onAnimationEnd={() => go(1)} />
            )}
          </span>
        ))}
      </div>
      <div className="relative z-20 mt-3 flex items-center justify-between">
        <span className="font-display text-[15px] font-bold tracking-[0.04em]">I AM NUTRITION</span>
        <CloseBtn onClose={close} inline />
      </div>

      <div key={i} className="story-in relative flex flex-1 flex-col">{slide.body}</div>

      {/* Tap zones: left = back, right = next; holding pauses. */}
      <button type="button" aria-label="Écran précédent" onClick={() => go(-1)}
        onPointerDown={() => setPaused(true)} onPointerUp={() => setPaused(false)} onPointerLeave={() => setPaused(false)}
        className="absolute inset-y-0 left-0 z-10 w-1/3 cursor-w-resize" />
      {!last && (
        <button type="button" aria-label="Écran suivant" onClick={() => go(1)}
          onPointerDown={() => setPaused(true)} onPointerUp={() => setPaused(false)} onPointerLeave={() => setPaused(false)}
          className="absolute inset-y-0 right-0 z-10 w-2/3 cursor-e-resize" />
      )}
    </>
  ));
}

function CloseBtn({ onClose, inline = false }: { onClose: () => void; inline?: boolean }) {
  return (
    <button type="button" onClick={onClose} aria-label="Fermer"
      className={`app-press z-20 grid h-11 w-11 place-items-center rounded-full ${inline ? "relative -mr-2" : "absolute right-4 top-4"}`}>
      <Ico d="M6 6l12 12M18 6 6 18" size={22} />
    </button>
  );
}
