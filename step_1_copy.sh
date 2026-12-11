#!/usr/bin/env bash
set -euo pipefail

# Step 1: build ./combined (the folder Terraform uploads to S3) from
#   ./threejs-site/                                            the main site (Three.js, one page)
#   ../combined_personal_art_website/combined/uttarwarart/     the Uttarwar Art gallery
# If the art repo is not next to this one, the uttarwarart/ already in ./combined is kept.

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
SITE="${SCRIPT_DIR}/threejs-site"
ART_SRC="${SCRIPT_DIR}/../combined_personal_art_website/combined/uttarwarart"
OUT="${SCRIPT_DIR}/combined"
STAGE="${SCRIPT_DIR}/.combined.build"

if [[ ! -f "${SITE}/index.html" ]]; then
  echo "step_1_copy.sh: main site not found: ${SITE}/index.html" >&2
  exit 1
fi

if [[ -d "$ART_SRC" ]]; then
  ART="$ART_SRC"
elif [[ -d "${OUT}/uttarwarart" ]]; then
  ART="${OUT}/uttarwarart"
  echo "step_1_copy.sh: ${ART_SRC} not found; keeping the current combined/uttarwarart" >&2
else
  echo "step_1_copy.sh: no uttarwarart/ source found (looked in ${ART_SRC} and ${OUT})" >&2
  exit 1
fi

rm -rf "$STAGE"
mkdir -p "$STAGE"
cp -a "${SITE}/." "$STAGE/"
cp -a "$ART" "${STAGE}/uttarwarart"
rm -rf "$OUT"
mv "$STAGE" "$OUT"

echo "step_1_copy.sh: built ${OUT} from threejs-site/ + uttarwarart/ (${ART})"
