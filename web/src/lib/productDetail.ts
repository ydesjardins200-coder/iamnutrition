/** Only split a final, explicitly labelled block. Never infer nutrient values. */
export function productText(text: string) {
  const marker = /^[ \t]*valeurs? nutritives?[ \t]*:?[ \t]*\r?$/im.exec(text);
  const nutrition = marker && text.slice(marker.index + marker[0].length).trim();
  return marker && nutrition
    ? { description: text.slice(0, marker.index).trim(), nutrition }
    : { description: text.trim(), nutrition: "" };
}

/** Count only unambiguous, whole-package declarations. */
export function portionCost(format: string | null, cents: number | null) {
  if (!format || cents == null) return null;
  const count = /^(?:\d+(?:[.,]\d+)?\s*(?:kg|g|ml|l)\s*[,·–-]\s*)?([1-9]\d{0,3})\s+portions?$/i.exec(format.trim());
  return count ? Math.round(cents / Number(count[1])) : null;
}
