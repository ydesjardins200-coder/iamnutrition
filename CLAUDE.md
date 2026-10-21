# I AM NUTRITION: repo conventions

- Monorepo: `api/` (ASP.NET Core 8, Railway) and `web/` (Next.js, Netlify). See README.md.
- Nutrition business logic lives **only** in `api/src/IamNutrition.Core/Nutrition/`. It reproduces Dominic's Excel (docs/specs/excel-dom-logique.md). Any change must keep the parity tests (`api/tests/.../ExcelParityTests`) passing, unless Dominic changes a rule.
- `web/src/lib/engine.ts` is a backup mirror of the engine (used only when the API does not answer). Any rule change in Core must be mirrored there; `web/src/lib/engine.test.ts` replays the same Excel fixture.
- Adjustable values (activity factors, deficit/surplus, macro ranges) are in `NutritionSettings` (config), not hard-coded.
- Store metric units (kg, cm); convert only at display time.
- Health data (Quebec Law 25): no personal data in logs.
- Never commit Dominic's .xlsm/.xlsx file.
- UI and user-facing content in Quebec French.
