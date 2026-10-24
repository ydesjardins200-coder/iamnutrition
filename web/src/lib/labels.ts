import type { Goal } from "./api";

export const GOAL_LABEL: Record<Goal, string> = { Lose: "Perte de poids", Maintain: "Maintien", Gain: "Prise de masse" };
export const ACTIVITY_LABEL = {
  Sedentary: "Sédentaire", LightlyActive: "Peu actif", Active: "Actif", VeryActive: "Très actif", ExtraActive: "Extrêmement actif",
} as const;
