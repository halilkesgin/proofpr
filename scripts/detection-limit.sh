#!/usr/bin/env bash
# Detection limit: plant server delays of a few ms in one flow and count how often `verify` flags them.
# 0 means no change at all (an empty commit): it measures the false-positive rate.
#
#   scripts/detection-limit.sh [repeats] [delays...]     (defaults: 5 repeats; 0 5 10 20 ms)
#
# Needs the CLI built and Postgres with pg_stat_statements on localhost:54329 (npm run db:start).
# Prints a Markdown table; raw lines go to stderr.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
REPO="$ROOT/.dev/detection-limit"
CLI="node $ROOT/packages/prwitness/dist/cli.js"
REPEATS="${1:-5}"
shift || true
DELAYS=("${@:-0 5 10 20}")
# shellcheck disable=SC2206
DELAYS=(${DELAYS[*]})
ROUNDS="${PRWITNESS_ROUNDS:-15}"

"$ROOT/scripts/example-repo.sh" "$REPO" >/dev/null
cd "$REPO"
export GIT_AUTHOR_NAME="PRWitness example" GIT_AUTHOR_EMAIL="example@localhost"
export GIT_COMMITTER_NAME="$GIT_AUTHOR_NAME" GIT_COMMITTER_EMAIL="$GIT_AUTHOR_EMAIL"

for ms in "${DELAYS[@]}"; do
  git checkout -q -b "delay-$ms" main
  if [ "$ms" = 0 ]; then # control: same code as main, so anything flagged is a false positive
    git commit -q --allow-empty -m "no change"
    git checkout -q main
    continue
  fi
  # The first statement of getEvent, so only the event-detail flow is affected.
  perl -0pi -e "s/(export async function getEvent\\(id: number\\): Promise<EventRow \\| null> \\{\\n)/\$1  await new Promise((r) => setTimeout(r, $ms));\\n/" lib/events.ts
  grep -q "setTimeout(r, $ms)" lib/events.ts || { echo "could not plant the delay" >&2; exit 1; }
  git commit -qam "delay $ms ms"
  git checkout -q main
done

echo "| Planted delay | Flagged | Measured Δ ready_ms (median of runs) |"
echo "|---:|---:|---:|"
for ms in "${DELAYS[@]}"; do
  flagged=0
  deltas=()
  for ((i = 1; i <= REPEATS; i++)); do
    out="$($CLI verify --head "delay-$ms" --flows event-detail --rounds "$ROUNDS" --format json 2>/dev/null || true)"
    line="$(node -e '
      const r = JSON.parse(require("fs").readFileSync(0, "utf8"));
      const f = r.findings.find((x) => x.metric === "ready_ms");
      console.log([f && f.changed ? 1 : 0, f && f.delta !== undefined ? f.delta.toFixed(1) : "nan", f && f.band !== undefined ? f.band.toFixed(1) : "nan"].join(" "));
    ' <<<"$out")"
    read -r hit delta band <<<"$line"
    echo "delay=$ms run=$i flagged=$hit delta=$delta band=$band" >&2
    flagged=$((flagged + hit))
    deltas+=("$delta")
  done
  median="$(printf '%s\n' "${deltas[@]}" | sort -g | awk '{ a[NR] = $1 } END { print (NR % 2 ? a[(NR + 1) / 2] : (a[NR / 2] + a[NR / 2 + 1]) / 2) }')"
  echo "| ${ms} ms | ${flagged}/${REPEATS} | ${median} ms |"
done
