import { grams, kcal } from "./format";

type Day = {
  state: "loading" | "unavailable" | "todo" | "done" | "rest" | "free";
  remaining: number;
  started: boolean;
  guided: boolean;
  quiet: boolean;
  logged: boolean;
  kcal: number | null;
  protein: number | null;
};

export function dailyCoach(day: Day) {
  if (day.state === "loading") return null;
  if (day.state === "todo") {
    const n = day.remaining;
    return {
      title: day.started ? "Ta séance est en cours" : "Ta séance t'attend",
      detail: day.started ? `Il te reste ${n} exercice${n === 1 ? "" : "s"}.` : `${n} exercice${n === 1 ? "" : "s"} au programme aujourd’hui.`,
      label: day.started ? "Continuer ma séance" : "Voir ma séance",
      href: day.guided ? "/app/entrainement/seance" : "/app/entrainement",
    };
  }
  if (day.quiet) return null;
  if (!day.logged) return {
    title: "Ton premier repas", detail: "Note ce que tu as mangé pour suivre tes objectifs du jour.",
    label: "Voir mes repas", href: "#repas-du-jour",
  };
  if (day.kcal !== null && day.kcal > 0 && day.protein !== null && day.protein >= 20) return {
    title: "Pour le reste de ta journée",
    detail: `Selon ton journal, il te reste ${kcal(day.kcal)} et ${grams(day.protein)} de protéines pour atteindre tes cibles.`,
    label: "Voir mes repas", href: "#repas-du-jour",
  };
  if (day.state === "done" || day.state === "rest") return {
    title: day.state === "rest" ? "Journée de repos" : "Séance terminée",
    detail: "Retrouve tes activités et tes habitudes de la semaine.",
    label: "Voir mes progrès", href: "/app/progres",
  };
  return null;
}
