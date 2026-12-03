#!/usr/bin/env bash
# Build one app into its dist/ folder.
#   bash tools/build-app.sh 04-logistic-regression     (or, inside an app folder: npm run build)
set -euo pipefail
TOOLS=$(cd "$(dirname "$0")" && pwd)
cd "${1:-.}"

rm -rf dist && mkdir -p dist/katex/fonts
node "$TOOLS/bundle.mjs"   # main.js + chunks, and the shared MathJax in dist/lib/
cp src/index.html dist/
cp node_modules/katex/dist/katex.min.css dist/katex/
cp node_modules/katex/dist/fonts/*.woff2 dist/katex/fonts/

# cache-bust: main.js → main.js?v=<hash>, so a refresh never shows an old build
V=$(md5sum dist/main.js | cut -c1-8)
sed -i "s#src=\"main.js\"#src=\"main.js?v=$V\"#" dist/index.html

# MIT license notices of the bundled libraries
for p in manim-web katex; do echo "==== $p"; cat "node_modules/$p/LICENSE"; echo; done > dist/THIRD_PARTY_LICENSES.txt
