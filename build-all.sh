#!/usr/bin/env bash
# Build every app and put them together in site/:
#   site/index.html   directory page (from each NN-*/viz.json)
#   site/NN-*/        each app's dist/
#   site/lib/         files every app shares (MathJax), so the browser downloads them once
# Then preview with:  python -m http.server 8765 -d site
set -euo pipefail
cd "$(dirname "$0")"

rm -rf site && mkdir -p site/lib
for app in [0-9][0-9]-*/; do
  app=${app%/}
  echo "── $app"
  [[ -d $app/node_modules && ${1:-} != --ci ]] || (cd "$app" && npm ci --no-audit --no-fund)
  bash tools/build-app.sh "$app"
  cp -r "$app/dist" "site/$app"
  mv -f "site/$app/lib/"* site/lib/ && rmdir "site/$app/lib"
done
node tools/make-landing.mjs site/index.html
touch site/.nojekyll   # tell GitHub Pages to serve files as-is
