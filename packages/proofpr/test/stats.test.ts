import { describe, expect, it } from "vitest";
import { compare, mad, mannWhitneyP, median } from "../src/stats.js";

describe("median and mad", () => {
  it("handles odd and even lengths", () => {
    expect(median([3, 1, 2])).toBe(2);
    expect(median([4, 1, 3, 2])).toBe(2.5);
    expect(median([])).toBeNaN();
  });
  it("computes the median absolute deviation", () => {
    expect(mad([1, 2, 3, 4, 100])).toBe(1);
  });
});

describe("mannWhitneyP", () => {
  it("returns 1 when all values are tied", () => {
    expect(mannWhitneyP([1, 1, 1], [1, 1, 1])).toBe(1);
  });
  it("is small for clearly separated samples", () => {
    const a = Array.from({ length: 15 }, (_, i) => 8 + (i % 3) * 0.1);
    const b = Array.from({ length: 15 }, (_, i) => 160 + (i % 3) * 0.1);
    expect(mannWhitneyP(a, b)).toBeLessThan(0.001);
  });
  it("is large for samples from the same distribution", () => {
    const a = [8.1, 7.9, 8.0, 8.2, 7.8, 8.1, 8.0, 7.9, 8.3, 8.0];
    const b = [8.0, 8.2, 7.9, 8.1, 7.8, 8.0, 8.1, 8.2, 7.9, 8.0];
    expect(mannWhitneyP(a, b)).toBeGreaterThan(0.2);
  });
  it("never exceeds 1", () => {
    expect(mannWhitneyP([1, 2, 2, 3], [2, 2, 3, 1])).toBeLessThanOrEqual(1);
  });
});

describe("compare", () => {
  const steady = (v: number, n = 15) => Array.from({ length: n }, (_, i) => v + ((i * 7) % 5) * 0.1);

  it("reports no change for an A/A comparison", () => {
    expect(compare(steady(8), steady(8.05), steady(8.02), 5)?.changed).toBe(false);
  });
  it("reports a real slowdown", () => {
    const c = compare(steady(8), steady(8.1), steady(168), 5)!;
    expect(c.changed).toBe(true);
    expect(c.delta).toBeGreaterThan(150);
  });
  it("ignores a significant difference below the minimum effect size", () => {
    expect(compare(steady(8), steady(8), steady(9), 5)?.changed).toBe(false);
  });
  it("widens the band when the two base arms disagree", () => {
    const c = compare(steady(10), steady(20), steady(30), 5)!;
    expect(c.band).toBeGreaterThanOrEqual(30);
    expect(c.changed).toBe(false);
  });
  it("returns null without samples", () => {
    expect(compare([], [1], [1], 5)).toBeNull();
  });
});
