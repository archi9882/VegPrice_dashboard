#!/bin/sh
# 下載最新行情並重建 data/national.json 與 data/history.json
set -e
cd "$(dirname "$0")/.."
tmp=$(mktemp -d); trap 'rm -rf "$tmp"' EXIT
git clone -q --depth 1 https://github.com/mina201199/veggie-price-tw "$tmp/src"
mkdir "$tmp/out"
python3 -I scripts/build.py "$tmp/src" "$tmp/out"
cp "$tmp/out/national.json" "$tmp/out/history.json" data/
