# I AM NUTRITION: Logic extracted from Dom's Excel (PLAN_ALIMENTAIRE_VRAI.xlsm)

Source: PLAN_ALIMENTAIRE_VRAI.xlsm, 15 sheets, ~850 formulas, ~45 VBA macros. Analyzed 2026-10-21.

## TL;DR
- The business logic is small: Mifflin-St Jeor BMR × activity factor, plus exercise kcal (METs), macro ranges, water, and fibre. It all fits in one C# service (~150 lines).
- The real value is the **food list (1,107 foods, portion-based)** and the **meal plan structure** (7 days × 3 meals + snacks, with slots typed by food group).
- **The VBA holds no logic.** It only navigates between sheets and prints. Ignore it.
- Some things are broken or questionable in the Excel and need a decision from Dom (see the "Issues" section).

## 1. Inputs (sheet "Données initiales")
| Field | Cell | Notes |
|---|---|---|
| Age | C8 | years |
| Sex | C9 | "H" / "F" |
| Height (feet) | C11 | imperial |
| Height (inches) | C12 | |
| Weight (lb) | C14 | |
| Activity factor | C17 | **entered by hand** from the table below |

Activity factor table (source: Dwyer et al., Endotext 2015):
| Level | Men | Women | Description |
|---|---|---|---|
| Sedentary | 1.00 | 1.00 | normal daily life |
| Lightly active | 1.11 | 1.12 | 3–5 km of walking per day |
| Active | 1.25 | 1.27 | >5 km/day at ≥5 km/h + 60 min moderate activity |
| Very active | 1.48 | 1.45 | 10 km/day + 60 min vigorous activity |

## 2. Calculations

### Conversions
- `kg = lb × 0.45359237`
- `cm = feet × 30.48 + inches × 2.54`

### Exercise expenditure (sheet "Kcal exercice")
`kcal = MET × 0.0035 × kg × minutes × 5` (5 kcal per L of O2)

| Activity | MET |
|---|---|
| Walking 5 km/h | 4.5 |
| Moderate jogging | 7 |
| Running 10–12 km/h | 10.4 |
| Weight training | 3.5 |
| Stair simulator | 6 |
| Moderate cycling | 6.8 |
| Intense cycling | 8 |
| Step | 5.5 |
| Light elliptical | 3 |
| Medium elliptical | 5 |
| Vigorous elliptical | 8 |
| Circuit weight training | 8 |

`exerciseKcal = Σ` over all 12 activities (minutes per day).

### Total energy expenditure (sheet "Calcul Macro" O14/O15)
- Men: `TDEE = (10·kg + 6.25·cm − 5·age + 5) × factor + exerciseKcal`
- Women: `TDEE = (10·kg + 6.25·cm − 5·age − 161) × factor + exerciseKcal`

### Macros
- **Protein:** `g/day = kg × coefficient`, with coefficients 0.8 / 1.0 / 1.2 / 1.4 / 1.6 / 1.8 / 2.0 / 2.2 g/kg.
  - Dashboard range: **min 1.2 g/kg, max 1.8 g/kg**. Reference value = average (1.5 g/kg).
- **Fat:** 20% to 35% of TDEE, ÷ 9. Reference = midpoint.
- **Carbs:** 45% to 65% of TDEE, ÷ 4. Reference = midpoint.
- Note: protein is not subtracted from the calorie budget. The three ranges are independent.

### Water (sheet "Calcul Eau")
- `oz/day = 0.5 × weight_lb`
- `L/day = oz × 0.0295735`
- `cups (250 ml) = L × 1000 / 250`

