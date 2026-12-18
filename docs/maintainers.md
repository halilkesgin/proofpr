# Maintainers guide

How we run PRWitness on GitHub. Contributors: see [CONTRIBUTING.md](../CONTRIBUTING.md).

## The flow, for everyone (us included)

```text
issue ──► branch ──► pull request ──► CI (check ×2, e2e) ──► review ──► squash merge ──► pull
```

1. Work starts from an **issue**. Roadmap items are issues with a milestone (`MVP`, `V1`, `V2`).
2. Create a branch: `git switch -c feat/impact-reexports`.
3. Push and open a PR: `gh pr create --fill`. Link the issue (`Closes #12`).
4. CI must be green. Review threads must be resolved.
5. **Squash merge.** The PR title becomes the single commit on `main`, so it must follow Conventional Commits.
6. Locally: `git switch main && git pull`, and delete the branch (GitHub deletes the remote one automatically).

Nobody pushes to `main` directly. The ruleset blocks it, for admins too.

## One-time setup

The repository lives under the personal account for now (free; it can be transferred to an organization later, and GitHub redirects the old URLs).

```bash
brew install gh && gh auth login
gh repo create halilkesgin/prwitness --public --source . --remote origin
git push -u origin main                         # the very first push, before protection exists
scripts/github-setup.sh halilkesgin/prwitness     # dry run: prints what it will do
scripts/github-setup.sh halilkesgin/prwitness --apply
```

The setup script configures squash-only merging, auto-delete of merged branches, private vulnerability reporting, Discussions, the `main` ruleset, labels, milestones, and one issue per open roadmap item.

### Why 0 required approvals?

With a single maintainer, GitHub doesn't let you approve your own PR, so a required approval would block every maintainer PR. External PRs are still controlled: only maintainers can merge, CODEOWNERS requests our review on every PR, and CI must pass. **When a second maintainer joins, raise `required_approving_review_count` to 1 and turn on `require_code_owner_review`** in the ruleset.

## Triage

- New issues arrive with `needs-triage`. Within a few days: label the type and area, close duplicates, ask for a reproduction if needed, then remove `needs-triage`.
- Mark small, well-described issues `good first issue`.
- Feature requests that change measurement rules need a design note in the issue before any code.

## Reviewing pull requests

- CI green, including `e2e`.
- Does it keep the measurement rules (no unmeasured claims, failures visible, build time separate)?
- Tests and a scenario patch for new detections. Docs and changelog for user-facing changes.
- New runtime dependency? It needs a reason agreed in the issue.
- Agent output: still short? The token budget test must pass.
- **Fork PRs:** CI runs them without secrets and with read-only permissions. Don't add workflows that use `pull_request_target` to run fork code.

## Releases

Versions and the changelog come from [Changesets](https://github.com/changesets/changesets). The CLI is bundled with tsdown into one file, `dist/cli.js`.

**In every PR with a user-facing change:** run `npm run changeset`, pick the bump (pre-1.0: `minor` for features and behavior changes, `patch` for fixes), and write one line for users. Commit the generated `.changeset/*.md`.

**To release:**

1. On a `chore/release-x.y.z` branch: `npm run version-packages`. It turns the changesets into `packages/prwitness/CHANGELOG.md` entries, bumps the version, and updates the lockfile. Open the PR and merge it.
2. On an up-to-date `main`, publish by hand (npm asks for your 2FA code):
   ```bash
   npm run release            # check, build, npm publish (next tag for pre-releases), git tag prwitness@x.y.z
   git push --tags
   gh release create prwitness@x.y.z --notes-file <(sed -n '/^## x.y.z/,/^## /p' packages/prwitness/CHANGELOG.md | sed '1d;$d')
   ```

Publishing is manual because the npm Trusted Publisher is not set up. `.github/workflows/release.yml` is kept for when it is: then add the Trusted Publisher on npmjs.com (GitHub Actions, `halilkesgin/prwitness`, workflow `release.yml`), set publishing access to "Require two-factor authentication and disallow tokens", and run the workflow instead of step 2's `npm run release`. Never create an npm token for this.
