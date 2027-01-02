#!/usr/bin/env bash
# Picks which ready issue comes first, and the model to work it with. See docs/HARNESS.md.
#
# It's run twice for each build:
#   next-issue.sh, with PICK_ONLY=1    to choose the issue. Writes number to GITHUB_OUTPUT.
#                                      BUILDING lists the issues being built now (0 for one it can't tell).
#   harness.yml, with ISSUE=<number>   when that build starts, to check the issue is still ready.
#                                      Writes number, branch and model to GITHUB_OUTPUT.
# Either way it writes nothing if no issue can start. Without ISSUE it looks at all of them.
#
# Needs GH_TOKEN, GH_REPO and GITHUB_OUTPUT, and GITHUB_ENV without PICK_ONLY.
set -euo pipefail
shopt -s inherit_errexit
summary=${GITHUB_STEP_SUMMARY:-/dev/null}
note() { echo "$1"; echo "- $1" >> "$summary"; }

# The games being built now, from their issues' game: labels. An issue without one could change
# anything, so it builds alone.
busy=" "
building=" "
for n in ${BUILDING:-}; do
  building="$building$n "
  games=
  if [ "$n" != 0 ]; then
    games=$(gh issue view "$n" --json labels --jq '[.labels[].name | select(startswith("game:"))] | join(" ")')
  fi
  if [ -z "$games" ]; then
    note "#$n has no game: label, so it builds alone. The next issue is picked when it's done."
    exit 0
  fi
  busy="$busy$games "
done

# The order: priority:high issues first, then unlabeled ones, then priority:low ones, each oldest
# first. It goes by the labels as they are now. An issue still labeled planning is skipped, even
# with harness:ready: the plan isn't finished.
#
# Only issues written by someone with write access are worked. Anyone can open an issue on a
# public repository, so one written by someone else is set aside.
ready=$(gh issue list --state open --label "harness:ready" --limit 100 \
  --json number,labels,createdAt --jq '
    map(select([.labels[].name] | index("planning") | not))
    | map(select(env.ISSUE == null or env.ISSUE == "" or .number == (env.ISSUE | tonumber)))
    | sort_by(([.labels[].name] | if index("priority:high") then 0
      elif index("priority:low") then 2 else 1 end), .createdAt) | .[]
    | "\(.number) \([.labels[].name | select(startswith("game:"))] | join(" "))"')
number=
while read -r n games <&3; do
  [ -n "$n" ] || continue
  # Its build has started but hasn't taken the label off yet.
  case "$building" in *" $n "*) continue ;; esac
  trust=$(gh api "repos/$GH_REPO/issues/$n" --jq .author_association)
  case "$trust" in
    OWNER|MEMBER|COLLABORATOR) ;;
    *)
      echo "#$n was written by someone without write access ($trust). Setting it aside."
      gh issue edit "$n" --remove-label "harness:ready" --add-label "harness:blocked"
      gh issue comment "$n" --body "The harness only works issues written by someone with write access to this repository."
      continue ;;
  esac
  # "Blocked by" on the issue's page, such as an earlier stage of the same game.
  waits=$(gh api "repos/$GH_REPO/issues/$n/dependencies/blocked_by?per_page=100" \
    --jq '[.[] | select(.state == "open") | "#\(.number)"] | join(", ")')
  if [ -n "$waits" ]; then
    note "#$n waits for $waits to close."
    continue
  fi
  if [ -n "${BUILDING:-}" ]; then
    if [ -z "$games" ]; then
      # Nothing behind it starts either, or it might never get its turn.
      note "#$n comes next and has no game: label, so it starts when nothing else is being built."
      break
    fi
    clash=
    for game in $games; do
      case "$busy" in *" $game "*) clash=$game ;; esac
    done
    if [ -n "$clash" ]; then
      note "#$n waits: $clash is being built."
      continue
    fi
  fi
  number=$n
  break
done 3<<< "$ready"
if [ -z "$number" ]; then
  message="No other issue can start now."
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
