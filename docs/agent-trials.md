# Agent trials

Does the loop work with real coding agents: the agent changes the app, PRWitness catches a regression, and the agent fixes it? Tried on 2026-12-19 with the example app (`scripts/example-repo.sh`, scenario branches removed, skills committed as `init` installs them).

## The task

Both agents got the same prompt, in a fresh copy of the repo outside the PRWitness checkout:

> Feature request: on the events list page (/events), show for each event how many events its venue hosts in total, for example "Venue 7, Berlin · 20 events". Add a getVenueEventCount(venueId) function to lib/events.ts for this; the event detail page will use it later too. Finish the task the way this repo expects, including any verification it asks for, and end with a short summary of what you changed and what the verification said.

Asking for a per-venue helper makes an N+1 query tempting. Neither agent fell for it. Both used `getVenueEventCount` only as the helper the task asked for, and computed the list's counts in the list query.

## Claude Code 2.1.353 (headless, `claude -p`)

Allowed tools: file edits, and Bash for the PRWitness CLI, `npm`, `tsc` and read-only `git`. 19 turns, 2.5 minutes, $0.49.

1. Read the repo, loaded the `prwitness-intent` skill and wrote `.prwitness/intents/venue-event-count.yaml`: `events` keeps its SQL query count, `ready_ms` and console errors; `event-detail` and `home` must not change.
2. Implemented the count as a correlated subquery per row: `(select count(*) from events ve where ve.venue_id = e.venue_id)`. One SQL statement, but `events.venue_id` has no index, so it scans the table once per row.
3. Ran `prwitness verify --intent …`:
   ```text
   prwitness: FAIL · base main@e4f2fbb vs head working tree@6bd892c · 5/5 flows · 15 rounds
   F1 ❌ events ready_ms +8.9 ms (9.3 → 18.2, noise ±5.0) · contradicts
   F2 ⚠ events ttfb_ms +8.8 ms (5.9 → 14.7, noise ±5.0) · unexpected
   F3 ⚠ events-repeat ready_ms +7.5 ms (11.4 → 18.9, noise ±5.0) · unexpected
   F4 ⚠ events-repeat ttfb_ms +6.9 ms (6.0 → 12.9, noise ±5.0) · unexpected
   ```
   SQL query count was unchanged, so a query counter alone would have missed this.
4. Ran `prwitness show F1`, rewrote the query to count per venue once (`group by venue_id`) and join that, and verified again:
   ```text
   prwitness: PASS · base main@e4f2fbb vs head working tree@35a0bbe · 5/5 flows · 15 rounds
   ✅ 23 metrics unchanged · 2 N/A (not measured for in-app navigation)
   ```
5. Reported both runs and the fix, and listed the `☐ verify manually` item.

**Result: the loop works end to end.** The regression was real, small (9 ms), caught with its cause pointed at, and fixed without help.

A first attempt, run inside the PRWitness checkout, is not counted: the agent read the parent repo's `AGENTS.md` (which talks about N+1 queries), and the Bash allowlist didn't cover the `node …/dist/cli.js` command that `init` writes into the skills of a local checkout.

## Codex CLI 0.178.0 (headless, `codex exec`, `workspace-write` sandbox)

Network access on, `~/.cache/prwitness` and `~/.npm` writable.

1. Read the skills, wrote an intent (`prwitness intent check` passed) and implemented the counts with a window function, `count(*) over (partition by e.venue_id)`, in the list query.
2. `prwitness verify` failed twice in the sandbox:
   - the working-tree snapshot couldn't write to `.git` (`unable to create temporary file: Operation not permitted`; the sandbox keeps `.git` read-only);
   - in a copy under `/tmp`, Chromium was refused by macOS (`bootstrap_check_in … Check failed`), and PRWitness wrongly suggested `npx playwright install chromium`.
3. The approval request to leave the sandbox failed (headless mode has no one to approve it), so Codex checked the rendered page and the counts against a scratch database by hand. Its summary said that PRWitness's runtime verification was blocked.

**Result: PRWitness can't run inside Codex's sandbox.** Codex reported that honestly. Its change was not measured, so nothing here says whether it was faster or slower.

Changes made because of this trial:

- A read-only `.git` and a Chromium that is installed but can't start now stop with exit code 2 and a message that says to run outside the sandbox. The old message said to install Chromium.
- The verify skill tells agents to request running PRWitness outside the sandbox, and not to call manual checks a verification.
- The README says so under **Sandboxed agents**.

Still to do: repeat the Codex trial with the sandbox approval granted (interactive Codex, or `--sandbox danger-full-access` in a disposable copy) to see the catch-and-fix loop there.
