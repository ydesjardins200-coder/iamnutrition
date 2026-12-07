"use client";

import { AnimatePresence, motion, useInView } from "motion/react";
import Image from "next/image";
import Link from "next/link";
import { useRef } from "react";
import { formatMoney } from "@/lib/shop";
import { FALLBACK_JAR, type Product } from "@/lib/supplements";
import { nf0, useTween } from "../hero/shared";
import { useCart } from "../shop/CartProvider";
import { ArrowIcon, DrawnCheck, EASE, Heading, Rise, Tilt, useOnScreen, useSteps } from "./fx";

/**
 * "Trois volets. Un seul plan." Three cards, each with a small live scene of the app that plays in a loop
 * while it is on screen: a supper being logged, a session being ticked off, supplements going to the cart.
 * The cards lean toward the pointer; the two knots between them pulse (the three parts talk to each other).
 * All figures are examples and are marked as such.
 */
export function Pillars() {
  return (
    <section className="py-20 lg:pb-24 lg:pt-28" aria-labelledby="volets">
      <div className="mx-auto flex w-full max-w-[1240px] flex-col gap-12 px-5 sm:px-8">
        <Heading id="volets" kicker="Ce que tu obtiens" title="Trois volets. Un seul plan."
          lead="Ce que tu manges, ce que tu bouges et ce que tu prends en complément vivent dans la même journée." />
        <div className="relative grid gap-6 lg:grid-cols-3">
          <Card i={0} id="nutrition" kicker="Mange" title="Ton assiette, calculée pour toi"
            text="Calories, protéines, glucides, lipides, eau et fibres selon ton profil et ton objectif. Tu notes tes repas en quelques secondes."
            points={["Journal avec scan du code-barres", "Recettes qui entrent dans ton plan", "Plan de la semaine et épicerie (Premium)"]}
            link={{ href: "/fonctionnalites", label: "Voir la nutrition" }} Scene={MangeScene} />
          <Card i={1} id="exercice" kicker="Bouge" title="Ta séance, au même endroit"
            text="Des exercices expliqués, des programmes prêts à suivre et ta séance du jour. Pas le temps? Trente minutes de marche, ça compte."
            points={["Séances notées en un geste", "Programmes pour tous les niveaux", "Adapté à ton bilan de santé"]}
            link={{ href: "/inscription", label: "Essayer gratuitement" }} Scene={BougeScene} />
          <Card i={2} id="produits" kicker="Complète" title="Les suppléments qui ont du sens"
            text="Une sélection choisie par l'équipe, à commander sans quitter l'app. Ton professionnel peut aussi te recommander les siens."
            points={["Boutique intégrée", "Recommandations de ton pro, s'il y a lieu", "Vitamines et minéraux suivis (Premium)"]}
            link={{ href: "#supplements", label: "Voir les produits" }} Scene={CompleteScene} />
          <Knot className="left-1/3" />
          <Knot className="left-2/3" delay="1.2s" />
        </div>
      </div>
    </section>
  );
}

/** The knot between two cards: a small round badge whose ring keeps pulsing. */
function Knot({ className, delay = "0s" }: { className: string; delay?: string }) {
  return (
    <div aria-hidden className={`pointer-events-none absolute top-[148px] z-10 hidden -translate-x-1/2 -translate-y-1/2 lg:block ${className}`}>
      <span className="home-ping absolute inset-0 rounded-full bg-leaf/40" style={{ animationDelay: delay }} />
      <span className="relative grid h-9 w-9 place-items-center rounded-full border border-line bg-surface text-leaf-dark shadow-[0_8px_18px_-10px_rgba(18,55,42,.6)]">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M7 8h12M15 4l4 4-4 4M17 16H5M9 12l-4 4 4 4" /></svg>
      </span>
    </div>
  );
}

