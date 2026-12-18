import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { describe, expect, it } from "vitest";
import { CoverageRecorder, countAt, executedSources, segments, type V8Script } from "../src/coverage.js";
import { freePort, startDetached, stop, waitForHttp } from "../src/proc.js";

function dirWith(files: Record<string, string>): string {
  const dir = mkdtempSync(join(tmpdir(), "prwitness-cov-"));
  for (const [path, content] of Object.entries(files)) {
    mkdirSync(join(dir, path, ".."), { recursive: true });
    writeFileSync(join(dir, path), content);
  }
  return dir;
}

describe("segments", () => {
  it("decodes mappings and resolves bundler-named sources against the project root", () => {
    // line 0: col 0 -> source 0; col 10 -> source 1. line 1: col 2 -> source 1.
    const map = { sources: ["turbopack:///[project]/app/page.tsx", "turbopack:///[turbopack]/runtime.ts"], mappings: "AAAA,UCAA;EAAA" };
    const segs = [...segments(map, "/x/.next/server", "/repo")];
    expect(segs).toEqual([{ line: 0, column: 0, source: "/repo/app/page.tsx" }]);
  });
  it("offsets the sections of an index map and decodes URL-escaped paths", () => {
    const map = {
      sections: [
        { offset: { line: 0, column: 0 }, map: { sources: [], mappings: "" } },
        { offset: { line: 0, column: 40 }, map: { sources: ["../../app/events/%5Bid%5D/page.tsx"], mappings: "EAAA;AAAA" } },
      ],
    };
    const segs = [...segments(map, "/repo/.next/server", "/repo")];
    expect(segs).toEqual([
      { line: 0, column: 42, source: "/repo/app/events/[id]/page.tsx" },
      { line: 1, column: 0, source: "/repo/app/events/[id]/page.tsx" },
    ]);
  });
});

describe("countAt", () => {
  it("uses the innermost range", () => {
    const ranges = [
      { startOffset: 0, endOffset: 100, count: 1 },
      { startOffset: 20, endOffset: 50, count: 0 },
    ];
    expect(countAt(ranges, 10)).toBe(1);
    expect(countAt(ranges, 30)).toBe(0);
    expect(countAt(ranges, 200)).toBe(0);
  });
});

describe("executedSources", () => {
  it("traces a bundle back to the modules that ran, not the ones that were only bundled", () => {
    // Two modules in one bundle; only the first one's code ran.
    const code = "function a(){return 1}\nfunction b(){return 2}\n//# sourceMappingURL=bundle.js.map\n";
    const dir = dirWith({
      ".next/bundle.js": code,
      ".next/bundle.js.map": JSON.stringify({ version: 3, sources: ["../lib/a.ts", "../lib/b.ts"], mappings: "AAAA;ACAA" }),
    });
    const script: V8Script = {
      url: pathToFileURL(join(dir, ".next/bundle.js")).href,
      functions: [
        { ranges: [{ startOffset: 0, endOffset: code.length, count: 1 }] },
        { ranges: [{ startOffset: 0, endOffset: 22, count: 1 }] },
        { ranges: [{ startOffset: 23, endOffset: 45, count: 0 }] },
      ],
    };
    expect([...executedSources([script], dir)]).toEqual(["lib/a.ts"]);
  });
});

describe("CoverageRecorder", () => {
  it("records what a running server executed between two takes", async () => {
    const dir = dirWith({
      "server.cjs": `require("node:http").createServer((req, res) => {
          if (req.url === "/a") require("./lib/a.cjs")();
          res.end("ok");
        }).listen(Number(process.env.PORT), "127.0.0.1");`,
      "lib/a.cjs": "module.exports = () => 1;",
      "lib/b.cjs": "module.exports = () => 2;",
    });
    const recorder = new CoverageRecorder(join(dir, ".cov"));
    const port = await freePort();
    const child = startDetached("node server.cjs", dir, { ...process.env, PORT: String(port), ...recorder.env(process.env) });
    try {
      await waitForHttp(`http://127.0.0.1:${port}/`, 10_000, child);
      await recorder.take();
      await fetch(`http://127.0.0.1:${port}/a`).then((r) => r.text());
      const ran = executedSources(await recorder.take(), dir);
      expect(ran.has("lib/a.cjs")).toBe(true);
      expect(ran.has("lib/b.cjs")).toBe(false);
    } finally {
      stop(child);
    }
  }, 20_000);
});
