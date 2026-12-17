#!/bin/sh
set -e
OUT=/home/user/beatnivo-site/play/beacon-hold
mkdir -p $OUT/fonts
npx esbuild src/main.js --bundle --minify --format=iife --target=es2019 --legal-comments=none --outfile=$OUT/game.js --log-level=warning
cp index.html style.css $OUT/
cp node_modules/@fontsource/lilita-one/files/lilita-one-latin-400-normal.woff2 $OUT/fonts/lilita-one.woff2
