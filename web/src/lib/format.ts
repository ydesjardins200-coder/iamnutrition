import type { FoodUnit, Plan } from "./api";

const nf0 = new Intl.NumberFormat("fr-CA", { maximumFractionDigits: 0 });
const nf1 = new Intl.NumberFormat("fr-CA", { maximumFractionDigits: 1 });

export const kcal = (n: number) => `${nf0.format(n)} kcal`;
export const grams = (n: number) => `${nf0.format(n)} g`;
export const liters = (n: number) => `${nf1.format(n)} L`;
export const num1 = (n: number) => nf1.format(n);
export const factor = (n: number) => new Intl.NumberFormat("fr-CA", { maximumFractionDigits: 3 }).format(n);

export const unitLabel: Record<FoodUnit, string> = { Gram: "g", Milliliter: "ml", Unit: "unité(s)" };
/** Unit shown next to a quantity: a recipe counts in portions. */
/** Glycemic index bands: low ≤ 55, medium 56–69, high ≥ 70. */
export const giBand = (ig: number) => (ig <= 55 ? "bas" : ig < 70 ? "moyen" : "élevé");

export const unitOf = (f: { unit: FoodUnit; recipe?: boolean }) => (f.recipe ? "portion(s)" : unitLabel[f.unit]);

export const LB_PER_KG = 1 / 0.45359237;
export const kgToLb = (kg: number) => kg * LB_PER_KG;
export const lbToKg = (lb: number) => lb / LB_PER_KG;
export const cmToFeetInches = (cm: number) => {
  const totalIn = cm / 2.54;
  const feet = Math.floor(totalIn / 12);
  return { feet, inches: Math.round((totalIn - feet * 12) * 10) / 10 };
};
export const feetInchesToCm = (feet: number, inches: number) => feet * 30.48 + inches * 2.54;

/** months and cents: the same prices as numbers, for the payment page (Stripe stays the authority on what is charged). */
export const PLANS: { id: Plan; label: string; price: string; perMonth: string; badge?: string; months: number; cents: number }[] = [
  { id: "monthly", label: "1 mois", price: "9,99 $", perMonth: "9,99 $/mois", months: 1, cents: 999 },
  { id: "six_months", label: "6 mois", price: "49,99 $", perMonth: "8,33 $/mois", months: 6, cents: 4999 },
  { id: "yearly", label: "12 mois", price: "79,99 $", perMonth: "6,67 $/mois", badge: "Meilleur choix", months: 12, cents: 7999 },
];