function Card({ i, id, kicker, title, text, points, link, Scene }: {
  i: number; id: string; kicker: string; title: string; text: string; points: string[];
  link: { href: string; label: string }; Scene: (p: { active: boolean; delay: number }) => React.ReactNode;
}) {
  const [stage, onScreen] = useOnScreen<HTMLDivElement>(0.5);
  const body = useRef<HTMLDivElement>(null);
  const seen = useInView(body, { once: true, amount: 0.5 });
  const linkCls = "group/link mt-auto inline-flex min-h-11 items-center gap-2 self-start pt-2 text-[0.95rem] font-semibold text-leaf-dark";
  const linkBody = <>{link.label}<span className="transition-transform duration-300 group-hover/link:translate-x-1.5"><ArrowIcon size={16} /></span></>;
  return (
    <Rise i={i} y={44} className="h-full">
      <Tilt className="h-full rounded-[26px]">
        <article id={id} className="flex h-full scroll-mt-28 flex-col rounded-[26px] border border-line bg-surface p-4 shadow-[0_24px_50px_-40px_rgba(18,55,42,.55)] transition-shadow duration-300 [transform-style:preserve-3d] hover:shadow-[0_34px_60px_-36px_rgba(18,55,42,.6)]">
          <div ref={stage} className="relative grid h-[264px] place-items-center overflow-hidden rounded-2xl bg-sprout-2 [transform:translateZ(26px)]">
            <span aria-hidden className="home-drift absolute -left-10 -top-12 h-44 w-44 rounded-full bg-sprout/80 blur-2xl" />
            <span aria-hidden className="home-drift absolute -bottom-14 -right-8 h-40 w-40 rounded-full bg-white/70 blur-2xl" style={{ animationDelay: "-6s" }} />
            <Scene active={onScreen} delay={i * 500} />
          </div>
          <div ref={body} className="flex flex-1 flex-col gap-2 px-3 pb-2 pt-5">
            <p className="text-[0.8rem] font-bold uppercase tracking-[0.12em] text-leaf-dark">{kicker}</p>
            <h3 className="font-display text-2xl font-bold leading-tight">{title}</h3>
            <p className="text-[0.97rem] leading-relaxed text-[#33503f]">{text}</p>
            <ul className="my-2 flex flex-col gap-2.5 text-[0.95rem]">
              {points.map((p, k) => (
                <li key={p} className="flex items-start gap-2.5">
                  <span className="mt-[3px] grid h-[18px] w-[18px] shrink-0 place-items-center rounded-full bg-sprout-2 text-leaf-dark"><DrawnCheck on={seen} size={12} stroke={3.4} delay={0.35 + k * 0.16} /></span>
                  {p}
                </li>
              ))}
            </ul>
            {link.href.startsWith("#")
              ? <a href={link.href} className={linkCls}>{linkBody}</a>
              : <Link href={link.href} className={linkCls}>{linkBody}</Link>}
          </div>
        </article>
      </Tilt>
    </Rise>
  );
}

const screen = "relative w-[min(272px,88%)] rounded-2xl bg-surface p-3.5 shadow-[0_18px_34px_-22px_rgba(18,55,42,.6)]";
const tag = "text-[0.72rem] font-semibold text-[#44604f]";

/* ---------- Mange: the supper is logged food by food, the bars fill, the protein target is reached ---------- */

const FOODS = [{ name: "Poulet grillé", qty: "120 g" }, { name: "Riz brun", qty: "1 tasse" }, { name: "Brocoli", qty: "1 tasse" }];
const DAY = [
  { kcal: 1290, p: 92, g: 122, l: 44 }, { kcal: 1488, p: 129, g: 122, l: 48 }, { kcal: 1706, p: 134, g: 168, l: 50 },
  { kcal: 1761, p: 138, g: 179, l: 51 }, { kcal: 1761, p: 138, g: 179, l: 51 },
];
const TARGET = { kcal: 1850, p: 132, g: 190, l: 62 };

