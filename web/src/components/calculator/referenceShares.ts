/** Largest remainders keep the displayed whole percentages aligned with MacroOrbit. */
export function referenceShares(kcal: number[]): number[] {
  const total = kcal.reduce((sum, value) => sum + value, 0);
  if (total <= 0) return kcal.map(() => 0);
  const exact = kcal.map((value) => (value / total) * 100);
  const rounded = exact.map(Math.floor);
  const remaining = 100 - rounded.reduce((sum, value) => sum + value, 0);
  const order = exact.map((value, i) => ({ i, fraction: value - rounded[i] }))
    .sort((a, b) => b.fraction - a.fraction);
  for (const { i } of order.slice(0, remaining)) rounded[i]++;
  return rounded;
}
