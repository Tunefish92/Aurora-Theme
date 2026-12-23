#!/usr/bin/env bash
# Custom fonts (#50) on the fake Unraid server of translations.sh (Unraid's real webGui pages
# with Aurora installed, in Docker): custom_fonts.mjs uploads a font on the settings page, applies
# it and checks the pages use it; once in Black, once in White.
#
#   plugin/test/custom_fonts.sh                 (SCREENSHOTS=dir keeps pictures of the settings)
#
# Needs Docker, curl, git and Node with Playwright. Exits with 1 on a failed check, 2 when the
# server could not be set up.
set -uo pipefail
repo=$(cd "$(dirname "$0")/../.." && pwd)
port=${AURORA_FONTS_PORT:-18096}
name=aurora-fonts-$$
work=$(mktemp -d)

# Removes the container, its image and the temporary files.
cleanup() {
    docker rm -f "$name" >/dev/null 2>&1
    docker rmi -f "$name" >/dev/null 2>&1
    rm -rf "$work"
}
trap cleanup EXIT

git clone -q --depth 1 -b 7.3 https://github.com/unraid/webgui.git "$work/webgui-src" || exit 2
mkdir "$work/context"
cp -r "$work/webgui-src" "$work/context/webgui" && rm -rf "$work/context/webgui/.git"
cp "$repo/plugin/test/translations/Dockerfile" "$repo/plugin/test/translations/entry.sh" "$work/context/"
docker build -q -t "$name" "$work/context" >/dev/null || exit 2
failed=0
for theme in black white; do
    docker rm -f "$name" >/dev/null 2>&1
    docker run -d --rm --name "$name" --network host -e PORT="$port" -e LAYOUT=sidebar -e LOCALE=en_US -e THEME="$theme" -v "$repo:/repo:ro" "$name" >/dev/null || exit 2
    for _ in $(seq 1 40); do curl -s -o /dev/null "http://127.0.0.1:$port/Dashboard" && break; sleep 0.5; done
    AURORA_SERVER="http://127.0.0.1:$port" THEME="$theme" node "$repo/plugin/test/custom_fonts.mjs" || failed=1
done
exit $failed
