#!/usr/bin/env bash
# Starts a build of the issue that comes first, if nothing is being built. harness-next.yml runs
# it, one at a time. See "The pool" in docs/HARNESS.md.
#
# Needs GH_TOKEN (actions: write, issues: write) and GH_REPO.
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
summary=${GITHUB_STEP_SUMMARY:-/dev/null}
pause=${PAUSE:-5}
say() { echo "$1"; echo "$1" >> "$summary"; }

# The runs of a workflow that haven't finished, newest first.
unfinished() {
  gh api "repos/$GH_REPO/actions/workflows/$1/runs?per_page=50" \
    --jq '.workflow_runs[] | select(.status != "completed") | .id'
}

# A build is on until its work job is over. After that only its last job is left, which starts
# this. A run with no jobs yet has only just been started, so it counts.
building() {
  local run over
  for run in $(unfinished harness.yml); do
    over=$(gh api "repos/$GH_REPO/actions/runs/$run/jobs" \
      --jq 'any(.jobs[]; .name == "work" and .status == "completed")')
    if [ "$over" != "true" ]; then echo "$run"; return; fi
  done
}

run=$(building)
if [ -n "$run" ]; then
  say "Something is being built already (https://github.com/$GH_REPO/actions/runs/$run). The next issue is picked when it's done."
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

picked=$(mktemp)
PICK_ONLY=1 GITHUB_OUTPUT=$picked bash "$here/pick-issue.sh"
number=$(sed -n 's/^number=//p' "$picked")
if [ -z "$number" ]; then
  say "No issue is ready, so there's nothing to build."
  exit 0
fi
title=$(gh issue view "$number" --json title --jq .title)

before=$(gh api "repos/$GH_REPO/actions/workflows/harness.yml/runs?per_page=1" --jq '.workflow_runs[0].id // 0')
gh workflow run harness.yml --ref main -f issue="$number" -f title="$title"
say "Started a build of #$number: $title"

# Wait until GitHub lists the new run, so the next look sees that something is being built.
for _ in $(seq 1 12); do
  sleep "$pause"
  after=$(gh api "repos/$GH_REPO/actions/workflows/harness.yml/runs?per_page=1" --jq '.workflow_runs[0].id // 0')
  [ "$after" != "$before" ] && exit 0
done
echo "GitHub hasn't listed the new run after a minute."
