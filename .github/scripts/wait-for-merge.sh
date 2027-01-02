#!/usr/bin/env bash
# Waits for a build's pull request to merge, up to 20 minutes, or until it can't by itself.
# harness.yml fetches it from main. Writes conflict=true to GITHUB_OUTPUT if the pull request
# conflicts with main, which happens when another build changed the same lines first.
#
# Needs GH_TOKEN, GH_REPO, GITHUB_OUTPUT, NUMBER (the issue) and BRANCH.
set -euo pipefail

pr=$(gh pr list --state open --base main --head "$BRANCH" --json number --jq '.[0].number // empty')
if [ -z "$pr" ]; then
  echo "No open pull request from $BRANCH."
  exit 0
fi
if gh issue view "$NUMBER" --json labels --jq '[.labels[].name] | index("no-automerge") != null' | grep -qx true; then
  echo "#$NUMBER is labeled no-automerge: #$pr waits for a person, so this run doesn't wait for it."
  exit 0
fi
# Checks take a few minutes; harness-automerge.yml merges about a minute after.
for _ in $(seq 1 40); do
  sleep "${PAUSE:-30}"
  read -r state mergeable draft < <(gh pr view "$pr" --json state,mergeable,isDraft \
    --jq '"\(.state) \(.mergeable) \(.isDraft)"')
  if [ "$state" != "OPEN" ]; then
    echo "#$pr is $state."
    exit 0
  fi
  if [ "$draft" = "true" ]; then
    echo "#$pr is a draft, so it won't merge by itself."
    exit 0
  fi
  if [ "$mergeable" = "CONFLICTING" ]; then
    echo "#$pr conflicts with main."
    echo "conflict=true" >> "$GITHUB_OUTPUT"
    exit 0
  fi
  failed=$(gh pr view "$pr" --json statusCheckRollup --jq \
    '[.statusCheckRollup[] | select(.conclusion == "FAILURE" or .conclusion == "CANCELLED" or .conclusion == "TIMED_OUT" or .state == "FAILURE" or .state == "ERROR")] | length')
  if [ "$failed" != "0" ]; then
    echo "#$pr has failed checks, so it won't merge by itself."
    exit 0
  fi
done
echo "#$pr didn't merge within 20 minutes. Moving on."
