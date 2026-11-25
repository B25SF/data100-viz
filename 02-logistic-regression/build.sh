set -e
rm -rf dist && mkdir -p dist/katex
npx esbuild src/main.js --bundle --format=esm --splitting --minify --outdir=dist --log-level=warning
cp src/index.html dist/
cp node_modules/katex/dist/katex.min.css dist/katex/
cp -r node_modules/katex/dist/fonts dist/katex/
find dist/katex/fonts -name "*.ttf" -delete -o -name "*.woff" -delete
V=$(md5sum dist/main.js | cut -c1-8)
sed -i "s#src=\"main.js\"#src=\"main.js?v=$V\"#" dist/index.html
