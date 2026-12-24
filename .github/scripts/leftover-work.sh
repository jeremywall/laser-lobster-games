#!/usr/bin/env bash
# Looks for work a harness run's Claude session left without a pull request. See "When a session
# ends early" in docs/HARNESS.md. harness.yml fetches this file from main and runs it twice:
#
#   leftover-work.sh check   after Claude's session. Writes finish=true if a finishing session
#                            should push what's left and open the pull request.
#   leftover-work.sh pack    after that. Commits anything uncommitted, puts work that isn't on
#                            GitHub in $BUNDLE and writes unsaved=true, for the save job to push.
#
# Needs GH_TOKEN, GH_REPO, BRANCH, RESULT (the session's structured output, may be empty) and
# GITHUB_OUTPUT, plus BUNDLE for pack. It only reads from GitHub.
set -euo pipefail
mode=$1
# Claude's token is still in the origin URL, and by now it has expired or been revoked. The
# repository is public, so read from its plain address instead.
url=${REPO_URL:-https://github.com/$GH_REPO.git}
export GIT_TERMINAL_PROMPT=0

RESULT=${RESULT:-'{}'}
outcome=$(jq -r '.outcome // empty' <<<"$RESULT")
pr=$(gh pr list --state open --head "$BRANCH" --json number --jq '.[0].number // empty')

if [ "$outcome" = "blocked" ]; then
  echo "Claude stopped to ask questions, so there's no work to keep."
  exit 0
fi
if [ "$outcome" = "done" ] && [ -n "$pr" ]; then
  echo "Done, with pull request #$pr open."
  exit 0
fi

git fetch -q "$url" "+refs/heads/main:refs/remotes/origin/main"
tip=$(git ls-remote "$url" "refs/heads/$BRANCH" | cut -f1)
head=$(git rev-parse HEAD)
ahead=$(git rev-list --count refs/remotes/origin/main..HEAD)
dirty=$(git status --porcelain)

unpushed=
if [ -n "$dirty" ]; then
  unpushed=true
elif [ "$ahead" -gt 0 ] && [ "$head" != "$tip" ]; then
  # The branch on GitHub can also be ahead of this one, which leaves nothing to push.
  if [ -z "$tip" ] || ! git merge-base --is-ancestor HEAD "$tip" 2>/dev/null; then
    unpushed=true
  fi
fi
echo "Outcome: ${outcome:-none}. Pull request: ${pr:-none}. Commits not on main: $ahead. Unpushed work: ${unpushed:-none}."

case "$mode" in
  check)
    if [ -n "$unpushed" ] || { [ -z "$pr" ] && [ "$ahead" -gt 0 ]; }; then
      echo "finish=true" >> "$GITHUB_OUTPUT"
    fi
    ;;
  pack)
    [ -n "$unpushed" ] || exit 0
    if [ -n "$dirty" ]; then
      git add -A
      git -c core.hooksPath=/dev/null -c commit.gpgsign=false \
        -c user.name="github-actions[bot]" \
        -c user.email="41898282+github-actions[bot]@users.noreply.github.com" \
        commit -q -m "WIP: uncommitted work saved when the harness run ended"
    fi
    git bundle create "$BUNDLE" HEAD ^refs/remotes/origin/main
    echo "unsaved=true" >> "$GITHUB_OUTPUT"
    ;;
  *)
    echo "Unknown mode: $mode" >&2
    exit 1
    ;;
esac
