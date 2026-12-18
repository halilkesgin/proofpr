import { cpus } from "node:os";
import { analyzeFlow, applyIntent, assignIds, FLAGGED, type FlowSamples, intentFlows, testEditFindings } from "./analyze.js";
import { type Flow, loadConfig, loadIntent, UserError } from "./config.js";
import { changedFiles, type Revision, resolveRef, snapshotWorkingTree } from "./git.js";
import { analyzeImpact } from "./impact.js";
import { Measurer } from "./measure.js";
import { prepare, startServer } from "./prepare.js";
import { progress, stopAll } from "./proc.js";
import { RUN_SCHEMA, type RunRecord } from "./report.js";
import { saveRun } from "./store.js";

export type VerifyOptions = {
  base?: string;
  head?: string;
  flows?: string[];
  allFlows?: boolean;
  intent?: string;
  rounds?: number;
};

export async function verify(repo: string, opts: VerifyOptions): Promise<RunRecord> {
  const config = loadConfig(repo);
  const rounds = opts.rounds ?? config.rounds;
  const baseRef = opts.base ?? config.defaultBase;
  const base: Revision = { label: baseRef, sha: resolveRef(repo, baseRef), snapshot: false };
  const head: Revision = opts.head ? { label: opts.head, sha: resolveRef(repo, opts.head), snapshot: false } : snapshotWorkingTree(repo);

  const intent = opts.intent ? loadIntent(opts.intent, repo) : null;
  const changed = changedFiles(repo, base.sha, head.sha);

  // Which flows to run: explicit list > --all-flows > impact analysis, plus anything the intent mentions.
  const byId = new Map(config.flows.map((f) => [f.id, f]));
  for (const id of opts.flows ?? [])
    if (!byId.has(id)) throw new UserError(`unknown flow '${id}'. Known flows: ${[...byId.keys()].join(", ")}`);
  const impact = opts.flows?.length
    ? { flows: opts.flows, reason: {}, allFlows: false, why: "--flows" }
    : opts.allFlows
      ? { flows: config.flows.map((f) => f.id), reason: {}, allFlows: true, why: "--all-flows" }
      : analyzeImpact(repo, config.flows, changed);
  const selected = new Set([...impact.flows, ...(intent ? intentFlows(intent, config.flows) : [])]);
  const flows: Flow[] = config.flows.filter((f) => selected.has(f.id));

  const findings = testEditFindings(repo, base.sha, head.sha, changed);
  const samples: Record<string, FlowSamples> = {};
  let baseBuild: number | null = null;
  let headBuild: number | null = null;
  let sqlUnavailable: string | null = null;
  let browserVersion = "not started (no flows ran)";
  let postgresVersion: string | null = null;
  let baseLock: string | null = null;
  let headLock: string | null = null;

  if (flows.length) {
    const measurer = new Measurer(config.database?.adminUrl);
    try {
      const pBase = await prepare(repo, config, "base", base);
      const pHead = await prepare(repo, config, "head", head);
      baseBuild = pBase.buildMs;
      headBuild = pHead.buildMs;
      baseLock = pBase.lockHash;
      headLock = pHead.lockHash;
      progress("starting servers: base A, base B, head");
      const [portA, portB, portH] = await Promise.all([startServer(pBase, config), startServer(pBase, config), startServer(pHead, config)]);
      await measurer.open();
      sqlUnavailable = measurer.sqlUnavailable;
      browserVersion = measurer.browserVersion;
      postgresVersion = measurer.postgresVersion;
      const targets = {
        A: { port: portA, dbName: pBase.dbName },
        B: { port: portB, dbName: pBase.dbName },
        H: { port: portH, dbName: pHead.dbName },
      };
      // Rotate the order every round so drift (thermal, caches, background load) hits every arm equally.
      const orders = [
        ["A", "H", "B"],
        ["H", "B", "A"],
        ["B", "A", "H"],
      ] as const;
      for (const flow of flows) {
        const s: FlowSamples = { A: [], B: [], H: [] };
        for (let round = 0; round < config.warmup + rounds; round++) {
          for (const arm of orders[round % 3]!) {
            const sample = await measurer.visit(flow, targets[arm]);
            if (round >= config.warmup) s[arm].push(sample);
          }
        }
        progress(`${flow.id}: ${rounds} rounds done`);
        samples[flow.id] = s;
        findings.push(...analyzeFlow(flow, s, config.minMs, sqlUnavailable));
      }
    } finally {
      await measurer.close().catch(() => {});
      stopAll();
    }
  }

  const classified = assignIds(applyIntent(findings, intent));
  const failed = classified.some((f) => FLAGGED.includes(f.verdict));
  const run: RunRecord = {
    schema: RUN_SCHEMA,
    id: new Date().toISOString().replace(/[:.]/g, "-"),
    createdAt: new Date().toISOString(),
    result: failed ? "fail" : "pass",
    base: { label: base.label, sha: base.sha, buildMs: baseBuild, lockHash: baseLock },
    head: { label: head.label, sha: head.sha, snapshot: head.snapshot, buildMs: headBuild, lockHash: headLock },
    settings: { rounds, warmup: config.warmup, minMs: config.minMs },
    changedFiles: changed,
    impact: { ...impact, ran: flows.map((f) => f.id), skipped: config.flows.filter((f) => !selected.has(f.id)).map((f) => f.id) },
    intent: intent && { file: intent.file, change: intent.change, notes: intent.expect.flatMap((r) => ("note" in r ? [r.note] : [])) },
    env: {
      node: process.version,
      platform: process.platform,
      arch: process.arch,
      cpus: cpus().length,
      browser: browserVersion,
      postgres: postgresVersion,
    },
    findings: classified,
    samples,
  };
  saveRun(repo, run);
  return run;
}
