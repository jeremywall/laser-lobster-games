#!/usr/bin/env bash
# Prints, as Markdown, what goes out in a release: the platform and game versions that change,
# and every pull request merged between two commits, newest first.
# Used by release-pr.yml and release-tag.yml. See docs/HARNESS.md.
#
#   release-notes.sh <base> <head>
#
# Needs full git history (checkout with fetch-depth: 0), node, and GH_TOKEN for pull request titles.
set -euo pipefail

base=$1
head=$2

version_at() { # <commit> <package.json path>
  git show "$1:$2" 2>/dev/null | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{try{process.stdout.write(JSON.parse(s).version??"")}catch{}})' || true
}

echo "## Versions"
echo
changed=0
old=$(version_at "$base" package.json)
new=$(version_at "$head" package.json)
if [ "$old" != "$new" ]; then
  echo "- **Platform:** ${old:-none} → ${new:-none}"
  changed=1
fi
for pkg in $(git ls-tree -r --name-only "$head" -- games | grep -E '^games/[^/]+/package\.json$' || true); do
  game=$(basename "$(dirname "$pkg")")
  old=$(version_at "$base" "$pkg")
  new=$(version_at "$head" "$pkg")
  if [ -z "$old" ]; then
    echo "- **$game:** new, ${new:-no version}"
    changed=1
  elif [ "$old" != "$new" ]; then
    echo "- **$game:** $old → $new"
    changed=1
  fi
done
[ "$changed" = 0 ] && echo "No version changes."

echo
echo "## Changes"
echo
# Pull request numbers from merge commits ("Merge pull request #12 from …") and squash or
# rebase merges ("Title (#12)"), newest first, each once.
numbers=$(git log --format=%s "$base..$head" \
  | sed -nE 's/^Merge pull request #([0-9]+) .*/\1/p; s/.*\(#([0-9]+)\)$/\1/p' \
  | awk '!seen[$0]++')
if [ -z "$numbers" ]; then
  echo "No merged pull requests."
  exit 0
fi
for n in $numbers; do
  title=$(gh pr view "$n" --json title --jq .title 2>/dev/null || echo "")
  echo "- #$n ${title}"
done
