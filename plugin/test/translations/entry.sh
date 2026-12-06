#!/bin/bash
# Inside the container of translations.sh: Unraid's webGui (unraid-sim's setup.sh), Aurora from
# /repo (a link per file, as the sim installs it), and Unraid set to the made-up language xx_XX.
# Its translation file is the template with every text in brackets ("⟦Text⟧"), put where a
# user's own file goes, so the check can tell translated text from English at a glance. The
# container is the sandbox, so Unraid's paths are its own. Serves on 127.0.0.1:$PORT.
# With LOCALE set to a real language (zh_CN) Unraid is set to that one instead: Aurora's bundled
# file for it is used as it is, and Unraid's language pack is taken from /langpack when mounted.
set -e
SIM=/repo/plugin/test/unraid-sim
E=/usr/local/emhttp
mkdir -p $E /usr/local/sbin /boot /var/local/emhttp /var/lib/docker /var/run /etc/rc.d /etc/libvirt /tmp/sim /tmp/tailscale /var/lib/aurora-theme
"$SIM/setup.sh" /src/webgui
A=$E/plugins/Aurora-Theme
(cd /repo/plugin/src && find . -type f) | while read -r file; do
  mkdir -p "$A/$(dirname "$file")"
  ln -sf "/repo/plugin/src/$file" "$A/$file"
done
ln -sf /repo/unraid-tapeory.css "$A/styles/theme.css"
mkdir -p /boot/config/plugins/Aurora-Theme/lang
printf 'theme="yes"\nlayout="%s"\nenhance="yes"\nstats="yes"\nautoupdate="no"\naccent=""\nfont="aurora"\n' "${LAYOUT:-sidebar}" > /boot/config/plugins/Aurora-Theme/Aurora-Theme.cfg
LOCALE=${LOCALE:-xx_XX}
printf '[display]\ntheme="%s"\nlocale="%s"\n' "${THEME:-black}" "$LOCALE" > /boot/config/plugins/dynamix/dynamix.cfg
if [ "$LOCALE" = xx_XX ]; then
  node -e '
    const fs = require("fs");
    const texts = JSON.parse(fs.readFileSync("/repo/plugin/lang/template.json", "utf8"));
    for (const text of Object.keys(texts)) texts[text] = "⟦" + text + "⟧";
    fs.writeFileSync("/boot/config/plugins/Aurora-Theme/lang/xx_XX.json", JSON.stringify(texts));
  '
elif [ -d /langpack ]; then
  mkdir -p "$E/languages/$LOCALE"
  cp /langpack/*.txt "$E/languages/$LOCALE/"
fi
echo 'version="7.3.2"' > /etc/unraid-version
node "$SIM/dockerd.mjs" > /tmp/sim/dockerd.log 2>&1 &
PHP_PORT=$((PORT + 1)) "$SIM/php.sh" > /tmp/sim/php.log 2>&1 &
PORT=$PORT PHP_PORT=$((PORT + 1)) node "$SIM/front.mjs" > /tmp/sim/front.log 2>&1 &
exec sleep 1800
