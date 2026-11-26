import type { WeekStory } from "./api";
import { addDays, fromISO, todayISO } from "./day";
import { SITE } from "./site";

const DISPLAY = '"Bricolage Grotesque Variable", "Hanken Grotesk Variable", sans-serif';
const SANS = '"Hanken Grotesk Variable", sans-serif';

/** "17 au 23 novembre" (or "28 novembre au 4 décembre"). */
export function weekRange(from: string, to: string) {
  const a = fromISO(from), b = fromISO(to);
  const day = (d: Date) => d.toLocaleDateString("fr-CA", { day: "numeric" });
  const month = (d: Date) => d.toLocaleDateString("fr-CA", { month: "long" });
  return a.getMonth() === b.getMonth() ? `${day(a)} au ${day(b)} ${month(b)}` : `${day(a)} ${month(a)} au ${day(b)} ${month(b)}`;
}

/** Sunday of the week to show: today if it is Sunday, else the last Sunday. */
export const storyEnd = (today = todayISO()) => addDays(today, -fromISO(today).getDay());

/** The story card shows from Sunday 5 p.m. to Tuesday. */
export const storyReady = (now = new Date()) => (now.getDay() === 0 && now.getHours() >= 17) || now.getDay() === 1 || now.getDay() === 2;

/** A large egg has about 6 g of protein. */
export const eggs = (proteinG: number) => Math.max(1, Math.round(proteinG / 6));

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number, fill: string) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fillStyle = fill;
  ctx.fill();
}

/** Shrinks the font until the text fits the width. */
function fit(ctx: CanvasRenderingContext2D, text: string, weight: number, size: number, family: string, maxW: number) {
  let s = size;
  do { ctx.font = `${weight} ${s}px ${family}`; s -= 4; } while (ctx.measureText(text).width > maxW && s > 24);
}

/**
 * The summary of the week as a 1080 × 1920 PNG (Instagram / Facebook story). Drawn on a canvas, so the image
 * never leaves the phone unless the member shares it.
 */
export async function storyImage(s: WeekStory): Promise<Blob> {
  await Promise.all([`800 120px ${DISPLAY}`, `700 40px ${SANS}`, `500 40px ${SANS}`].map((f) => document.fonts.load(f).catch(() => null)));
  const W = 1080, H = 1920, P = 90;
  const c = document.createElement("canvas");
  c.width = W; c.height = H;
  const ctx = c.getContext("2d")!;

  ctx.fillStyle = "#5e3f68"; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = "#7d5a86"; ctx.beginPath(); ctx.arc(W + 60, 260, 360, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#f2b75a"; ctx.beginPath(); ctx.arc(W - 120, 300, 95, 0, Math.PI * 2); ctx.fill();

  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = "#e7cdef"; ctx.font = `700 40px ${SANS}`;
  ctx.fillText(weekRange(s.from, s.to).toUpperCase(), P, 250);
  ctx.fillStyle = "#ffffff";
  fit(ctx, `${s.firstName},`, 800, 150, DISPLAY, W - 2 * P - 200);
  ctx.fillText(`${s.firstName},`, P, 420);
  ctx.font = `800 150px ${DISPLAY}`;
  ctx.fillText("ta semaine.", P, 570);

  // Tiles
  const tile = (x: number, y: number, w: number, h: number, bg: string, ink: string, big: string, small: string) => {
    roundRect(ctx, x, y, w, h, 56, bg);
    ctx.fillStyle = ink;
    fit(ctx, big, 800, 128, DISPLAY, w - 100);
    ctx.fillText(big, x + 50, y + 170);
    ctx.font = `600 40px ${SANS}`;
    ctx.fillText(small, x + 50, y + 240);
  };
  const half = (W - 2 * P - 30) / 2;
  let y = 690;
  if (s.topFood) {
    roundRect(ctx, P, y, W - 2 * P, 250, 56, "#f4e8f7");
    ctx.fillStyle = "#6e4c79"; ctx.font = `700 38px ${SANS}`; ctx.fillText("Mon aliment de la semaine", P + 50, y + 85);
    ctx.fillStyle = "#2d1a33"; fit(ctx, s.topFood.name, 800, 84, DISPLAY, W - 2 * P - 100); ctx.fillText(s.topFood.name, P + 50, y + 190);
    y += 280;
  }
  tile(P, y, half, 300, "#f2b75a", "#2e1a03", `${s.daysLogged}/7`, "jours notés");
  tile(P + half + 30, y, half, 300, "#b6e59e", "#12372a", `${Math.round(s.proteinTotalG)} g`, "de protéines");
  y += 330;
  tile(P, y, half, 300, "#ffffff", "#5e3f68", String(s.streak), s.streak > 1 ? "jours de suite" : "jour de suite");
  if (s.daysProteinOk > 0) tile(P + half + 30, y, half, 300, "rgba(255,255,255,0.12)", "#ffffff", String(s.daysProteinOk), s.daysProteinOk > 1 ? "jours à ma cible" : "jour à ma cible");
  else tile(P + half + 30, y, half, 300, "rgba(255,255,255,0.12)", "#ffffff", String(s.mealsLogged), "repas notés");

  ctx.fillStyle = "#ffffff"; ctx.font = `800 56px ${DISPLAY}`;
  ctx.fillText("I AM NUTRITION", P, H - 140);
  ctx.fillStyle = "#e7cdef"; ctx.font = `500 36px ${SANS}`;
  ctx.fillText(new URL(SITE.url).host, P, H - 85);

  return new Promise((ok, ko) => c.toBlob((b) => (b ? ok(b) : ko(new Error("Image impossible à créer."))), "image/png"));
}
