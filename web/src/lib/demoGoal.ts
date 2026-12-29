import type { Goal } from "./api";

// Only the explicit demo choice is shared between public pages in the current tab.
// Never read or change the calculator draft here.
const key = "iam_demo_goal";
export function readDemoGoal(): Goal | null {
  try {
    const value = sessionStorage.getItem(key);
    if (value === "Lose" || value === "Maintain" || value === "Gain") return value;
  } catch { /* Storage is optional. */ }
  return null;
}

export function rememberDemoGoal(goal: Goal | null) {
  try {
    if (goal) sessionStorage.setItem(key, goal);
    else sessionStorage.removeItem(key);
  } catch { /* The local interaction still works. */ }
}
