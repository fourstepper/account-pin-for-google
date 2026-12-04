#!/usr/bin/env bash
# Prints one version's section of CHANGELOG.md, without its heading. Fails when
# the section is missing or its heading still says "unreleased".
set -euo pipefail

version=$1
heading=$(grep -E "^## ${version//./\\.}( |$)" CHANGELOG.md || true)
if [[ -z $heading ]]; then
  echo "::error::CHANGELOG.md has no section for $version" >&2
  exit 1
fi
if [[ $heading == *unreleased* ]]; then
  echo "::error::CHANGELOG.md still marks $version as unreleased: $heading" >&2
  exit 1
fi
# The section's lines up to the next heading, leading blank lines dropped.
awk -v heading="$heading" '$0 == heading { on = 1; next } on && /^## / { exit } on' CHANGELOG.md | sed '/./,$!d'
