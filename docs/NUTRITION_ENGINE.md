# Nutrition engine: where it lives, how it is validated, how it may change

The calculation is Dominic's method. It was ported from his Excel workbook, and the port is checked against the
workbook itself. Nobody improves it by instinct, including assistants.

## Where it lives

| What | Where |
|---|---|
| The engine (targets, macros, water, fibre, plan scaling, swaps, micronutrients) | `api/src/IamNutrition.Core/Nutrition/` |
| Every adjustable value (activity factors, goal adjustment, macro ranges, alerts, minimum age) | `NutritionSettings.cs` in that folder, overridable by configuration |
| Backup copy for the browser, used when the API does not answer, and at build time for the examples of the public guides (`web/src/lib/guides/`) | `web/src/lib/engine.ts` |
| The method, sheet by sheet, with the open issues for Dominic | `docs/specs/excel-dom-logique.md` |
| The food list (1,107 foods, portion-based) | `api/src/IamNutrition.Api/Data/Seed/aliments_dom.csv`, loaded at start-up (a copy is in `docs/`) |

No other file computes a target. Pages and endpoints call the engine; they do not redo its arithmetic.

## How it is validated

- `api/tests/IamNutrition.Tests/ExcelParityTests.cs` replays cases recalculated by the real workbook
  (`Fixtures/excel-parity-cases.json`) and compares every output within 0.01.
- `web/src/lib/engine.test.ts` replays the same fixture against the browser copy.
- The fixture is produced by `tools/excel-parity/` from the workbook (LibreOffice headless). The workbook itself
  is never committed.
- `NutritionEngineTests.cs`, `NutritionPhase1Tests.cs` and `PlanTemplateEngineTests.cs` cover the parts the Excel
  does not have.

## How a rule may change

1. Dominic decides the rule, in writing, and Yan passes it on. An open question for Dominic is listed in
   `docs/BACKLOG.md`, section 3: until it is answered, the current behaviour stays.
2. The change goes in `Core/Nutrition/` and, in the same PR, in `web/src/lib/engine.ts`.
3. If the rule differs from the Excel, the parity fixture is regenerated or the case is marked as a deliberate
   difference, with Dominic's decision quoted in the test.
4. The PR gets a review from the other assistant before the merge.

## What is deliberately not calculated

- Under 18: no targets.
- Pregnant, breastfeeding, or a medical condition that affects eating: no targets; the member is sent to a
  dietitian or a physician. In Quebec, a nutritional treatment plan for a disease is an act reserved to
  dietitians-nutritionists.
- A "yes" in the health check never produces a plan adapted to the condition: it produces a caution and gentler
  suggestions. What it should change beyond that is an open question for Dominic (backlog B-14).
- A low target shows an alert (1,500 kcal for men, 1,200 for women by default) instead of being silently applied.
