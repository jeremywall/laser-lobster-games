#!/usr/bin/env bash
# Pushes work a harness run couldn't push itself, from the bundle leftover-work.sh made, and says
# where it is on the issue. See "When a session ends early" in docs/HARNESS.md.
#
# It goes on the issue's branch, where the next run continues from it. If the branch has an open
# pull request, or has commits this work doesn't, it goes on a branch of its own instead: pushing
# unchecked work to a pull request would stop the finished part from merging.
#
# Only moves commits. It never runs anything from them, because its token can write to the
# repository. Needs GH_TOKEN, GH_REPO, NUMBER, BRANCH, BUNDLE, RUN_ID and RUN_URL, and a checkout
# with full history whose origin accepts pushes.
set -euo pipefail

git fetch -q "$BUNDLE" HEAD
saved=$(git rev-parse FETCH_HEAD)
target=$BRANCH
note="Adding \`harness:ready\` again continues from it."

pr=$(gh pr list --state open --head "$BRANCH" --json number --jq '.[0].number // empty')
tip=$(git ls-remote origin "refs/heads/$BRANCH" | cut -f1)
if [ -n "$pr" ] || { [ -n "$tip" ] && ! git merge-base --is-ancestor "$tip" "$saved" 2>/dev/null; }; then
  target="$BRANCH-saved-$RUN_ID"
  why="has other commits"
  [ -z "$pr" ] || why="has pull request #$pr open"
  note="It's on a branch of its own because \`$BRANCH\` $why, so a new run won't continue from it by itself."
fi

if git push -q origin "$saved:refs/heads/$target"; then
  gh issue comment "$NUMBER" --body "Saved the work this run hadn't pushed to \`$target\`, up to ${saved:0:7}. It may be unfinished, and checks may not pass. $note"
else
  gh issue comment "$NUMBER" --body "This run left work that couldn't be pushed. It's kept for 14 days as the \`unpushed-work\` file at the bottom of [the run's page]($RUN_URL). To get it back, unzip it and run \`git fetch unpushed.bundle HEAD\` in a clone of this repository."
  exit 1
fi
