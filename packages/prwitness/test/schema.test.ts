import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { RunRecordSchema, runJsonSchema } from "../src/schema.js";
import { arm, run } from "./run-fixture.js";

describe("run record JSON Schema", () => {
  it("matches the committed schema/run.schema.json (regenerate with: npm run schema -w prwitness)", () => {
    const committed = JSON.parse(readFileSync(new URL("../schema/run.schema.json", import.meta.url), "utf8"));
    expect(committed).toEqual(runJsonSchema());
  });

  it("accepts a real run record", () => {
    const record = { ...run([160, 51]), samples: { "flow-0": { A: arm(8, 1), B: arm(8, 1), H: arm(160, 51) } } };
    expect(RunRecordSchema.safeParse(record).success).toBe(true);
  });
});
