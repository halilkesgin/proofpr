import { analyzeFlow, applyIntent, assignIds, type FlowSamples } from "../src/analyze.js";
import type { Sample } from "../src/measure.js";
import { RUN_SCHEMA, type RunRecord } from "../src/report.js";

export function sample(readyMs: number, sql: number): Sample {
  return {
    status: "ok",
    readyMs,
    interactiveMs: readyMs + 20,
    ttfbMs: readyMs / 2,
    sqlQueries: sql,
    sqlTop: [{ calls: sql, query: "select 1" }],
    requests: ["GET /x"],
    errors: [],
  };
}
export const arm = (v: number, sql: number) => Array.from({ length: 15 }, (_, i) => sample(v + (i % 3) * 0.1, sql));

export function run(head: [number, number], flowCount = 1): RunRecord {
  const flows = Array.from({ length: flowCount }, (_, i) => ({ id: `flow-${i}`, path: `/${i}`, ready: "main" }));
  const findings = flows.flatMap((f) => analyzeFlow(f, { A: arm(8, 1), B: arm(8, 1), H: arm(...head) } as FlowSamples, 5, null));
  const classified = assignIds(applyIntent(findings, null));
  return {
    schema: RUN_SCHEMA,
    id: "t",
    createdAt: "2026-12-18T00:00:00Z",
    result: classified.some((f) => f.changed) ? "fail" : "pass",
    base: { label: "main", sha: "a".repeat(40), buildMs: 1000, lockHash: "0123456789abcdef" },
    head: { label: "working tree", sha: "b".repeat(40), snapshot: true, buildMs: 1000, lockHash: "0123456789abcdef" },
    settings: { rounds: 15, warmup: 2, minMs: 5 },
    changedFiles: ["lib/x.ts"],
    impact: { flows: flows.map((f) => f.id), reason: {}, allFlows: false, why: "import graph", ran: flows.map((f) => f.id), skipped: [] },
    intent: null,
    env: { node: "v24", platform: "darwin", arch: "arm64", cpus: 8, browser: "chromium 1", postgres: "17.2" },
    findings: classified,
    samples: {},
  };
}
