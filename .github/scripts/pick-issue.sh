#!/usr/bin/env bash
# Picks the next issue for a harness run and the model to work it with. See docs/HARNESS.md.
#
# harness.yml fetches this file from main when each run starts, rather than running the copy in
# the commit that queued the run. A run can wait in the queue for hours, and this way changes to
# how the queue is ordered apply to runs already waiting.
#
# Needs GH_TOKEN, GH_REPO, GITHUB_OUTPUT and GITHUB_ENV. Writes number, branch and model to
# GITHUB_OUTPUT, and nothing if no issue is ready. Also says which issue it picked in the run's
# summary (GITHUB_STEP_SUMMARY), because the run's name can't: it's set before the issue is picked.
set -euo pipefail
summary=${GITHUB_STEP_SUMMARY:-/dev/null}

# The queue: priority:high issues first, then unlabeled ones, then priority:low ones, each
# oldest first. Relabeling an issue reorders the queue for the next run. An issue still labeled
# planning is skipped, even with harness:ready: the plan isn't finished.
#
# Only issues written by someone with write access are worked. Anyone can open an issue on a
# public repository, so one written by someone else is set aside.
number=
for n in $(gh issue list --state open --label "harness:ready" --limit 100 \
  --json number,labels,createdAt --jq '
    map(select([.labels[].name] | index("planning") | not))
    | sort_by(([.labels[].name] | if index("priority:high") then 0
      elif index("priority:low") then 2 else 1 end), .createdAt) | .[].number'); do
  trust=$(gh api "repos/$GH_REPO/issues/$n" --jq .author_association)
  case "$trust" in
    OWNER|MEMBER|COLLABORATOR) number=$n; break ;;
  esac
  echo "#$n was written by someone without write access ($trust). Setting it aside."
  gh issue edit "$n" --remove-label "harness:ready" --add-label "harness:blocked"
  gh issue comment "$n" --body "The harness only works issues written by someone with write access to this repository."
done
if [ -z "$number" ]; then
  echo "No issues are labeled harness:ready."
  echo "No issue was ready, so this run did nothing." >> "$summary"
  exit 0
fi
echo "number=$number" >> "$GITHUB_OUTPUT"
echo "branch=harness/issue-$number" >> "$GITHUB_OUTPUT"

# Every issue gets Opus unless a model: label picks another: model:sonnet for Sonnet, or
# model:fable for Fable. If there's more than one, Fable wins, then Opus.
# claude.yml (@claude comments) names the default Opus too: change both together.
labels=$(gh issue view "$number" --json labels --jq '[.labels[].name] | join(",")')
case ",$labels," in
  *,model:fable,*) model=claude-fable-5-2 ;;
  *,model:opus,*) model=claude-opus-5-6 ;;
  *,model:sonnet,*) model=claude-sonnet-5-6 ;;
  *) model=claude-opus-5-6 ;;
esac
echo "Using $model for #$number ($labels)."
echo "model=$model" >> "$GITHUB_OUTPUT"
echo "CLAUDE_BRANCH=harness/issue-$number" >> "$GITHUB_ENV"

title=$(gh issue view "$number" --json title --jq .title)
{
  echo "## Worked on #$number: $title"
  echo
  echo "[Open the issue](https://github.com/$GH_REPO/issues/$number). Model: $model."
} >> "$summary"