### Fixed constants (dashboard)
- Fibre: men 38 g/day, women 25 g/day. The supplements sheet also has age bands: men 50+ = 30 g, women 50+ = 21 g, pregnant = 28 g, breastfeeding = 29 g.
- Sleep: 7 to 9 h.
- kcal per gram: protein 4, carbs 4, fat 9, alcohol 7.4 (the Excel's value; standard is 7).

### Food nutrition calculation (meal plan)
`nutrient = food.nutrientPerPortion × (quantityEntered / food.portion)`

Meal total, then day total, compared against the reference (Tot vs Ref/Rec columns).

## 3. Food list (sheet "Liste Macro")
1,107 foods, each with: name, unit (Gr / Ml / Un), reference portion, kcal, protein, carbs, fibre and fat per portion. This looks like it comes from Health Canada's *Nutrient Value of Some Common Foods* (Canadian Nutrient File). Source confirmed: Health Canada. Content validated by Dominic (bachelor's degree).

Three blocks, used as food groups in the meal plan:
| Block | Count | Content | Meal plan slot |
|---|---|---|---|
| A | 280 | Protein: meats, fish, mixed dishes, shakes | rows 1–2 of each meal + snack 1 |
| I | 587 | Carbs: grains, fruits, vegetables, drinks | rows 4–6 + snack 3 |
| Q | 240 | Fat/dairy: cheeses, nuts, oils, dressings | row 3 + snack 2 |

Exported to `aliments_dom.csv`, ready to seed a `foods` table with a `group` column.

Data quality: 4 duplicate names (Mélasse, Huile Tournesol, two milkshakes), 1 row with no unit, 52 rows whose kcal differs from 4/4/9 by more than 25%. The last group is mostly due to rounding and fibre, which is normal for small portions.

## 4. Meal plan structure
### "PLAN ALIMENTAIRE" (weekly)
- 7 days (Monday to Sunday). Each day has 3 meals (Déjeuner, Dîner, Souper).
- Each meal has 6 typed food rows (A, A, Q, I, I, I) plus 3 snack rows (A, Q, I).
- Each row holds a food, a quantity and a unit (unit filled in automatically).
- Per meal: protein, carbs, fat and kcal.
- Per day: totals compared to the references, plus a Notes field.
- A motivational quote per day (static text).

### "PLAN ALIMENTAIRE EQUIVALENCE" (1 day)
- A single day, 3 meals, with a fibre column added.
- Shows the target ranges next to the totals.

### Fixed reference tables (sheet "INDICE")
- Glycemic index: 22 "bad" carbs and 22 "good" carbs, each with a GI value.
- Household measures to ml/g (e.g. 1 cup = 250 ml = 156.25 g).
- Weights in ounces to grams.
- Protein substitutes per 100 g (24 foods, P/F/C).

## 5. Questionnaires
- **Eating habits** (QUESTIONNAIRE): 12 questions, open-ended. Covers meals per day, supplements, allergies, refused foods, cooking methods, liquids (10 types, in cups), hunger and thirst, quality, and main difficulty.
- **Review** (QUESTIONNAIRE 2): 8 questions for follow-up: % adherence, difficulties, solutions, changes, hunger, control, tools, best day.

## 6. Supplements (sheet "SUPPLÉMENT RECOMMANDÉ")
- Product list: protein supplement, GREENS, Electrolytes, Pre-workout, Creatine, Esto control, Probio 7, Cool down, Synermag. Each has a marketing description and a photo.
- Daily recommended intake table for 27 vitamins and minerals (vitamin A 800 µg … molybdenum 50 µg). These are **EU/French values** (e.g. vitamin D 5 µg, vitamin C 80 mg), not Health Canada values (vitamin D 15 µg, vitamin C 90/75 mg).

## 7. VBA
About 45 macros, all of them navigation (`Sheets("X").Select`) or printing (`PrintOut`). They were recorded in 2016, and several point to sheets that no longer exist ("FICHE CLIENT", "MESURE ANTHROPOMÉTIQUE", "PLAN ALIMENTAIRE 2", "NOTE"). **No business logic. Nothing to port.** In the app, the printing becomes a PDF export.

