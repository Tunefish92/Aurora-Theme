#!/bin/bash
# Inside the container of apps_layout.sh: Unraid's webGui (unraid-sim's setup.sh), Aurora from
# /repo (a link per file, as the sim installs it; LAYOUT: sidebar or top), Community
# Applications in place of Unraid's Apps placeholder, and Modern App Store, enabled. The
# container is the sandbox, so Unraid's paths are its own. Serves on 127.0.0.1:$PORT.
set -e
SIM=/repo/plugin/test/unraid-sim
E=/usr/local/emhttp
mkdir -p $E /usr/local/sbin /boot /var/local/emhttp /var/lib/docker /var/run /etc/rc.d /etc/libvirt /tmp/sim /tmp/tailscale
"$SIM/setup.sh" /src/webgui
A=$E/plugins/Aurora-Theme
(cd /repo/plugin/src && find . -type f) | while read -r file; do
  mkdir -p "$A/$(dirname "$file")"
  ln -sf "/repo/plugin/src/$file" "$A/$file"
done
ln -sf /repo/unraid-tapeory.css "$A/styles/theme.css"
mkdir -p /boot/config/plugins/Aurora-Theme
printf 'theme="yes"\nlayout="%s"\nenhance="yes"\nstats="no"\nautoupdate="no"\naccent=""\nfont="aurora"\n' "${LAYOUT:-sidebar}" > /boot/config/plugins/Aurora-Theme/Aurora-Theme.cfg
printf '[display]\ntheme="%s"\n' "${THEME:-black}" > /boot/config/plugins/dynamix/dynamix.cfg
# Community Applications takes its layout for Unraid 7.2 and newer from this file.
echo 'version="7.3.2"' > /etc/unraid-version
rm -f $E/plugins/dynamix/Apps.page
cp -a /src/ca $E/plugins/community.applications
mkdir -p /boot/config/plugins/community.applications /tmp/community.applications/tempFiles
touch /boot/config/plugins/community.applications.plg
cp -a /src/mas $E/plugins/modern.appstore
mkdir -p /boot/config/plugins/modern.appstore
printf 'TOKEN=""\nSERVICE="enabled"\n' > /boot/config/plugins/modern.appstore/modern.appstore.cfg
node "$SIM/dockerd.mjs" > /tmp/sim/dockerd.log 2>&1 &
PHP_PORT=$((PORT + 1)) "$SIM/php.sh" > /tmp/sim/php.log 2>&1 &
PORT=$PORT PHP_PORT=$((PORT + 1)) node "$SIM/front.mjs" > /tmp/sim/front.log 2>&1 &
exec sleep 1800
