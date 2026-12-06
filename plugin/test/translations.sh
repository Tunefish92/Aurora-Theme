#!/usr/bin/env bash
# Translations (#44), end to end: builds the fake Unraid server (unraid-sim, Unraid 7.3) in a
# Docker container, sets Unraid to a made-up language whose translation file is the template
# with every text in brackets, and lets translations.mjs open the theme's pages and fail on any
# of the theme's texts that still shows in English, or on a placeholder left in a text.
#
#   plugin/test/translations.sh        (SCREENSHOTS=dir keeps a picture of every page,
#                                       KEEP=<seconds> leaves the server on 127.0.0.1:18094)
#
# To look at a real language instead: LOCALE=zh_CN SCREENSHOTS=dir plugin/test/translations.sh
# sets Unraid to it and uses the theme's own file for it (plugin/src/lang/zh_CN.json);
# LANGPACK=dir adds Unraid's language pack (a checkout of github.com/unraid/lang-zh_CN),
# THEME=white the light palette. The pages are then only checked for script errors, leftover
# placeholders and texts of the theme that still read English; the pictures are for the eye.
#
# Needs Docker, git, Node with Playwright, and the network (Unraid's webGui checkout).
# The container has no restart policy and is removed at the end. Exits with 1 on a failure.
set -uo pipefail
repo=$(cd "$(dirname "$0")/../.." && pwd)
port=${AURORA_LANG_PORT:-18094}
name=aurora-lang-$$
work=$(mktemp -d)

# Removes the container, the image and the checkout.
cleanup() {
    docker rm -f "$name" >/dev/null 2>&1
    docker rmi -f "$name" >/dev/null 2>&1
    rm -rf "$work"
}
trap cleanup EXIT

python3 "$repo/plugin/lang.py" --check >/dev/null || { python3 "$repo/plugin/lang.py" --check | grep FAIL; exit 1; }
git clone -q --depth 1 -b 7.3 https://github.com/unraid/webgui.git "$work/webgui-src" || exit 2
mkdir "$work/context"
cp -r "$work/webgui-src" "$work/context/webgui" && rm -rf "$work/context/webgui/.git"
cp "$repo/plugin/test/translations/Dockerfile" "$repo/plugin/test/translations/entry.sh" "$work/context/"
docker build -q -t "$name" "$work/context" >/dev/null || exit 2
failed=0
for layout in sidebar top; do
    docker rm -f "$name" >/dev/null 2>&1
    pack=()
    if [ -n "${LANGPACK:-}" ]; then pack=(-v "$(cd "$LANGPACK" && pwd):/langpack:ro"); fi
    docker run -d --rm --name "$name" --network host -e PORT="$port" -e LAYOUT="$layout" -e LOCALE="${LOCALE:-xx_XX}" -e THEME="${THEME:-black}" "${pack[@]}" -v "$repo:/repo:ro" "$name" >/dev/null || exit 2
    for _ in $(seq 1 40); do curl -s -o /dev/null "http://127.0.0.1:$port/Dashboard" && break; sleep 0.5; done
    AURORA_SERVER="http://127.0.0.1:$port" LAYOUT="$layout" node "$repo/plugin/test/translations.mjs" || failed=1
    if [ -n "${KEEP:-}" ]; then echo "kept: http://127.0.0.1:$port ($layout)"; sleep "${KEEP}"; fi
done
exit $failed
