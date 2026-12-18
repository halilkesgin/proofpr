import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { UserError } from "./config.js";
import { accessDenied, SANDBOX_HINT } from "./proc.js";

const IDENTITY = {
  GIT_AUTHOR_NAME: "prwitness",
  GIT_AUTHOR_EMAIL: "prwitness@localhost",
  GIT_COMMITTER_NAME: "prwitness",
  GIT_COMMITTER_EMAIL: "prwitness@localhost",
};

export function git(cwd: string, args: string[], env?: NodeJS.ProcessEnv): string {
  return execFileSync("git", args, {
    cwd,
    encoding: "utf8",
    env: env ?? process.env,
    stdio: ["ignore", "pipe", "pipe"],
    maxBuffer: 64 * 1024 * 1024,
  }).trim();
}

export function repoRoot(cwd: string): string {
  try {
    return git(cwd, ["rev-parse", "--show-toplevel"]);
  } catch {
    throw new UserError("not inside a git repository");
  }
}

export function resolveRef(repo: string, ref: string): string {
  try {
    return git(repo, ["rev-parse", "--verify", `${ref}^{commit}`]);
  } catch {
    throw new UserError(`unknown git ref: ${ref}`);
  }
}

export type Revision = { label: string; sha: string; snapshot: boolean };

/**
 * Commit the current working tree (tracked + untracked, respecting .gitignore) into a dangling
 * commit without touching the user's index, branch or files. Returns HEAD when the tree is clean.
 */
export function snapshotWorkingTree(repo: string): Revision {
  const head = resolveRef(repo, "HEAD");
  const dir = mkdtempSync(join(tmpdir(), "prwitness-index-"));
  try {
    const env = { ...process.env, ...IDENTITY, GIT_INDEX_FILE: join(dir, "index") };
    git(repo, ["read-tree", "HEAD"], env);
    git(repo, ["add", "-A"], env);
    const tree = git(repo, ["write-tree"], env);
    if (tree === git(repo, ["rev-parse", "HEAD^{tree}"])) return { label: "HEAD", sha: head, snapshot: false };
    const sha = git(repo, ["commit-tree", tree, "-p", head, "-m", "prwitness: working tree snapshot"], env);
    return { label: "working tree", sha, snapshot: true };
  } catch (e) {
    if (accessDenied(e)) throw new UserError(`could not snapshot the working tree: writing to .git was refused. ${SANDBOX_HINT}`);
    throw e;
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

export function changedFiles(repo: string, base: string, head: string): string[] {
  const out = git(repo, ["diff", "--name-only", base, head]);
  return out ? out.split("\n") : [];
}

export function diffUnified0(repo: string, base: string, head: string, file: string): string {
  return git(repo, ["diff", "-U0", base, head, "--", file]);
}

/** Check out `sha` into a reusable worktree at `dir`, keeping ignored build caches (node_modules, .next). */
export function checkoutWorktree(repo: string, dir: string, sha: string): void {
  const healthy =
    existsSync(dir) &&
    (() => {
      try {
        return git(dir, ["rev-parse", "--git-common-dir"]).length > 0;
      } catch {
        return false;
      }
    })();
  if (!healthy) {
    rmSync(dir, { recursive: true, force: true });
    git(repo, ["worktree", "prune"]);
    git(repo, ["worktree", "add", "--detach", "--force", dir, sha]);
    return;
  }
  git(dir, ["checkout", "--force", "--detach", sha]);
  git(dir, ["clean", "-fd"]); // untracked files only; ignored caches survive
}

export function addNote(repo: string, sha: string, message: string): void {
  git(repo, ["notes", "--ref=prwitness", "add", "-f", "-m", message, sha], { ...process.env, ...IDENTITY });
}

export function shortSha(sha: string): string {
  return sha.slice(0, 7);
}
