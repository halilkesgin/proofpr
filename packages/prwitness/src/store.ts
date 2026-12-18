import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { FLAGGED } from "./analyze.js";
import { CONFIG_DIR, UserError } from "./config.js";
import { addNote } from "./git.js";
import { RUN_SCHEMA, type RunRecord } from "./report.js";

export const RUNS_DIR = join(CONFIG_DIR, "runs");

export function saveRun(repo: string, run: RunRecord): string {
  const dir = join(repo, RUNS_DIR);
  mkdirSync(dir, { recursive: true });
  ensureIgnored(repo, `${RUNS_DIR}/`);
  const json = JSON.stringify(run, null, 2);
  const file = join(dir, `${run.id}.json`);
  writeFileSync(file, json);
  writeFileSync(join(dir, "latest.json"), json);

  // A compact summary travels with the commit in git notes (refs/notes/prwitness). Snapshots are dangling commits, so skip them.
  if (!run.head.snapshot) {
    const summary = {
      schema: "prwitness/note@1",
      result: run.result,
      base: run.base.sha,
      flows: run.impact.ran,
      flagged: run.findings
        .filter((f) => FLAGGED.includes(f.verdict))
        .map((f) => ({ id: f.id, verdict: f.verdict, flow: f.flow, metric: f.metric ?? f.kind, delta: f.delta })),
      at: run.createdAt,
    };
    try {
      addNote(repo, run.head.sha, JSON.stringify(summary));
    } catch {
      // notes are a bonus; never fail a run because of them
    }
  }
  return file;
}

export function loadRun(repo: string, file?: string): RunRecord {
  const path = file ?? join(repo, RUNS_DIR, "latest.json");
  if (!existsSync(path)) throw new UserError("no PRWitness run found. Run: prwitness verify");
  const run = JSON.parse(readFileSync(path, "utf8")) as RunRecord;
  if (run.schema !== RUN_SCHEMA) throw new UserError(`${path} was written by an incompatible PRWitness version (${run.schema})`);
  return run;
}

export function ensureIgnored(repo: string, pattern: string): boolean {
  const file = join(repo, ".gitignore");
  const current = existsSync(file) ? readFileSync(file, "utf8") : "";
  if (current.split("\n").some((l) => l.trim() === pattern)) return false;
  appendFileSync(file, `${current && !current.endsWith("\n") ? "\n" : ""}${pattern}\n`);
  return true;
}
