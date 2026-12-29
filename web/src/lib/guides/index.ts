/**
 * The guides: public pages that answer a question people type in a search engine, then lead to the calculator.
 * Every target shown comes from the engine (lib/engine.ts), computed when the site is built: nothing is typed by hand,
 * so a rule changed by Dominic changes these pages too. The texts are approved by Yan before they go online.
 */
export const GUIDES = [
  { slug: "calories-par-jour", title: "Combien de calories par jour?", short: "Calories par jour",
    description: "Des exemples de calories par jour pour une femme et un homme, selon l'activité et l'âge, et la façon de calculer ton propre chiffre.",
    lines: ["Combien de calories"], accent: "par jour?" },
  { slug: "proteines-par-jour", title: "Combien de protéines par jour?", short: "Protéines par jour",
    description: "Le tableau des protéines par jour selon ton poids, en livres et en kilos, et ce que ça donne dans une assiette avec des aliments d'ici.",
    lines: ["Combien de protéines"], accent: "par jour?" },
  { slug: "calculer-ses-macros", title: "Comment calculer ses macros?", short: "Calculer ses macros",
    description: "Protéines, glucides, lipides : ce que veulent dire les macros, comment on les calcule et des exemples pour quatre personnes.",
    lines: ["Comment calculer"], accent: "ses macros?" },
] as const;
export type Guide = (typeof GUIDES)[number];
export const guideBySlug = (slug: string) => GUIDES.find((g) => g.slug === slug);
