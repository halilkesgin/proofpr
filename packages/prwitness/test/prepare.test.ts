import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { hashLockfile } from "../src/prepare.js";

describe("hashLockfile", () => {
  it("is null without a lockfile", () => {
    expect(hashLockfile(mkdtempSync(join(tmpdir(), "prwitness-lock-")))).toBeNull();
  });

  it("changes when the lockfile changes", () => {
    const dir = mkdtempSync(join(tmpdir(), "prwitness-lock-"));
    writeFileSync(join(dir, "pnpm-lock.yaml"), "a: 1\n");
    const first = hashLockfile(dir);
    expect(first).toMatch(/^[0-9a-f]{16}$/);
    writeFileSync(join(dir, "pnpm-lock.yaml"), "a: 2\n");
    expect(hashLockfile(dir)).not.toBe(first);
  });
});
