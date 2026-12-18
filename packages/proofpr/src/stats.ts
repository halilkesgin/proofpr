export function median(xs: number[]): number {
  if (!xs.length) return Number.NaN;
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2;
}

/** Median absolute deviation. */
export function mad(xs: number[]): number {
  const m = median(xs);
  return median(xs.map((x) => Math.abs(x - m)));
}

/** Two-sided Mann–Whitney U test, normal approximation with continuity correction. Good enough for n >= 8. */
export function mannWhitneyP(a: number[], b: number[]): number {
  if (!a.length || !b.length) return 1;
  if (new Set([...a, ...b]).size === 1) return 1;
  const all = [...a.map((v) => [v, 0] as const), ...b.map((v) => [v, 1] as const)].sort((x, y) => x[0] - y[0]);
  const ranks = new Array<number>(all.length);
  for (let i = 0; i < all.length; ) {
    let j = i;
    while (j + 1 < all.length && all[j + 1]![0] === all[i]![0]) j++;
    for (let k = i; k <= j; k++) ranks[k] = (i + j) / 2 + 1;
    i = j + 1;
  }
  let r1 = 0;
  all.forEach(([, group], i) => {
    if (group === 0) r1 += ranks[i]!;
  });
  const n1 = a.length;
  const n2 = b.length;
  const u = r1 - (n1 * (n1 + 1)) / 2;
  const mu = (n1 * n2) / 2;
  const sigma = Math.sqrt((n1 * n2 * (n1 + n2 + 1)) / 12);
  const z = Math.max(0, Math.abs(u - mu) - 0.5) / sigma;
  return Math.min(1, Math.max(0, 2 * (1 - normalCdf(z))));
}

function normalCdf(z: number): number {
  // Abramowitz–Stegun 7.1.26
  const t = 1 / (1 + 0.3275911 * (z / Math.SQRT2));
  const erf = 1 - ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-(z * z) / 2);
  return 0.5 * (1 + erf);
}

export type Comparison = {
  baseA: number;
  baseB: number;
  base: number;
  head: number;
  delta: number;
  band: number;
  pAA: number;
  pBaseHead: number;
  changed: boolean;
};

/**
 * Compare head against base, using the difference between two independent base arms (A, B) as the noise estimate.
 * A change is reported only when it is larger than the noise band AND statistically significant.
 */
export function compare(a: number[], b: number[], h: number[], floor: number): Comparison | null {
  if (!a.length || !b.length || !h.length) return null;
  const base = [...a, ...b];
  const noise = Math.abs(median(a) - median(b));
  const spread = (1.4826 * mad(base)) / Math.sqrt(base.length);
  const band = Math.max(floor, 3 * noise, 3 * spread);
  const delta = median(h) - median(base);
  const pBaseHead = mannWhitneyP(base, h);
  return {
    baseA: median(a),
    baseB: median(b),
    base: median(base),
    head: median(h),
    delta,
    band,
    pAA: mannWhitneyP(a, b),
    pBaseHead,
    changed: Math.abs(delta) > band && pBaseHead < 0.01,
  };
}
