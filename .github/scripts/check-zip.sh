#!/usr/bin/env bash
# Fails when the package holds anything but the extension's own files:
# manifest.json at the root, top-level .js and .html files, and icons/*.png.
set -euo pipefail

zip=$1
files=$(unzip -Z1 "$zip")
echo "$files"

if ! grep -qx 'manifest\.json' <<<"$files"; then
  echo "::error::manifest.json is not at the root of $zip"
  exit 1
fi
stray=$(grep -vxE 'manifest\.json|[^/]+\.(js|html)|icons/|icons/[^/]+\.png' <<<"$files" || true)
if [[ -n $stray ]]; then
  echo "::error::Unexpected files in $zip (add them to --ignore-files, or allow them here):"
  echo "$stray"
  exit 1
fi
