#!/usr/bin/env bash
# Starts builds of the issues that come first, until MAX_BUILDS are on or no other can start.
# harness-next.yml runs it, one at a time. See "The pool" in docs/HARNESS.md.
#
# Needs GH_TOKEN (actions: write, issues: write) and GH_REPO.
set -euo pipefail
# So a failed look at GitHub stops this, and never reads as "nothing is being built".
shopt -s inherit_errexit
here=$(cd "$(dirname "$0")" && pwd)
summary=${GITHUB_STEP_SUMMARY:-/dev/null}
pause=${PAUSE:-5}
# How many issues are built at once. Each one draws on the same Claude usage limits.
max=${MAX_BUILDS:-2}
say() { echo "$1"; echo "$1" >> "$summary"; }

# The runs of a workflow that haven't finished, newest first, each with the issue in its name ("#12 Title"), or 0.
unfinished() {
  gh api "repos/$GH_REPO/actions/workflows/$1/runs?per_page=50" \
    --jq '.workflow_runs[] | select(.status != "completed") | "\(.id) \((.display_title | capture("^#(?<n>[0-9]+)( |$)").n) // 0)"'
}

# The issues being built. A build is on until its work job is over. After that only its last job
# is left, which starts this. A run with no jobs yet has only just been started, so it counts.
building() {
  local runs run issue over
  runs=$(unfinished harness.yml)
  while read -r run issue; do
    [ -n "$run" ] || continue
    over=$(gh api "repos/$GH_REPO/actions/runs/$run/jobs" \
      --jq 'any(.jobs[]; .name == "work" and .status == "completed")' < /dev/null)
    if [ "$over" != "true" ]; then echo "$issue"; fi
  done <<< "$runs"
}

on=$(building)
if [ "$(wc -w <<< "$on")" -ge "$max" ]; then
  say "$max issues are being built already. The next one is picked when one of them is done."
  exit 0
fi

# After a merge, let harness-automerge.yml close the issue and release-pr.yml update the release
# pull request first. Two quiet looks in a row, because the one starts the other. If they take
# longer than 3 minutes, carry on without them.
quiet=0
for _ in $(seq 1 36); do
  if [ -z "$(unfinished harness-automerge.yml)$(unfinished release-pr.yml)" ]; then
    quiet=$((quiet + 1))
    [ "$quiet" -ge 2 ] && break
  else
    quiet=0
  fi
  sleep "$pause"
done

while true; do
  on=$(building)
  if [ "$(wc -w <<< "$on")" -ge "$max" ]; then exit 0; fi

  picked=$(mktemp)
  PICK_ONLY=1 BUILDING=$on GITHUB_OUTPUT=$picked bash "$here/pick-issue.sh"
  number=$(sed -n 's/^number=//p' "$picked")
  if [ -z "$number" ]; then
    say "No other issue can start now."
    exit 0
  fi
  title=$(gh issue view "$number" --json title --jq .title)
  gh workflow run harness.yml --ref main -f issue="$number" -f title="$title"
  say "Started a build of #$number: $title"

  # Wait until GitHub lists the new run, so what's picked next, here or in the next look, allows for it.
  listed=
  for _ in $(seq 1 12); do
    sleep "$pause"
    on=$(building)
    if grep -qx "$number" <<< "$on"; then listed=true; break; fi
  done
  if [ -z "$listed" ]; then
    echo "GitHub hasn't listed the new run after a minute, so nothing else is started now."
    exit 0
  fi
done
