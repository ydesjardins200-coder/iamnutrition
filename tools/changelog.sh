#!/usr/bin/env bash
# Regenerates docs/CHANGELOG.md from the pull requests merged into main (needs the GitHub CLI, logged in).
# Run from the repository root, in a PR of its own: tools/changelog.sh
set -euo pipefail
repo="ydesjardins200-coder/iamnutrition"
tmp="$(mktemp)"
page=1
while :; do
  chunk="$(gh api "repos/$repo/pulls?state=closed&base=main&per_page=100&page=$page" \
    --jq '.[] | select(.merged_at) | "\(.merged_at[0:10])\t\(.number)\t\(.title)"')"
  [ -z "$chunk" ] && break
  printf '%s\n' "$chunk" >> "$tmp"
  page=$((page + 1))
done
total="$(wc -l < "$tmp" | tr -d ' ')"
{
  echo "# Changelog"
  echo
  echo "Every pull request merged into \`main\`, newest first. \`main\` is production: a line here was deployed that day."
  echo
  echo "This file is regenerated from GitHub by \`tools/changelog.sh\`, on its own, when a milestone closes. Do not edit it"
  echo "in a feature PR: two assistants adding a line at the top would conflict every time. The up-to-date list is always"
  echo "the merged pull requests on GitHub."
  echo
  echo "Last regenerated: $(date +%F), $total pull requests."
  sort -t "$(printf '\t')" -k2,2nr "$tmp" | awk -F '\t' '
    { m = substr($1, 1, 7); if (m != cur) { cur = m; printf "\n## %s\n\n", m } printf "- %s · #%s · %s\n", $1, $2, $3 }'
} > docs/CHANGELOG.md
rm -f "$tmp"
echo "docs/CHANGELOG.md: $total pull requests"