function MangeScene({ active, delay }: { active: boolean; delay: number }) {
  const step = useSteps([1000, 1200, 1200, 1200, 2600], active, 4, delay);
  const d = DAY[step];
  const kcal = useTween(d.kcal, 600);
  return (
    <div className={screen} aria-hidden>
      <div className="flex items-baseline justify-between">
        <span className={tag}>Souper · exemple</span>
        <span className="font-display text-[1.05rem] font-bold tabular-nums">{nf0.format(kcal)} <span className="text-[0.72rem] font-semibold text-[#44604f]">/ {nf0.format(TARGET.kcal)} kcal</span></span>
      </div>
      <ul className="relative mt-2 flex h-[78px] flex-col gap-1">
        <AnimatePresence initial={false} mode="popLayout">
          {FOODS.slice(0, Math.min(step, 3)).map((f) => (
            <motion.li key={f.name} layout initial={{ opacity: 0, x: 26, scale: 0.94 }} animate={{ opacity: 1, x: 0, scale: 1 }} exit={{ opacity: 0, transition: { duration: 0.2 } }}
              transition={{ type: "spring", stiffness: 300, damping: 22 }} className="flex h-[23px] items-center justify-between rounded-lg bg-paper px-2.5 text-[0.78rem]">
              <span className="flex items-center gap-2"><span className="h-1.5 w-1.5 rounded-full bg-leaf" />{f.name}</span>
              <span className="font-semibold text-[#44604f]">{f.qty}</span>
            </motion.li>
          ))}
        </AnimatePresence>
        {step === 0 && <li className="grid h-full place-items-center rounded-lg border border-dashed border-[#c9d6c2] text-[0.78rem] text-[#44604f]">Ajoute ton souper…</li>}
      </ul>
      <div className="mt-2 flex flex-col gap-1.5">
        <Bar label="Protéines" v={d.p} max={TARGET.p} color="bg-spruce" />
        <Bar label="Glucides" v={d.g} max={TARGET.g} color="bg-leaf-dark" />
        <Bar label="Lipides" v={d.l} max={TARGET.l} color="bg-[#6da55f]" />
      </div>
      <AnimatePresence>
        {step === 4 && (
          <motion.div initial={{ opacity: 0, scale: 0.6, y: 10 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.9 }}
            transition={{ type: "spring", stiffness: 320, damping: 15 }}
            className="absolute -left-3 -top-4 flex items-center gap-1.5 rounded-full bg-spruce py-1.5 pl-1.5 pr-3 text-[0.74rem] font-semibold text-white shadow-[0_12px_22px_-10px_rgba(18,55,42,.8)]">
            <span className="relative grid h-5 w-5 place-items-center rounded-full bg-sprout text-spruce">
              <span className="home-burst absolute inset-0 rounded-full" />
              <DrawnCheck on size={12} stroke={3.6} delay={0.15} />
            </span>
            Cible de protéines atteinte
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function Bar({ label, v, max, color }: { label: string; v: number; max: number; color: string }) {
  const n = useTween(v, 600);
  return (
    <div>
      <div className="flex justify-between text-[0.74rem]"><span>{label}</span><span className="font-semibold tabular-nums">{nf0.format(n)} / {max} g</span></div>
      <div className="mt-0.5 h-[7px] overflow-hidden rounded-full bg-sprout-2">
        <motion.div className={`h-full rounded-full ${color}`} initial={false} animate={{ width: `${Math.min(100, (v / max) * 100)}%` }} transition={{ duration: 0.7, ease: EASE }} />
      </div>
    </div>
  );
}

/* ---------- Bouge: the three exercises are ticked one by one, the ring closes, the session is done ---------- */

const MOVES = [{ name: "Squat", sets: "3 × 12" }, { name: "Fente", sets: "3 × 10" }, { name: "Planche", sets: "3 × 30 s" }];

function BougeScene({ active, delay }: { active: boolean; delay: number }) {
  const step = useSteps([900, 1050, 1050, 1050, 2600], active, 4, delay);
  const done = Math.min(step, 3);
  const R = 15;
  const C = 2 * Math.PI * R;
  return (
    <div className={`${screen} overflow-hidden`} aria-hidden>
      <div className="flex items-center justify-between">
        <div>
          <span className={tag}>Séance du jour · exemple</span>
          <p className="font-display text-[1.05rem] font-bold leading-tight">Bas du corps <span className="text-[0.78rem] font-semibold text-[#44604f]">· 35 min</span></p>
        </div>
        <span className="relative grid h-10 w-10 place-items-center">
          <svg width="40" height="40" viewBox="0 0 40 40" className="-rotate-90">
            <circle cx="20" cy="20" r={R} fill="none" stroke="var(--sprout-2)" strokeWidth="5" />
            <motion.circle cx="20" cy="20" r={R} fill="none" stroke="var(--leaf-dark)" strokeWidth="5" strokeLinecap="round" strokeDasharray={C}
              initial={false} animate={{ strokeDashoffset: C * (1 - done / 3) }} transition={{ duration: 0.7, ease: EASE }} />
          </svg>
          <span className="absolute text-[0.68rem] font-bold tabular-nums">{done}/3</span>
        </span>
      </div>
      <ul className="mt-2.5 flex flex-col gap-1.5">
        {MOVES.map((m, i) => {
          const ok = done > i;
          return (
            <motion.li key={m.name} initial={false} animate={{ backgroundColor: ok ? "#eaf4e1" : "#f4f7f1", scale: done === i + 1 && step < 4 ? [1, 1.04, 1] : 1 }} transition={{ duration: 0.45 }}
              className="flex items-center gap-2.5 rounded-[10px] px-2.5 py-[7px] text-[0.8rem]">
              <motion.span initial={false} animate={{ backgroundColor: ok ? "#2f7232" : "#ffffff", borderColor: ok ? "#2f7232" : "#c9d6c2" }} transition={{ duration: 0.3 }}
                className="grid h-[18px] w-[18px] shrink-0 place-items-center rounded-full border-[1.5px] text-white"><DrawnCheck on={ok} size={11} stroke={3.6} /></motion.span>
              <span className={ok ? "text-[#44604f]" : ""}>{m.name}</span>
              <span className="ml-auto font-semibold">{m.sets}</span>
            </motion.li>
          );
        })}
      </ul>
      <AnimatePresence>
        {step === 4 && (
          <motion.div initial={{ y: "100%" }} animate={{ y: 0 }} exit={{ y: "100%" }} transition={{ type: "spring", stiffness: 260, damping: 24 }}
            className="absolute inset-x-0 bottom-0 flex items-center gap-3 rounded-b-2xl bg-spruce px-3.5 py-3 text-white">
            <motion.span initial={{ scale: 0, rotate: -40 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: "spring", stiffness: 300, damping: 12, delay: 0.2 }}
              className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-sprout text-spruce">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0ZM17 6h3v2a3 3 0 0 1-3 3M7 6H4v2a3 3 0 0 0 3 3" /></svg>
            </motion.span>
            <span className="leading-tight">
              <span className="block text-[0.86rem] font-bold">Séance terminée. Bravo!</span>
              <span className="block text-[0.74rem] text-sprout">35 min ajoutées à ta journée</span>
            </span>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

/* ---------- Complète: two products of the shop slide in, go to the cart, the cart counts them ---------- */

const MOMENT: Record<string, string> = { proteine: "Après la séance", greens: "Au déjeuner" };

function CompleteScene({ active, delay }: { active: boolean; delay: number }) {
  const step = useSteps([900, 1100, 1100, 1500, 2000], active, 4, delay);
  const { catalog } = useCart();
  // The two products shown are real ones from the shop (Admin › Boutique), with their price when it is set.
  const picks = ["proteine", "greens"].map((id) => catalog.products.find((p) => p.id === id)).filter((p): p is Product => !!p);
  const shown = (picks.length === 2 ? picks : catalog.products.slice(0, 2));
  const added = step >= 3;
  return (
    <div className={screen} aria-hidden>
      <div className="flex items-center justify-between">
        <span className={tag}>Dans ta journée · exemple</span>
        <span className="relative grid h-8 w-8 place-items-center rounded-full border border-line text-spruce">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M5 7h14l-1.2 11.2a2 2 0 0 1-2 1.8H8.2a2 2 0 0 1-2-1.8Z" /><path d="M9 10V6a3 3 0 0 1 6 0v4" /></svg>
          <AnimatePresence>
            {added && (
              <motion.span key="n" initial={{ scale: 0 }} animate={{ scale: [0, 1.5, 1] }} exit={{ scale: 0 }} transition={{ duration: 0.45, delay: 0.25 }}
                className="absolute -right-1.5 -top-1.5 grid h-[18px] min-w-[18px] place-items-center rounded-full bg-citrus text-[0.66rem] font-bold text-spruce">{shown.length}</motion.span>
            )}
          </AnimatePresence>
        </span>
      </div>
      <ul className="mt-2.5 flex h-[108px] flex-col gap-2">
        <AnimatePresence initial={false}>
          {shown.slice(0, Math.min(step, 2)).map((p) => (
            <motion.li key={p.id} initial={{ opacity: 0, x: 40, rotate: 3 }} animate={{ opacity: 1, x: 0, rotate: 0 }} exit={{ opacity: 0, transition: { duration: 0.2 } }}
              transition={{ type: "spring", stiffness: 240, damping: 20 }} className="flex h-[50px] items-center gap-3 rounded-xl bg-paper px-2.5">
              <span className="grid h-10 w-10 shrink-0 place-items-center overflow-hidden rounded-[10px] bg-sprout-2 text-spruce">
                {p.imageUrl
                  // eslint-disable-next-line @next/next/no-img-element
                  ? <img src={p.imageUrl} alt="" loading="lazy" className="h-9 w-auto object-contain" />
                  : p.id === "proteine"
                    ? <Image src={FALLBACK_JAR} alt="" sizes="40px" className="h-9 w-auto object-contain" />
                    : <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M10.5 20.5 3.5 13.5a5 5 0 0 1 7-7l7 7a5 5 0 0 1-7 7ZM7 10l7 7" /></svg>}
              </span>
              <span className="min-w-0 leading-tight">
                <span className="block truncate text-[0.84rem] font-semibold">{p.name}</span>
                <span className="block text-[0.72rem] text-[#44604f]">{MOMENT[p.id] ?? "Dans ta journée"}</span>
              </span>
              {p.priceCents != null && <span className="ml-auto text-[0.78rem] font-semibold tabular-nums">{formatMoney(p.priceCents)}</span>}
            </motion.li>
          ))}
        </AnimatePresence>
      </ul>
      <motion.div initial={false} animate={{ scale: step === 3 ? [1, 0.93, 1] : 1, backgroundColor: added ? "#12372a" : "#2f7232" }} transition={{ duration: 0.4 }}
        className="mt-2.5 flex h-9 items-center justify-center gap-2 rounded-full text-[0.8rem] font-semibold text-white">
        {added ? <><DrawnCheck on size={13} stroke={3.4} delay={0.1} />Ajouté au panier</> : "Ajouter au panier"}
      </motion.div>
    </div>
  );
}
