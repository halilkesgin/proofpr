#!/usr/bin/env bash
# One-time GitHub setup for the PRWitness repository. Safe to re-run.
#
#   scripts/github-setup.sh <owner/repo> [--apply]
#
# Without --apply it only prints what it would do. Needs the GitHub CLI (`gh auth login`).
#
# It configures:
#   - repository settings: squash merge only, PR title as commit message, delete merged branches,
#     private vulnerability reporting, Discussions
#   - a ruleset on main: pull request required, CI checks required, no force pushes or deletion
#   - labels and milestones
#   - one issue per open roadmap item (docs/roadmap.md), skipped if an issue with that title exists
set -euo pipefail

REPO="${1:?usage: $0 <owner/repo> [--apply]}"
APPLY="${2:-}"
ROOT="$(cd "$(dirname "$0")/.." && pwd)"

run() {
  if [ "$APPLY" = "--apply" ]; then
    "$@" >/dev/null && echo "  ok: $(cut -c1-100 <<<"$*")"
  else
    printf 'would run:'; printf ' %q' "$@"; printf '\n'
  fi
}

command -v gh >/dev/null || { echo "install the GitHub CLI first: https://cli.github.com" >&2; exit 1; }
gh repo view "$REPO" >/dev/null || { echo "repository $REPO not found or no access" >&2; exit 1; }

echo "== repository settings"
run gh api -X PATCH "repos/$REPO" \
  -F allow_squash_merge=true -F allow_merge_commit=false -F allow_rebase_merge=false \
  -f squash_merge_commit_title=PR_TITLE -f squash_merge_commit_message=PR_BODY \
  -F delete_branch_on_merge=true -F allow_auto_merge=true -F has_discussions=true
run gh api -X PUT "repos/$REPO/private-vulnerability-reporting"

echo "== ruleset: protect main"
RULESET=$(cat <<'JSON'
{
  "name": "main",
  "target": "branch",
  "enforcement": "active",
  "conditions": { "ref_name": { "include": ["~DEFAULT_BRANCH"], "exclude": [] } },
  "rules": [
    { "type": "deletion" },
    { "type": "non_fast_forward" },
    { "type": "required_linear_history" },
    { "type": "pull_request", "parameters": {
        "required_approving_review_count": 0,
        "dismiss_stale_reviews_on_push": true,
        "require_code_owner_review": false,
        "require_last_push_approval": false,
        "required_review_thread_resolution": true,
        "allowed_merge_methods": ["squash"] } },
    { "type": "required_status_checks", "parameters": {
        "strict_required_status_checks_policy": true,
        "required_status_checks": [
          { "context": "check (node 22)" },
          { "context": "check (node 24)" },
          { "context": "e2e" } ] } }
  ]
}
JSON
)
existing=$(gh api "repos/$REPO/rulesets" --jq '.[] | select(.name=="main") | .id' 2>/dev/null || true)
if [ -n "$existing" ]; then
  run gh api -X PUT "repos/$REPO/rulesets/$existing" --input - <<<"$RULESET"
else
  run gh api -X POST "repos/$REPO/rulesets" --input - <<<"$RULESET"
fi

echo "== labels"
label() { run gh label create "$1" --repo "$REPO" --color "$2" --description "$3" --force; }
label "type:bug"         d73a4a "Something is wrong"
label "type:feature"     a2eeef "New capability"
label "type:task"        c5def5 "Planned roadmap work"
label "type:docs"        0075ca "Documentation"
label "type:chore"       ededed "Tooling, dependencies, CI"
label "needs-triage"     fbca04 "Not yet reviewed by a maintainer"
label "good first issue" 7057ff "Good for newcomers"
label "help wanted"      008672 "Extra attention is welcome"
for area in cli impact runner probes analysis intent report skills ci examples; do
  label "area:$area" bfd4f2 "Touches $area"
done

echo "== milestones"
milestone() {
  local title="$1" due="$2" desc="$3"
  if gh api "repos/$REPO/milestones?state=all&per_page=100" --jq '.[].title' | grep -qx "$title"; then
    echo "milestone exists: $title"
  else
    run gh api -X POST "repos/$REPO/milestones" -f title="$title" -f due_on="$due" -f description="$desc"
  fi
}
milestone "MVP"  "2027-02-21T23:59:59Z" "First public release: npx prwitness on Next.js + Postgres"
milestone "V1"   "2027-04-30T23:59:59Z" "Teams: GitHub Action, risk tiers, policy, provenance"
milestone "V2"   "2027-08-31T23:59:59Z" "More frameworks, OpenTelemetry, evaluation mode"

echo "== issues from docs/roadmap.md (open items only)"
existing_titles=$(gh issue list --repo "$REPO" --state all --limit 1000 --json title --jq '.[].title' || true)
milestone_for=""
while IFS= read -r line; do
  case "$line" in
    "## Week"*|"## Launch"*) milestone_for="MVP" ;;
    "## V1"*) milestone_for="V1" ;;
    "## V2"*) milestone_for="V2" ;;
    "## "*) milestone_for="" ;;
  esac
  [[ "$line" =~ ^-\ \[\ \]\ (.+)$ ]] || continue
  [ -n "$milestone_for" ] || continue
  body="${BASH_REMATCH[1]}"
  title="$(sed -E 's/[`*]//g; s/\[([^]]*)\]\([^)]*\)/\1/g; s/\.$//' <<<"$body" | cut -c1-90)"
  if grep -qxF "$title" <<<"$existing_titles"; then
    echo "issue exists: $title"
    continue
  fi
  run gh issue create --repo "$REPO" --title "$title" --label "type:task" --milestone "$milestone_for" \
    --body "From [docs/roadmap.md](../blob/main/docs/roadmap.md):

$body"
done < "$ROOT/docs/roadmap.md"

[ "$APPLY" = "--apply" ] && echo "done." || echo "dry run. Re-run with --apply to make these changes."
