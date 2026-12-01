// Bilan de santé (yes/no) and Dom's legal notice.
import { json, request } from "./api";

export type HealthArea = "Exercise" | "Nutrition";
export interface HealthQuestion { code: string; area: HealthArea; text: string }
export interface HealthCheck {
  questions: HealthQuestion[]; answers: Record<string, boolean> | null; checkedAt: string | null;
  exerciseCaution: boolean; nutritionCaution: boolean; disclaimerAcceptedAt: string | null;
}

export const healthApi = {
  questions: () => request<HealthQuestion[]>("/health-check/questions"),
  get: () => request<HealthCheck>("/health-check"),
  save: (answers: Record<string, boolean>) => request<HealthCheck>("/health-check", { method: "PUT", body: json({ answers, consent: true }) }),
  withdraw: () => request<void>("/health-check", { method: "DELETE" }),
  acceptDisclaimer: () => request<{ disclaimerAcceptedAt: string }>("/account/disclaimer", { method: "POST" }),
};

export const AREA_LABEL: Record<HealthArea, string> = { Exercise: "Activité physique", Nutrition: "Alimentation" };
