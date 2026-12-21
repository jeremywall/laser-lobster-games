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
# Right after an issue closes, GitHub can still list it as open under its parent for a moment, so
# the issues given here, and the parents this closes, always count as closed.
#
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
        subIssues(first: 100) { nodes { number state } }
      }
    }
  }
}'

# The issues known to be closed, whatever GitHub's list says yet.
closed=" $* "

check() {
  local number=$1 line p state trust repo open stages labels n still=""
  # One tab-separated line, or nothing when the issue has no parent.
  line=$(gh api graphql -f query="$query" -f owner="$owner" -f name="$name" -F number="$number" \
    --jq '.data.repository.issue.parent // empty | [
      .number, .state, .authorAssociation, .repository.nameWithOwner,
      ([.subIssues.nodes[] | select(.state == "OPEN") | .number | tostring] | join(" ") | if . == "" then "none" else . end),
      ([.subIssues.nodes[] | "#\(.number)"] | join(", ")),
      ([.labels.nodes[].name | select(. == "planning" or startswith("harness:"))] | join(","))
    ] | map(tostring) | join("\t")')
  if [ -z "$line" ]; then
    echo "#$number has no parent issue."
    return
  fi
  IFS=$'\t' read -r p state trust repo open stages labels <<<"$line"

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
  # "none" keeps the field from being empty: read would skip it, as tabs count as white space.
  for n in $open; do
    if [ "$n" != "none" ] && [[ "$closed" != *" $n "* ]]; then still+=" #$n"; fi
  done
  if [ -n "$still" ]; then
    echo "#$p still has open sub-issues:$still. Leaving it open."
    return
  fi

  if [ -n "$labels" ]; then
    gh issue edit "$p" --remove-label "$labels"
    echo "#$p: removed $labels"
  fi
  gh issue close "$p" --reason completed --comment "All its stages are done: $stages."
  echo "#$p: closed (all its sub-issues are closed)"
  closed+="$p "

  # The parent may itself be a stage of a bigger plan.
  check "$p"
}

for number in "$@"; do
  check "$number"
done
