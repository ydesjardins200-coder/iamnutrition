import { expect, it } from "vitest";
import { referenceShares } from "./referenceShares";

it("uses the three reference values as the denominator, like the macro ring", () => {
  expect(referenceShares([381, 1152, 576])).toEqual([18, 55, 27]);
  expect(referenceShares([1, 1, 1])).toEqual([34, 33, 33]);
  expect(referenceShares([0, 0, 0])).toEqual([0, 0, 0]);
});

it("keeps whole percentages within one point of each exact reference share", () => {
  for (let k = 1; k <= 400; k++) {
    const shares = referenceShares([k, 100, 300]);
    expect(shares.reduce((sum, x) => sum + x, 0)).toBe(100);
    expect(Math.abs(shares[0] - 100 * k / (400 + k))).toBeLessThan(1);
  }
});