## 8. Issues: decisions for Dom
1. **Micronutrient columns are broken.** The hidden columns for magnesium, omega, fibre and iron in the weekly plan (AI:BA) always return 0. Their VLOOKUP asks for column 13 or 16 of an 8-column range and divides by the unit text, so IFERROR returns 0. **The detailed vitamins and minerals in the Pro version therefore don't exist in the Excel.** We need a source with micronutrients (the full Canadian Nutrient File has them).
2. **Activity factor mismatch.** The factors 1.0/1.11/1.25/1.48 are IOM "PA" coefficients, designed for the IOM EER equations, not for Mifflin. The standard Mifflin multipliers are 1.2/1.375/1.55/1.725. As is, a sedentary person gets TDEE = BMR, which is about 17% too low. On the other hand, exercise is added separately, which partly offsets this. **Ask Dom whether this is intentional.**
3. **Broken references (#REF!).** In EQUIVALENCE (AG3:AL3) and PLAN (AI15, AI31…), the "target %" blocks point to deleted cells.
4. **Protein reference ignores sex.** The reference is the same for men and women (F10/F13). Probably intentional.
5. **No weight-loss or weight-gain goal.** The TDEE is maintenance. There is no calorie deficit or surplus anywhere in the Excel. The PDF mockup mentions goals, so the rule needs to be defined with Dom (e.g. −15–20% or −500 kcal).
6. **Daily intake values are EU, not Canadian.** Replace them with Health Canada values by age and sex.
7. **Imperial units only.** The app should accept metric and imperial and store metric.

## 8b. Decisions (2026-10-21, Yan)
- Micronutrients: use the Canadian Nutrient File for the Pro version. ✅
- Recommended intakes: **keep Dom's values** as they are in the Excel. ✅
- Protein: 1.2–1.8 g/kg, same for men and women. ✅
- Parity tests: no real client profiles available. We generate test profiles and recalculate them in the Excel itself (LibreOffice headless) to get the expected values.
- Activity factor: **standard Mifflin multipliers 1.2 / 1.375 / 1.55 / 1.725** (Dominic, 2026-10-21). Parity tests force the Excel factors through `ActivityFactorOverride`.
- Deficit/surplus rule: Dominic is sending the exact calculation. 0% for now.
- **Bug found in the Excel:** the "Dépense totale" in the dashboard (U40/U56) and the plan's "Rec" column (AA16…) add the exercise calories a second time (O14/O15 already include them). The app counts exercise once.
- Data cleaned: "tr" (trace) → 0, "1,,2" → 1.2, 2 missing units fixed.

## 9. C# mapping (proposed)
```csharp
record Profile(int Age, Sex Sex, double WeightKg, double HeightCm, double ActivityFactor);
record ExerciseEntry(string ActivityCode, double Met, int MinutesPerDay);

static class NutritionEngine {
  double Bmr(Profile p) => 10*p.WeightKg + 6.25*p.HeightCm - 5*p.Age + (p.Sex==Sex.M ? 5 : -161);
  double ExerciseKcal(Profile p, IEnumerable<ExerciseEntry> ex) => ex.Sum(e => e.Met*0.0035*p.WeightKg*e.MinutesPerDay*5);
  double Tdee(Profile p, IEnumerable<ExerciseEntry> ex) => Bmr(p)*p.ActivityFactor + ExerciseKcal(p, ex);
  Range ProteinG(Profile p) => new(p.WeightKg*1.2, p.WeightKg*1.8);
  Range FatG(double tdee)  => new(tdee*0.20/9, tdee*0.35/9);
  Range CarbG(double tdee) => new(tdee*0.45/4, tdee*0.65/4);
  double WaterL(double weightLb) => weightLb*0.5*0.0295735;
  int FibreG(Profile p) => p.Sex==Sex.M ? (p.Age>=50?30:38) : (p.Age>=50?21:25);
}
```
Tables: `foods(id, name, group[A|I|Q], unit, portion, kcal, protein, carbs, fibre, fat, source)`, `meal_plans`, `meal_plan_days`, `meal_slots(day, meal, slot_type, food_id, qty)`, `questionnaire_responses`, `exercise_entries`.

**Parity test:** synthetic profiles (age, sex, height, weight, factor, exercise) injected into the Excel and recalculated with LibreOffice headless. The C# engine must match to the decimal.
