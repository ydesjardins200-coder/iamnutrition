import type { Food, GroceryGroup } from "./api";
import { unitOf } from "./format";

const aisles: [string, RegExp][] = [
  ["Fruits et légumes", /^(pommes? de terre|patate|pomme|banane|orange|poire|peche|fruit|raisin|fraise|bleuet|framboise|mure|melon|ananas|kiwi|mangue|avocat|citron|lime|brocoli|chou|concombre|poivron|tomate|laitue|asperge|carotte|courge|courgette|champignon|epinard|oignon|ail|celeri|legume|aubergine|radis|salade|roquette|kale|betterave|haricot vert)/],
  ["Viandes et poissons", /^(poulet|poitrine de poulet|boeuf|bœuf|veau|porc|dinde|agneau|jambon|bacon|viande|saumon|thon|morue|truite|tilapia|aiglefin|poisson|crevette|petoncle|sardine|filet de)/],
  ["Produits laitiers et œufs", /^(lait\b|yogourt|yaourt|fromage|skyr|kefir|cottage|mozzarella|cheddar|feta|parmesan|oeuf|œuf|blanc d|beurre$)/],
  ["Boulangerie", /^(pain|bagel|pita|tortilla|muffin|brioche)/],
  ["Garde-manger", /^(riz|spaghetti|pate|quinoa|avoine|flocon|gruau|farine|cereale|huile|noix|amande|arachide|beurre d(?:e |['’])|graine|lentille|pois chiche|haricot|miel|sirop|epice|sauce|chocolat|boulgour|couscous)/],
];

function aisle(food: Food) {
  if (food.recipe) return "Recettes à préparer";
  const name = food.name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
  if (/surgel|congele/.test(name)) return "Surgelés";
  return aisles.find(([, pattern]) => pattern.test(name))?.[0] ?? "Autres articles";
}

export function shoppingRows(groups: GroceryGroup[]) {
  return groups.flatMap(group => group.items).map(({ food, totalQuantity }) => ({
    food, totalQuantity, aisle: aisle(food), unit: unitOf(food), key: food.id + ":" + totalQuantity,
  }));
}
