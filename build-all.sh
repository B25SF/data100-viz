#!/usr/bin/env bash
# Build every app and put them together in site/:
#   site/index.html   directory page (from each NN-*/viz.json)
#   site/NN-*/        each app's dist/
# Then preview with:  python -m http.server 8765 -d site
set -euo pipefail
cd "$(dirname "$0")"

rm -rf site && mkdir site
for app in [0-9][0-9]-*/; do
  app=${app%/}
  echo "── $app"
  [[ -d $app/node_modules && ${1:-} != --ci ]] || (cd "$app" && npm ci --no-audit --no-fund)
  bash tools/build-app.sh "$app"
  cp -r "$app/dist" "site/$app"
done
node tools/make-landing.mjs site/index.html
touch site/.nojekyll   # tell GitHub Pages to serve files as-is
