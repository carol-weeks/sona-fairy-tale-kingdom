#!/usr/bin/env bash
# SPDX-License-Identifier: AGPL-3.0-or-later
# Builds the Linux download for a release: dist/SonaFairyTaleKingdom-Linux.tar.gz
# and dist/SonaFairyTaleKingdom-Linux-Installer.sh.
#   bash scripts/make-linux-download.sh [TAG]     (default: the newest tag)
# The download holds the app's code from TAG, with the Linux installer
# scripts from the current branch. The starter "sona-fairy-tale-kingdom" at the top runs it.
set -euo pipefail
cd "$(dirname "$0")/.."
TAG=${1:-$(git describe --tags --abbrev=0)}
OUT=dist; mkdir -p "$OUT"
W=$(mktemp -d); trap 'rm -rf "$W"' EXIT
git archive --prefix=SonaFairyTaleKingdom/ "$TAG" | tar x -C "$W"
mkdir -p "$W/SonaFairyTaleKingdom/scripts"
cp scripts/build-linux.sh scripts/linux-installer.sh scripts/make-linux-download.sh "$W/SonaFairyTaleKingdom/scripts/"
cp sona-fairy-tale-kingdom "$W/SonaFairyTaleKingdom/sona-fairy-tale-kingdom"
# Only the starter and the .sh scripts may be marked as programs.
find "$W/SonaFairyTaleKingdom" -type f ! -name '*.sh' -exec chmod a-x {} +
chmod +x "$W/SonaFairyTaleKingdom/sona-fairy-tale-kingdom" "$W/SonaFairyTaleKingdom"/scripts/*.sh
tar czf "$OUT/SonaFairyTaleKingdom-Linux.tar.gz" --owner=0 --group=0 --sort=name -C "$W" SonaFairyTaleKingdom
cp scripts/linux-installer.sh "$OUT/SonaFairyTaleKingdom-Linux-Installer.sh"
echo "Made $OUT/SonaFairyTaleKingdom-Linux.tar.gz and $OUT/SonaFairyTaleKingdom-Linux-Installer.sh from $TAG."
