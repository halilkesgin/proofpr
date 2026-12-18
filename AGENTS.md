# AGENTS.md

Instructions for coding agents working **on the PRWitness repository**. (For using PRWitness in another repo, see the skills in `packages/prwitness/skills/`.)

## Commands

- Install: `npm install` · Build: `npm run build` (tsdown bundles the CLI into `dist/cli.js`)
- Before you finish any change: `npm run check` (Biome lint, typecheck, Vitest). It must pass.
- Auto-fix formatting: `npm run format`
- End-to-end (touching runner, probes, analysis, report): `npm run db:start` then `npm run e2e`. Takes about a minute.

## Map

- `packages/prwitness/src/verify.ts` orchestrates: impact → prepare (worktrees, install, build, DB, servers) → measure (3 arms, rotated rounds) → analyze → intent → store.
- `stats.ts` owns the noise rules. Don't loosen them to make a test pass.
- `report.ts` owns all output. `--format agent` has a token budget enforced in `test/report.test.ts`.
- `config.ts` owns the YAML schemas (Zod). User-facing errors are `UserError` with `file:line` messages and exit code 2.
- Tests live in `packages/prwitness/test`. Use `test/fixtures.ts` `makeRepo()` for git scenarios.

## Rules

- TypeScript strict, ESM, Node 22+. No new runtime dependencies without an issue discussing it.
- Never report a change that wasn't measured. Unmeasurable metrics are `n/a` with a reason. Failed runs are never hidden.
- Progress output goes to stderr and only on a TTY (`progress()` in `proc.ts`). Don't print extra lines on stdout: agents pay for every token.
- Keep functions small and named for what they decide. Comments explain _why_, not what.
- Add or update tests with every behavior change. Add a scenario patch under `examples/events-app/scenarios/` and an expectation in `scripts/e2e.sh` for new detections.
- Update `README.md` for user-facing changes, and add a changeset (`npm run changeset`, or write `.changeset/<name>.md` with `"prwitness": minor` or `patch` front matter). Don't edit `packages/prwitness/CHANGELOG.md` by hand.
- Don't commit generated files (`dist/`, `.dev/`, `.prwitness/runs/`).
- Never delete and regenerate `package-lock.json`. Change dependencies with `npm install <pkg>@<version>`. Regenerating on one OS drops other platforms' optional binaries (TypeScript 7, Next.js SWC) and breaks CI on Linux.
- Branches: `feat/…`, `fix/…`, `docs/…`, `chore/…`. Commits and PR titles: Conventional Commits.
