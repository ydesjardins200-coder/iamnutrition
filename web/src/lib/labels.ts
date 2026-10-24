import type { Goal, TemplateGoal } from "./api";

export const GOAL_LABEL: Record<Goal, string> = { Lose: "Perte de poids", Maintain: "Maintien", Gain: "Prise de masse" };
export const ACTIVITY_LABEL = {
  Sedentary: "Sédentaire", LightlyActive: "Peu actif", Active: "Actif", VeryActive: "Très actif", ExtraActive: "Extrêmement actif",
} as const;

export const TEMPLATE_GOAL_LABEL: Record<TemplateGoal, string> = {
  WeightLoss: "Perte de poids", Muscle: "Musculation", Cardio: "Cardio", Maintain: "Maintien", Energy: "Énergisant",
};
export const TEMPLATE_GOALS: TemplateGoal[] = ["WeightLoss", "Muscle", "Cardio", "Maintain", "Energy"];
