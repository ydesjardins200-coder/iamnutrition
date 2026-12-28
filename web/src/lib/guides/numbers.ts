import type { ActivityLevel, Goal, Sex } from "../api";
import { SETTINGS, compute, feetInchesToCm, lbToKg } from "../engine";

/** The two people every guide uses as an example. */
export const EXAMPLES = {
  F: { sex: "F" as Sex, age: 35, lb: 150, ft: 5, inch: 5, who: "une femme de 35 ans, 5 pi 5 po, 150 lb" },
  M: { sex: "M" as Sex, age: 35, lb: 180, ft: 5, inch: 10, who: "un homme de 35 ans, 5 pi 10 po, 180 lb" },
};
type Person = { sex: Sex; age: number; lb: number; ft: number; inch: number };

const nf = new Intl.NumberFormat("fr-CA", { maximumFractionDigits: 0 });
/** An estimate reads as one: calories to the nearest ten. */
export const kcal10 = (n: number) => nf.format(Math.round(n / 10) * 10);
export const whole = (n: number) => nf.format(n);

export const targets = (p: Person, activityLevel: ActivityLevel = "LightlyActive", goal: Goal = "Maintain") =>
  compute({ sex: p.sex, age: p.age, weightKg: lbToKg(p.lb), heightCm: feetInchesToCm(p.ft, p.inch), activityLevel, goal });

export const LEVELS: { id: ActivityLevel; label: string; text: string }[] = [
  { id: "Sedentary", label: "Sédentaire", text: "la vie de tous les jours, surtout assis" },
  { id: "LightlyActive", label: "Peu actif", text: "3 à 5 km de marche par jour" },
  { id: "Active", label: "Actif", text: "plus de 5 km de marche par jour" },
  { id: "VeryActive", label: "Très actif", text: "environ 10 km de marche par jour" },
  { id: "ExtraActive", label: "Extrêmement actif", text: "un travail très physique" },
];

export const caloriesByLevel = () => LEVELS.map((l) => ({ ...l, F: targets(EXAMPLES.F, l.id).targetKcal, M: targets(EXAMPLES.M, l.id).targetKcal }));
export const caloriesByAge = () => [25, 35, 45, 55, 65].map((age) => ({ age, F: targets({ ...EXAMPLES.F, age }).targetKcal, M: targets({ ...EXAMPLES.M, age }).targetKcal }));

/** Health Canada, recommended dietary allowance (RDA) for adults 19 and over, in g per kg per day. */
export const RDA_PROTEIN_G_PER_KG = 0.8;
export const proteinByWeight = () => [110, 130, 150, 170, 190, 210, 230].map((lb) => {
  const t = targets({ ...EXAMPLES.F, lb });
  return { lb, kg: lbToKg(lb), rda: lbToKg(lb) * RDA_PROTEIN_G_PER_KG, min: t.proteinG.min, max: t.proteinG.max };
});

/** Protein in everyday foods. `food` is the exact name in our list (Canadian Nutrient File): numbers.test.ts checks each value. */
export const PROTEIN_FOODS: { label: string; portion: string; food: string; times?: number; g: number }[] = [
  { label: "Poitrine de poulet, sans la peau", portion: "75 g, cuite", food: "Poulet à griller, poitrine, viande, rôtie", g: 25 },
  { label: "Tofu ferme", portion: "150 g", food: "Tofu, régulier, ferme et extra ferme", g: 21 },
  { label: "Thon pâle en conserve, dans l'eau", portion: "75 g, égoutté", food: "Thon, chair pâle, en conserve dans l'eau, égoutté, salé", g: 19 },
  { label: "Saumon de l'Atlantique", portion: "75 g, cuit", food: "Saumon de l'Atlantique d'élevage, au four ou grillé", g: 17 },
  { label: "Yogourt grec nature, 0 %", portion: "175 ml (3/4 tasse)", food: "Yogourt grec, nature, 0%", g: 16 },
  { label: "Fromage cottage, 1 %", portion: "125 ml (1/2 tasse)", food: "Fromage cottage (1% M.G.)", g: 15 },
  { label: "Lentilles cuites", portion: "175 ml (3/4 tasse)", food: "Lentilles, bouillies, salées", g: 13 },
  { label: "Œufs cuits durs", portion: "2 œufs", food: "Oeuf cuit dur (à la coque)", times: 2, g: 12 },
  { label: "Cheddar", portion: "50 g", food: "Cheddar", g: 12 },
];

const FOUR: (Person & { label: string })[] = [
  { label: "Femme, 35 ans, 130 lb", sex: "F", age: 35, lb: 130, ft: 5, inch: 5 },
  { label: "Femme, 50 ans, 160 lb", sex: "F", age: 50, lb: 160, ft: 5, inch: 5 },
  { label: "Homme, 35 ans, 170 lb", sex: "M", age: 35, lb: 170, ft: 5, inch: 10 },
  { label: "Homme, 50 ans, 200 lb", sex: "M", age: 50, lb: 200, ft: 5, inch: 10 },
];
export const macrosForFour = () => FOUR.map((p) => ({ label: p.label, t: targets(p) }));

const pct = (n: number) => nf.format(Math.abs(n) * 100);
/** The method's own settings, as text ("1,2", "−15"), so that no page repeats a rule by hand. */
export const RULES = {
  proteinMin: SETTINGS.proteinMinGPerKg.toLocaleString("fr-CA"), proteinMax: SETTINGS.proteinMaxGPerKg.toLocaleString("fr-CA"),
  activityMin: SETTINGS.activityFactors.Sedentary.toLocaleString("fr-CA"), activityMax: SETTINGS.activityFactors.ExtraActive.toLocaleString("fr-CA"),
  carb: `${pct(SETTINGS.carbMinPct)} à ${pct(SETTINGS.carbMaxPct)} %`, fat: `${pct(SETTINGS.fatMinPct)} à ${pct(SETTINGS.fatMaxPct)} %`,
  lose: pct(SETTINGS.goalAdjustmentPct.Lose), loseMin: pct(SETTINGS.goalAdjustmentRange.Lose[1]), loseMax: pct(SETTINGS.goalAdjustmentRange.Lose[0]),
  gain: pct(SETTINGS.goalAdjustmentPct.Gain), gainMin: pct(SETTINGS.goalAdjustmentRange.Gain[0]), gainMax: pct(SETTINGS.goalAdjustmentRange.Gain[1]),
  lowF: whole(SETTINGS.lowKcalAlert.F), lowM: whole(SETTINGS.lowKcalAlert.M),
};
