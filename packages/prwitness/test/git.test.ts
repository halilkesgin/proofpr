import { chmodSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { testEditFindings } from "../src/analyze.js";
import { changedFiles, git, snapshotWorkingTree } from "../src/git.js";
import { makeRepo } from "./fixtures.js";

describe("snapshotWorkingTree", () => {
  it("returns HEAD for a clean tree", () => {
    const { dir } = makeRepo({ "a.txt": "1" });
    expect(snapshotWorkingTree(dir)).toMatchObject({ label: "HEAD", snapshot: false });
  });
  it("captures modified and untracked files without touching the index", () => {
    const { dir } = makeRepo({ "a.txt": "1", ".gitignore": "ignored.txt\n" });
    writeFileSync(join(dir, "a.txt"), "2");
    writeFileSync(join(dir, "new.txt"), "x");
    writeFileSync(join(dir, "ignored.txt"), "x");
    const snap = snapshotWorkingTree(dir);
    expect(snap.snapshot).toBe(true);
    expect(changedFiles(dir, "HEAD", snap.sha).sort()).toEqual(["a.txt", "new.txt"]);
    expect(git(dir, ["status", "--porcelain"])).toContain("?? new.txt"); // index untouched
  });
  it.skipIf(process.getuid?.() === 0)("explains a read-only .git, as in an agent sandbox", () => {
    const { dir } = makeRepo({ "a.txt": "1" });
    writeFileSync(join(dir, "a.txt"), "2");
    const objects = join(dir, ".git", "objects");
    const dirs = [objects, ...readdirSync(objects).map((d) => join(objects, d))];
    for (const d of dirs) chmodSync(d, 0o555);
    try {
      expect(() => snapshotWorkingTree(dir)).toThrow(/writing to .git was refused.*outside it/);
    } finally {
      for (const d of dirs) chmodSync(d, 0o755);
    }
  });
});

describe("testEditFindings", () => {
  it("flags removed or changed assertions in test files only", () => {
    const repo = makeRepo({ "x.test.ts": "expect(sum(1, 2)).toBe(3);\n", "x.ts": "expect = 1\n" });
    const base = git(repo.dir, ["rev-parse", "HEAD"]);
    const head = repo.commit({ "x.test.ts": "expect(sum(1, 2)).toBe(4);\n", "x.ts": "expect = 2\n" }, "edit");
    const findings = testEditFindings(repo.dir, base, head, changedFiles(repo.dir, base, head));
    expect(findings).toHaveLength(1);
    expect(findings[0]).toMatchObject({ kind: "tests", verdict: "review" });
    expect(findings[0]?.note).toContain("x.test.ts");
  });
});
