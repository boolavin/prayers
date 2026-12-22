#!/bin/sh
set -eu
output=${1:-_site}
mkdir -p "$output/src"
cp index.html styles.css app.js favicon.svg icon-192.png icon-512.png icon-512-maskable.png site.webmanifest "$output/"
cp -R src/. "$output/src/"
