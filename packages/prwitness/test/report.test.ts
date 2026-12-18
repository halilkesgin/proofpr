import { describe, expect, it } from "vitest";
import { analyzeFlow, applyIntent, assignIds, type FlowSamples } from "../src/analyze.js";
import { normalizeRequest, type Sample } from "../src/measure.js";
import { RUN_SCHEMA, type RunRecord, renderAgent, renderMarkdown } from "../src/report.js";

function sample(readyMs: number, sql: number): Sample {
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
const arm = (v: number, sql: number) => Array.from({ length: 15 }, (_, i) => sample(v + (i % 3) * 0.1, sql));

function run(head: [number, number], flowCount = 1): RunRecord {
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

describe("renderAgent (token budget)", () => {
  it("is two lines when everything passes", () => {
    const out = renderAgent(run([8, 1]));
    expect(out.split("\n")).toHaveLength(2);
    expect(out).toMatch(/^prwitness: PASS/);
  });
  it("stays short even with many flows and findings", () => {
    const out = renderAgent(run([160, 51], 10));
    expect(out.split("\n").length).toBeLessThanOrEqual(40);
    expect(out.length).toBeLessThan(6000); // ~1.5k tokens
    expect(out).toContain("prwitness show F1");
  });
});

describe("renderMarkdown", () => {
  it("includes a per-flow table and the noise band", () => {
    const md = renderMarkdown(run([160, 51]));
    expect(md).toContain("## PRWitness — ❌ FAIL");
    expect(md).toContain("| Metric | base A | base B | head |");
    expect(md).toContain("±");
  });

  it("names the Postgres version only when one was measured", () => {
    expect(renderMarkdown(run([8, 1]))).toContain("PostgreSQL 17.2");
    const noDb = run([8, 1]);
    noDb.env.postgres = null;
    expect(renderMarkdown(noDb)).not.toContain("PostgreSQL");
  });
});

describe("normalizeRequest", () => {
  it("removes build hashes, ids and query strings", () => {
    expect(normalizeRequest("GET", "http://x/_next/static/chunks/abc123.js")).toBe("GET /_next/static/*");
    expect(normalizeRequest("GET", "http://x/api/u/123e4567-e89b-12d3-a456-426614174000/p")).toBe("GET /api/u/:uuid/p");
    expect(normalizeRequest("POST", "http://x/api/events?page=2")).toBe("POST /api/events?…");
  });
});
