#!/bin/bash
set -euo pipefail

# Create or update the branch rulesets in .github/rulesets/*.json on the GitHub repo (matched by name), so protection
# is reviewed in git and re-applied from it. Needs `gh` logged in with admin rights on the repo.
#
#   bash scripts/apply-rulesets.sh             apply
#   bash scripts/apply-rulesets.sh --export    write the repo's current rulesets back to .github/rulesets/
#
# Rulesets on a private repo need a paid GitHub plan (docs/branch-protection.md).

cd "$(dirname "${BASH_SOURCE[0]}")/.."
dir=".github/rulesets"
repo=$(gh repo view --json nameWithOwner -q .nameWithOwner)

if [ "${1:-}" = "--export" ]; then
	mkdir -p "$dir"
	for id in $(gh api "repos/$repo/rulesets" --jq '.[].id'); do
		json=$(gh api "repos/$repo/rulesets/$id")
		name=$(echo "$json" | node -p 'JSON.parse(require("fs").readFileSync(0,"utf8")).name')
		# Drop server-assigned fields so the file can be applied to another repo.
		echo "$json" | node -e 'const r=JSON.parse(require("fs").readFileSync(0,"utf8"));for(const k of ["id","source","source_type","node_id","created_at","updated_at","_links","current_user_can_bypass"])delete r[k];console.log(JSON.stringify(r,null,2))' >"$dir/$name.json"
		echo "exported $dir/$name.json"
	done
	exit 0
fi

shopt -s nullglob
files=("$dir"/*.json)
[ "${#files[@]}" -gt 0 ] || { echo "no rulesets in $dir" >&2; exit 1; }
for f in "${files[@]}"; do
	name=$(node -p 'JSON.parse(require("fs").readFileSync(process.argv[1],"utf8")).name' "$f")
	id=$(gh api "repos/$repo/rulesets" --jq ".[] | select(.name == \"$name\") | .id")
	if [ -n "$id" ]; then
		gh api -X PUT "repos/$repo/rulesets/$id" --input "$f" >/dev/null
		echo "updated  $name"
	else
		gh api -X POST "repos/$repo/rulesets" --input "$f" >/dev/null
		echo "created  $name"
	fi
done
