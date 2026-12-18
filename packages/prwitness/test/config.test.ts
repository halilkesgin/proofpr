import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { loadConfig, loadIntent, UserError } from "../src/config.js";
import { makeRepo } from "./fixtures.js";

describe("loadConfig", () => {
  it("fills in defaults", () => {
    const { dir } = makeRepo({ ".prwitness/config.yaml": "version: 1\napp: {}\nflows:\n  - id: home\n    path: /\n" });
    const config = loadConfig(dir);
    expect(config).toMatchObject({ defaultBase: "main", rounds: 15, warmup: 2, minMs: 5 });
    expect(config.app.install).toBe("npm ci");
    expect(config.flows[0]?.ready).toBe('[data-prwitness-ready="true"]');
  });
  it("explains a missing config", () => {
    const { dir } = makeRepo({ "a.txt": "" });
    expect(() => loadConfig(dir)).toThrow(/prwitness init/);
  });
  it("reports unknown keys with a line number", () => {
    const { dir } = makeRepo({ ".prwitness/config.yaml": "version: 1\napp:\n  buld: x\nflows:\n  - id: home\n    path: /\n" });
    expect(() => loadConfig(dir)).toThrow(/config\.yaml:3 app: Unrecognized key: "buld"/);
  });
});

describe("loadIntent", () => {
  const load = (yaml: string) => {
    const { dir } = makeRepo({ "i.yaml": yaml });
    return loadIntent(join(dir, "i.yaml"), dir);
  };
  it("parses metric, request and note rules", () => {
    const intent = load(
      "change: x\nexpect:\n  - flow: a\n    metric: sql_queries\n    change: decrease\n  - flow: a\n    request: GET /api\n    change: added\n  - note: looks right\nmust_not_change: [b]\n",
    );
    expect(intent.expect).toHaveLength(3);
    expect(intent.mustNotChange).toEqual(["b"]);
  });
  it("names typos", () => {
    expect(() => load("change: x\nexpect:\n  - flow: a\n    metrc: ready_ms\n    change: none\n")).toThrow(/i\.yaml:3 .*"metrc"/);
  });
  it("rejects a change value that doesn't fit the rule", () => {
    expect(() => load("change: x\nexpect:\n  - flow: a\n    request: GET /x\n    change: increase\n")).toThrow(UserError);
  });
});
