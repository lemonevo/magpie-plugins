#!/bin/sh
# Package a clean runtime directory without modifying the development tree.
set -eu
if [ "$#" -lt 1 ] || [ "$#" -gt 2 ]; then
  echo "Usage: $0 NEW_DIRECTORY [darwin-arm64|darwin-amd64|linux-arm64|linux-amd64]" >&2
  exit 2
fi
dest=$1
platform=${2:-$(go env GOHOSTOS)-$(go env GOHOSTARCH)}
case "$platform" in
  darwin-arm64|darwin-amd64|linux-arm64|linux-amd64) ;;
  *) echo "Unknown platform: $platform" >&2; exit 2 ;;
esac
src=$(cd "$(dirname "$0")/.." && pwd)
for target in darwin-arm64 darwin-amd64 linux-arm64 linux-amd64; do
  test -x "$src/bin/session-manager-$target" || { echo "Run native/build.sh with --all first" >&2; exit 1; }
done
mkdir "$dest"
mkdir "$dest/bin" "$dest/page" "$dest/page/icons"
for name in package.json main.mjs host.hooks.mjs MAGPIE-LICENSE.txt; do
  cp "$src/$name" "$dest/"
done
for name in index.html view.html launch.css style.css launch.js app.js theme.js translations.js preview.js markdown.js; do
  cp "$src/page/$name" "$dest/page/"
done
cp "$src/page/icons/"*.png "$src/page/icons/"*.svg "$src/page/icons/manifest.js" "$src/page/icons/manifest.json" "$dest/page/icons/"
for target in darwin-arm64 darwin-amd64 linux-arm64 linux-amd64; do
  name=session-manager-$target
  if [ "$target" = "$platform" ]; then
    cp "$src/bin/$name" "$dest/bin/"
    ln -s "$name" "$dest/bin/session-manager"
  else
    gzip -n -6 -c "$src/bin/$name" > "$dest/bin/$name.gz"
  fi
done
