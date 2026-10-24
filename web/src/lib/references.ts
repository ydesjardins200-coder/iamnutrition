// Reference tables from Dominic's Excel (sheets "INDICE" and "SUPPLÉMENT RECOMMANDÉ").
// Values kept as in the Excel (decision 2026-10-21: keep Dom's values); only spelling was corrected.

/** Glycemic index (glucose = 100). The Excel calls them "mauvais" / "bons" glucides. */
export const GI_HIGH: [string, number][] = [
  ["Maltose", 110], ["Glucose", 100], ["Pomme de terre au four", 95], ["Pain très blanc", 95], ["Miel", 90],
  ["Purée de pomme de terre", 90], ["Carottes cuites", 90], ["Corn Flakes et maïs soufflé", 85], ["Sucre (saccharose), mélasse", 70],
  ["Riz blanc", 70], ["Céréales raffinées sucrées", 70], ["Barre chocolatée", 70], ["Pommes de terre bouillies", 70], ["Biscuits", 70],
  ["Maïs", 70], ["Sirop d'érable", 65], ["Pain brun bon marché", 65], ["Betterave", 65], ["Banane", 60], ["Fruits séchés", 60],
  ["Confiture", 55], ["Pâtes blanches", 55],
];
export const GI_LOW: [string, number][] = [
  ["Pain complet", 50], ["Riz complet", 50], ["Petits pois verts", 50], ["Céréales complètes sans sucre", 50], ["Flocons d'avoine", 50],
  ["Jus de fruits frais (sans sucre)", 40], ["Pain de seigle complet", 40], ["Pâtes complètes", 40], ["Haricots rouges", 40], ["Pois secs", 35],
  ["Pain intégral", 35], ["Produits laitiers", 35], ["Haricots secs", 30], ["Lentilles", 30], ["Pois chiches", 30], ["Pâtes intégrales", 30],
  ["Fruits frais", 30], ["Marmelade de fruits (sans sucre)", 25], ["Chocolat noir (70 % de cacao et plus)", 22], ["Fructose", 20], ["Soya", 15],
  ["Légumes verts, tomate, citron", 10],
];

/** Household measures: volume in ml and equivalent weight in g (Excel conversion). */
export const MEASURES: [string, number, number][] = [
  ["1 c. à thé", 5, 3.13], ["1 c. à soupe (3 c. à thé)", 15, 9.38], ["1/4 tasse", 50, 31.25], ["1/3 tasse", 75, 46.88],
  ["1/2 tasse", 125, 78.13], ["2/3 tasse", 150, 93.75], ["3/4 tasse", 175, 109.38], ["1 tasse", 250, 156.25],
  ["1 1/4 tasse", 300, 187.5], ["1 1/2 tasse", 375, 234.38], ["1 3/4 tasse", 425, 265.63], ["2 tasses", 500, 312.5],
];

/** Weights: ounces to grams (Excel conversion). */
export const OUNCES: [string, number][] = [
  ["0,5 once", 15], ["1 once", 30], ["2 onces (1/8 livre)", 60], ["3 onces", 100], ["4 onces (1/4 livre)", 120], ["5 onces", 150],
  ["6 onces (1/3 livre)", 178], ["7 onces", 200], ["8 onces (1/2 livre)", 225], ["10 onces", 296], ["12 onces (3/4 livre)", 355],
  ["14 onces", 415], ["16 onces (1 livre)", 454],
];

/** Protein substitutes per 100 g: protein, fat, carbs (g). null = not given in the Excel. */
export const SUBSTITUTES: [string, number, number | null, number | null][] = [
  ["Poitrine de poulet", 31, 5, null], ["Thon", 30, 0.5, null], ["Poitrine de dinde", 30, 3, null], ["Bacon", 30, 49, null],
  ["Fromage suisse", 29, 28, 4], ["Bœuf haché", 25, 18, null], ["Pepperoni", 22, 44, null], ["Saumon", 20, 6, null],
  ["Fromage mozzarella", 20, 22, 4], ["Bifteck de surlonge", 18, 20, null], ["Arachides", 18, 52, 25], ["Noix de soya", 17, 9, 10],
  ["Graines de sésame", 17, 49, 25], ["Amandes", 16, 52, 25], ["Salami", 15, 21, 4], ["Fromage cottage entier", 14, 2, 4],
  ["Côtelette de porc", 13, 19, null], ["Œuf entier", 12, 11, null], ["Blanc d'œuf", 10, null, null], ["Yogourt", 4, 1, 6],
  ["Gruau", 3, 0.2, 11], ["Lait entier", 3, 3, 5], ["Lait partiellement écrémé", 3, 0.2, 7], ["Riz brun", 2, 0.8, 23],
];

/** Energy per gram (Excel). Note: the usual value for alcohol is 7 kcal/g. */
export const KCAL_PER_GRAM: [string, number][] = [["Protéine", 4], ["Lipide", 9], ["Glucide", 4], ["Alcool", 7.4]];

/** Daily recommended intakes as in the Excel (EU reference values, not Health Canada's). */
export const DAILY_INTAKES: [string, string][] = [
  ["Vitamine A (rétinol)", "800 µg"], ["Vitamine B1 (thiamine)", "1,1 mg"], ["Vitamine B2 (riboflavine)", "1,4 mg"], ["Vitamine B3 (niacine)", "16 mg"],
  ["Vitamine B5 (acide pantothénique)", "6 mg"], ["Vitamine B6 (pyridoxine)", "1,4 mg"], ["Vitamine B8 (biotine)", "50 µg"], ["Vitamine B9 (acide folique)", "200 µg"],
  ["Vitamine B12 (cobalamine)", "2,5 µg"], ["Vitamine C (acide ascorbique)", "80 mg"], ["Vitamine D (cholécalciférol)", "5 µg"], ["Vitamine E (tocophérol)", "12 mg"],
  ["Vitamine K", "75 µg"], ["Calcium", "800 mg"], ["Fer", "14 mg"], ["Iode", "150 µg"], ["Magnésium", "375 mg"], ["Phosphore", "700 mg"],
  ["Sélénium", "55 µg"], ["Zinc", "10 mg"], ["Potassium", "2 000 mg"], ["Chlorure", "800 mg"], ["Cuivre", "1 mg"], ["Manganèse", "2 mg"],
  ["Fluorure", "3,5 mg"], ["Chrome", "40 µg"], ["Molybdène", "50 µg"],
];
export const FIBRE_INTAKES: [string, string][] = [
  ["Hommes de 19 à 50 ans", "38 g"], ["Femmes de 19 à 50 ans", "25 g"], ["Hommes de 50 ans et plus", "30 g"],
  ["Femmes de 50 ans et plus", "21 g"], ["Femmes enceintes", "28 g"], ["Femmes qui allaitent", "29 g"],
];
