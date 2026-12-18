# Contributing to PRWitness

Thanks for helping. This guide covers how to set up, how changes flow, and what a good pull request looks like.

## Ground rules

- **Everything goes through a pull request**, maintainers included. `main` is protected: no direct pushes, CI must pass.
- **Open an issue first** for anything bigger than a small fix (new probe, new framework, new command, behavior change). A short discussion saves a rejected PR.
- **Keep PRs small and focused.** One concern per PR. Refactors and behavior changes go in separate PRs.
- **Measurement honesty beats features.** PRWitness must never report a change it didn't measure, hide failed runs, or count build time as page time. See the rules in [docs/design.md](docs/design.md#9-measurement-rules).
- Be kind. We follow the [Code of Conduct](CODE_OF_CONDUCT.md).

## Setup

You need Node.js 22+ (see `.nvmrc`), git, and PostgreSQL 14+ binaries for the end-to-end tests.

```bash
git clone https://github.com/halilkesgin/prwitness.git && cd prwitness
npm install
npx playwright install chromium
npm run build
```

| Command                        | What it runs                                                          |
| ------------------------------ | --------------------------------------------------------------------- |
| `npm run check`                | Lint (Biome), typecheck, unit tests. Run before every push            |
| `npm run format`               | Auto-fix formatting and safe lint issues                              |
| `npm test`                     | Unit tests (Vitest)                                                   |
| `npm run db:start` / `db:stop` | Local Postgres on :54329 with `pg_stat_statements`, data in `.dev/`   |
| `npm run example`              | Build the CLI and create `.dev/events-app` with scenario branches     |
| `npm run e2e`                  | Full end-to-end run against the example (needs `db:start`, ~1 minute) |

Run `npm run e2e` when you touch the runner, probes, analysis or report. CI runs it on every PR anyway.

## Workflow

1. **Pick or open an issue.** Comment that you're working on it so nobody duplicates the work.
2. **Branch** from `main`: `feat/<short-name>`, `fix/<short-name>`, `docs/<short-name>` or `chore/<short-name>`. Forks are fine.
3. **Commit** with [Conventional Commits](https://www.conventionalcommits.org/): `feat(impact): follow re-exports`, `fix(measure): ignore favicon requests`.
4. **Open a pull request** and fill in the template. Link the issue with `Closes #123`.
5. **CI** runs lint, typecheck and unit tests on Node 22 and 24, plus the end-to-end test.
6. **Review.** A maintainer reviews, asks for changes or approves. Please respond to comments with a commit or a reply rather than force-pushing over the discussion.
7. **Merge.** Maintainers squash-merge. The PR title becomes the commit message, so keep it in Conventional Commits form.
8. **Pull.** After merge, update your local `main` (`git switch main && git pull`) and delete the branch.

## What a good PR includes

- Tests. Unit tests for logic (`packages/prwitness/test`), and an e2e expectation in `scripts/e2e.sh` for new user-visible behavior.
- A scenario patch in `examples/events-app/scenarios/` when you add a new kind of detection.
- Docs. Update the README for user-facing changes and `docs/design.md` for design changes.
- A changeset for user-facing changes: run `npm run changeset` and commit the file it creates. It becomes the changelog entry in [packages/prwitness/CHANGELOG.md](packages/prwitness/CHANGELOG.md).
- No new runtime dependency without discussing it in the issue first. PRWitness runs via `npx`, so install size matters.
- Agent output stays small. If you change `--format agent`, keep the token budget test passing.

## Project layout

```text
packages/prwitness/        the CLI (TypeScript)
  src/cli.ts             commands
  src/verify.ts          orchestration
  src/impact.ts          changed files → flows
  src/prepare.ts         worktrees, install, build, database, servers
  src/measure.ts         Playwright + pg_stat_statements probes
  src/analyze.ts         findings, intent matching, test-edit detection
  src/stats.ts           noise band and significance
  src/report.ts          agent, Markdown and JSON output
  skills/                Agent Skills installed by `prwitness init`
examples/events-app/     example Next.js + Postgres app and scenario patches
scripts/                 dev Postgres, example repo, e2e, GitHub setup
docs/                    design, roadmap, maintainers guide
```

## Using coding agents to contribute

Welcome. [AGENTS.md](AGENTS.md) tells agents how this repo works. You are still responsible for every line: read the diff, run `npm run check`, and say in the PR if an agent wrote most of it.

## Licensing

PRWitness is licensed under the [Apache License 2.0](LICENSE). By submitting a contribution, you agree that it is licensed under the same terms (Apache-2.0, section 5). No separate CLA is needed.
