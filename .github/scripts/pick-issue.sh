#!/usr/bin/env bash
# Picks which ready issue comes first, and the model to work it with. See docs/HARNESS.md.
#
# It's run twice for each build:
#   next-issue.sh, with PICK_ONLY=1    to choose the issue. Writes number to GITHUB_OUTPUT.
#   harness.yml, with ISSUE=<number>   when that build starts, to check the issue is still ready.
#                                      Writes number, branch and model to GITHUB_OUTPUT.
# Either way it writes nothing if no issue is ready. Without ISSUE it looks at all of them.
#
# Needs GH_TOKEN, GH_REPO and GITHUB_OUTPUT, and GITHUB_ENV without PICK_ONLY.
set -euo pipefail
summary=${GITHUB_STEP_SUMMARY:-/dev/null}

# The order: priority:high issues first, then unlabeled ones, then priority:low ones, each oldest
# first. It goes by the labels as they are now. An issue still labeled planning is skipped, even
# with harness:ready: the plan isn't finished.
#
# Only issues written by someone with write access are worked. Anyone can open an issue on a
# public repository, so one written by someone else is set aside.
number=
for n in $(gh issue list --state open --label "harness:ready" --limit 100 \
  --json number,labels,createdAt --jq '
    map(select([.labels[].name] | index("planning") | not))
    | map(select(env.ISSUE == null or env.ISSUE == "" or .number == (env.ISSUE | tonumber)))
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
  message="No issue is ready, so there's nothing to work."
  if [ -n "${ISSUE:-}" ]; then message="#$ISSUE isn't ready any more, so this build did nothing."; fi
  echo "$message"
  if [ -z "${PICK_ONLY:-}" ]; then echo "$message" >> "$summary"; fi
  exit 0
fi
echo "number=$number" >> "$GITHUB_OUTPUT"
if [ -n "${PICK_ONLY:-}" ]; then exit 0; fi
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
