import { expect, test } from "vitest";
import type { Dashboard, JournalDay, MealDay, WeekRecap } from "./api";
import { change, fingerprint, ideas, nextSession } from "./coachIdeas";

const d = { date: "2026-12-30", consumed: { kcal: 1500, proteinG: 75, carbG: 140, fatG: 42 },
  targets: { targetKcal: 2000, proteinRefG: 110, carbG: { mid: 200 }, fatG: { mid: 55 } } } as Dashboard;
function meal(id: number, kcal = 450, proteinG = 35, pending = false): MealDay {
  return { meal: "Dinner", entries: [{ food: { id }, quantity: 100, pending }],
    totals: { kcal, proteinG, carbG: 60, fatG: 13 } } as MealDay;
}
function day(...meals: MealDay[]) {
  return { date: "2026-12-29", meals } as JournalDay;
}
test("seulement les portions déjà notées et à l’intérieur du solde", () => {
  const history = [day(meal(1,501), meal(2,0), meal(3,450,35,true), meal(4,500))];
  expect(ideas(history,d,"Dinner").map(c => c.meal.entries[0].food.id)).toEqual([4]);
  expect(ideas(history,{ ...d, targets:null },"Dinner")).toEqual([]);
  expect(ideas(history,{ ...d, targets:{ ...d.targets!,lowKcalAlert:true } },"Dinner")).toEqual([]);
  expect(ideas(history,{ ...d, date:history[0].date },"Dinner")).toEqual([]);
});
test("trois choix distincts, même repas en premier puis proximité des macros", () => {
  const history = [day({ ...meal(1,500),meal:"Lunch" },meal(2,440,1),meal(3),meal(3),meal(4,400),meal(5,310))];
  expect(ideas(history,d,"Dinner").map(c=>c.meal.entries[0].food.id)).toEqual([3,4,5]);
  expect(ideas(history,d,"Lunch")[0].meal.meal).toBe("Lunch");
});
test("un changement de portion invalide l’aperçu, un changement d’ordre le conserve", () => {
  const a = meal(1);
  a.entries.push(...meal(2).entries);
  const key = fingerprint(a);
  a.entries.reverse();
  expect(fingerprint(a)).toBe(key);
  a.entries[0].quantity++;
  expect(fingerprint(a)).not.toBe(key);
});
test("pas de comparaison de semaines incomplètes ou superposées", () => {
  const now = { daysLogged:5,daysSelected:7,from:"2026-12-24",to:"2026-12-30" } as WeekRecap;
  const prev = { ...now,from:"2026-12-17",to:"2026-12-23",daysLogged:4 };
  expect(change(now,prev)).toContain("1 jour de plus");
  expect(change(now,now)).toBeNull();
  expect(change(now,{ ...prev,daysLogged:2 })).toBeNull();
  expect(change({ ...now,since:now.from },prev)).toBeNull();
});

test("séance suivante : jours de repos, dimanche et retour au même jour", () => {
  const days = [{dayIndex:0,items:[]},{dayIndex:1,items:["squat"]}];
  expect(nextSession(days,6)?.offset).toBe(2);
  expect(nextSession(days,1)?.offset).toBe(7);
  expect(nextSession([],2)).toBeNull();
});
