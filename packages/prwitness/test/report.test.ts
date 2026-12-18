import { describe, expect, it } from "vitest";
import { normalizeRequest } from "../src/measure.js";
import { renderAgent, renderMarkdown } from "../src/report.js";
import { run } from "./run-fixture.js";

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
