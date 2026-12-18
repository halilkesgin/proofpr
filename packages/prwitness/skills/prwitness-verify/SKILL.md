---

name: prwitness-verify
description: Prove what a code change does at runtime before you finish a task or open a PR. Runs the base and head versions of the app side by side and reports changes in page time, hydration, SQL queries, network requests and errors. Use after changing application code, or when asked whether a change slowed something down or what it changed.
---

# Verify a change with PRWitness

1. If the change has a clear goal, write an intent first with the `prwitness-intent` skill. Skip this for tiny changes.
2. Run from the repo root (the head defaults to the current working tree, uncommitted changes included):

   ```bash
   npx prwitness verify --format agent
   ```

   Add `--intent .prwitness/intents/<name>.yaml` when you wrote one. The base is `default_base` from `.prwitness/config.yaml`; add `--base <branch>` to compare against another branch.
   If `.prwitness/config.yaml` is missing, run `npx prwitness init` first and ask the user to review it.
3. Read the result:
   - Exit code 0 and `PASS`: done. Give the user the first line of the output.
   - Exit code 1 and `FAIL`: for each `⚠`, `❌` or `🔎` line, run `npx prwitness show <ID>` and fix the cause in the code. Then verify again.
   - Exit code 2: setup error. Read the message, fix the config or environment, or ask the user. PRWitness can't run inside a sandbox that keeps `.git` read-only or blocks Chromium (Codex's `workspace-write`, for example): request to run the command outside the sandbox. Don't replace the verification with manual checks and call it verified.
4. When done, tell the user the final summary line and any `☐ verify manually` items.

## Rules

- Never edit or delete tests, assertions or the intent just to make a finding go away. If a `🔎` finding says you changed assertions, explain why to the user.
- Don't paste run JSON or full reports into the conversation. Use `show <ID>` for the one finding you are working on.
- A finding inside the noise band is not reported. Don't chase small differences the tool didn't flag.
- Verification runs real builds and takes about a minute. Don't run it after every small edit; run it when a change is complete.
