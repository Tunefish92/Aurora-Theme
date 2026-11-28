#!/usr/bin/env bash
# Apps tab with Community Applications and the Modern App Store plugin (#41): builds the fake
# Unraid server (unraid-sim, Unraid 7.3) in a Docker container with Modern App Store's newest
# code and Community Applications twice (the released package, then the repository's newest code), opens the Apps page with Aurora's sidebar and top layouts, and lets apps_layout.mjs
# check that the heading, search row, category menu and app grid do not overlap and stay clear
# of Aurora's sidebar, in Community Applications' own view and in the plugin's.
#
#   plugin/test/apps_layout.sh        (SCREENSHOTS=dir keeps a picture of every case)
#
# Needs Docker, git, Node with Playwright, and the network (the plugins and their app feed).
# The container has no restart policy and is removed at the end. Exits with 1 on a failure.
set -uo pipefail
repo=$(cd "$(dirname "$0")/../.." && pwd)
port=${AURORA_APPS_PORT:-18090}
name=aurora-apps-$$
work=$(mktemp -d)

# Removes the container, the image and the checkouts.
cleanup() {
    docker rm -f "$name" >/dev/null 2>&1
    docker rmi -f "$name" >/dev/null 2>&1
    rm -rf "$work"
}
trap cleanup EXIT

git clone -q --depth 1 -b 7.3 https://github.com/unraid/webgui.git "$work/webgui-src" || exit 2
git clone -q --depth 1 https://github.com/unraid/community.applications.git "$work/ca-src" || exit 2
git clone -q --depth 1 https://github.com/ghzgod/unraid-modern-appstore.git "$work/mas-src" || exit 2
for checkout in webgui ca mas; do echo "$checkout $(git -C "$work/$checkout-src" log -1 --format='%h %cs')"; done
mkdir "$work/context"
cp -r "$work/webgui-src" "$work/context/webgui" && rm -rf "$work/context/webgui/.git"
# Community Applications twice: the released package (what servers run; the newest .txz in the
# repository's archive/) and the repository's newest code (the next release, a different layout).
release=$(ls "$work/ca-src/archive"/community.applications-*.txz | sort | tail -1)
echo "ca release $(basename "$release")"
mkdir "$work/ca-release" && tar -xJf "$release" -C "$work/ca-release" || exit 2
cp -r "$work/mas-src/src/usr/local/emhttp/plugins/modern.appstore" "$work/context/mas"
cp "$repo/plugin/test/apps_layout/Dockerfile" "$repo/plugin/test/apps_layout/entry.sh" "$work/context/"
failed=0
for ca in release newest; do
    rm -rf "$work/context/ca"
    if [ "$ca" = release ]; then
        cp -r "$work/ca-release/usr/local/emhttp/plugins/community.applications" "$work/context/ca"
    else
        cp -r "$work/ca-src/source/community.applications/usr/local/emhttp/plugins/community.applications" "$work/context/ca"
    fi
    docker build -q -t "$name" "$work/context" >/dev/null || exit 2
    for layout in sidebar top; do
        docker rm -f "$name" >/dev/null 2>&1
        docker run -d --rm --name "$name" --network host -e PORT="$port" -e LAYOUT="$layout" -v "$repo:/repo:ro" "$name" >/dev/null || exit 2
        for _ in $(seq 1 40); do curl -s -o /dev/null "http://127.0.0.1:$port/Apps" && break; sleep 0.5; done
        AURORA_APPS="http://127.0.0.1:$port" LAYOUT="$layout" CA="$ca" node "$repo/plugin/test/apps_layout.mjs" || failed=1
        if [ -n "${KEEP:-}" ]; then echo "kept: http://127.0.0.1:$port ($ca, $layout)"; sleep "${KEEP}"; fi
    done
done
exit $failed
