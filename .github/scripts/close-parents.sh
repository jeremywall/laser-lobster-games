#!/usr/bin/env bash
# Closes a parent issue once all its sub-issues are closed. See docs/HARNESS.md ("Split big
# plans into stages").
#
# Usage: close-parents.sh <issue number>...
# Give the numbers of issues that just closed. For each, if it has a parent that is open, was
# written by someone with write access, and now has every sub-issue closed, the parent is closed
# as completed with a comment listing its stages, and its planning and harness: labels are
# removed. Then the same check runs for that parent's own parent, in case plans nest.
#
# harness-automerge.yml and harness-parents.yml fetch this file from main and run it.
# Needs GH_TOKEN and GH_REPO (owner/name).
set -euo pipefail

owner=${GH_REPO%/*}
name=${GH_REPO#*/}

# One issue's parent: its number, state, author's access, labels and sub-issues.
query='query($owner: String!, $name: String!, $number: Int!) {
  repository(owner: $owner, name: $name) {
    issue(number: $number) {
      parent {
        number
        state
        authorAssociation
        repository { nameWithOwner }
        labels(first: 50) { nodes { name } }
        subIssuesSummary { total completed }
        subIssues(first: 100) { nodes { number state } }
      }
    }
  }
}'

check() {
  local number=$1 line p state trust repo total completed stages labels
  # One tab-separated line, or nothing when the issue has no parent.
  line=$(gh api graphql -f query="$query" -f owner="$owner" -f name="$name" -F number="$number" \
    --jq '.data.repository.issue.parent // empty | [
      .number, .state, .authorAssociation, .repository.nameWithOwner,
      .subIssuesSummary.total, .subIssuesSummary.completed,
      ([.subIssues.nodes[] | "#\(.number)"] | join(", ")),
      ([.labels.nodes[].name | select(. == "planning" or startswith("harness:"))] | join(","))
    ] | map(tostring) | join("\t")')
  if [ -z "$line" ]; then
    echo "#$number has no parent issue."
    return
  fi
  IFS=$'\t' read -r p state trust repo total completed stages labels <<<"$line"

  if [ "$repo" != "$GH_REPO" ]; then
    echo "#$number's parent is in $repo, not here. Leaving it."
    return
  fi
  if [ "$state" != "OPEN" ]; then
    echo "#$number's parent #$p is already closed."
    return
  fi
  case "$trust" in
    OWNER|MEMBER|COLLABORATOR) ;;
    *) echo "#$p was written by someone without write access ($trust). Leaving it."; return ;;
  esac
  if [ "$completed" -lt "$total" ]; then
    echo "#$p has $completed of $total sub-issues closed. Leaving it open."
    return
  fi

  if [ -n "$labels" ]; then
    gh issue edit "$p" --remove-label "$labels"
    echo "#$p: removed $labels"
  fi
  gh issue close "$p" --reason completed --comment "All its stages are done: $stages."
  echo "#$p: closed (all $total sub-issues closed)"

  # The parent may itself be a stage of a bigger plan.
  check "$p"
}

for number in "$@"; do
  check "$number"
done
