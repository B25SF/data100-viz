#!/usr/bin/env bash
# Build every visualization and assemble one static site in ./site:
#   site/index.html                  directory page (generated from each NN-*/viz.json)
#   site/01-pca-clustering/          ...each project's dist/
#   site/02-logistic-regression/
#   site/03-random-variables/
#
# Usage:  bash build-all.sh           # npm ci only where node_modules is missing
#         bash build-all.sh --ci      # always npm ci (used by GitHub Actions)
set -euo pipefail
cd "$(dirname "$0")"

CI_MODE=0
[[ "${1:-}" == "--ci" ]] && CI_MODE=1

rm -rf site && mkdir -p site
for d in 0*/; do
  d=${d%/}
  echo "── building $d"
  (
    cd "$d"
    if [[ $CI_MODE == 1 || ! -d node_modules ]]; then npm ci --no-audit --no-fund; fi
    bash build.sh
  )
  cp -r "$d/dist" "site/$d"
done
node tools/make-landing.mjs site/index.html
touch site/.nojekyll
echo "── done: site/ ($(du -sh site | cut -f1))"
echo "   preview:  python -m http.server 8765 -d site   →  http://localhost:8765/"
