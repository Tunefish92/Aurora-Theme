#!/usr/bin/env python3
"""Builds Aurora-Theme.plg, a self-contained Unraid plugin file.

Every plugin file is written by a bash heredoc inside the .plg, so installing needs no
downloads. Run: python3 plugin/build.py [version]   (version defaults to the current date and time)
"""
import base64
import datetime
import os
import pathlib
import shutil
import sys
from xml.sax.saxutils import escape

NAME = "Aurora-Theme"
AUTHOR = "Tunefish"
# GitHub repository: updates are checked there and the settings page opens issues there.
GITHUB_REPO = "Tunefish92/Aurora-Theme"
# Unraid's Plugins page downloads this file on every visit to see whether an update is out. It is
# the newest release's .plg on the "release" branch, which plugin/release.py updates with each
# GitHub release and nothing else touches. raw.githubusercontent.com answers in one request
# from a CDN. The releases' "latest/download" address took two redirects through github.com,
# and as Unraid's wget does not retry HTTP errors, any hiccup there showed as "not available".
PLUGIN_URL = f"https://raw.githubusercontent.com/{GITHUB_REPO}/release/{NAME}.plg"
SUPPORT_URL = f"https://github.com/{GITHUB_REPO}/issues"
MIN_UNRAID = "7.2.0"
EMHTTP = f"/usr/local/emhttp/plugins/{NAME}"
DELIMITER = "AURORA_THEME_EOF"

root = pathlib.Path(__file__).resolve().parent
src = root / "src"
# Unraid refuses to install a version that is not newer than the installed one, and compares
# versions as text, so the default carries the time and every rebuild counts as an update.
# A dev build's version ends in "-dev" (plugin/release.py --dev): the plugin then shows a "Dev"
# badge in the top bar, and its update check knows the dev channel installed it.
version = sys.argv[1] if len(sys.argv) > 1 else datetime.datetime.now().strftime("%Y.%m.%d.%H%M")

# Installed path -> source file. The theme stylesheet lives at the repo root so it can also be
# pasted into a browser extension for quick experiments.
files = {str(path.relative_to(src)): path for path in sorted(src.rglob("*")) if path.is_file()}
files["styles/theme.css"] = root.parent / "unraid-tapeory.css"

# The plugin was called Tunefish-Future-Theme before. If that one is installed, its settings,
# Docker groups, custom files and statistics move over, and it is removed, so the two never run
# side by side (both would load their theme and claim the Stats tab).
MIGRATE_OLD_NAME = r"""
OLD=Tunefish-Future-Theme
if [ -e /boot/config/plugins/$OLD.plg ] || [ -d /usr/local/emhttp/plugins/$OLD ]; then
  for f in $OLD.cfg docker-groups.json favourites.json custom.css custom.js; do
    src=/boot/config/plugins/$OLD/$f
    dst=/boot/config/plugins/@NAME@/${f/$OLD/@NAME@}
    if [ -f "$src" ] && [ ! -f "$dst" ]; then cp "$src" "$dst"; fi
  done
  if [ -d /var/lib/tunefish-future-theme ] && [ ! -d /var/lib/aurora-theme ]; then
    mv /var/lib/tunefish-future-theme /var/lib/aurora-theme
  fi
  rm -rf /usr/local/emhttp/plugins/$OLD /boot/config/plugins/$OLD /var/lib/tunefish-future-theme
  rm -f /boot/config/plugins/$OLD.plg /var/log/plugins/$OLD.plg
  echo "Settings moved over from $OLD, which has been removed."
fi
""".strip().replace("@NAME@", NAME)

# A version change (automatic update, "Update now", the Plugins page, also back to an older
# release) is noted in updated.json for the "Aurora Theme updated" dialog on the next page
# (include/updated.php, scripts/updated.js). Unraid copies the new .plg to the flash drive only
# after this script, so the .plg there is still the previous version; at boot both are the same
# and nothing is noted. Several updates before the dialog was seen keep the first "from".
MARK_UPDATED = r"""
old=$(sed -n 's/^[[:space:]]*version="\([^"]*\)".*/\1/p' /boot/config/plugins/@NAME@.plg 2>/dev/null | head -n 1)
if [[ "$old" =~ ^[0-9]{4}\.[0-9]{2}\.[0-9]{2}[A-Za-z0-9._-]*$ && "$old" != "@VERSION@" ]]; then
  from=$(sed -n 's/.*"from":"\([^"]*\)".*/\1/p' /boot/config/plugins/@NAME@/updated.json 2>/dev/null)
  [[ "$from" =~ ^[0-9]{4}\.[0-9]{2}\.[0-9]{2}[A-Za-z0-9._-]*$ ]] || from=$old
  printf '{"from":"%s","to":"%s","time":%s}\n' "$from" "@VERSION@" "$(date +%s)" > /boot/config/plugins/@NAME@/updated.json
fi
""".strip().replace("@NAME@", NAME).replace("@VERSION@", version)

# Every folder the sources use (styles, scripts, include, fonts, lang, ...), made before the files.
folders = sorted({str(pathlib.PurePosixPath(target).parent) for target in files} - {"."})
install = [
    f"rm -rf {EMHTTP}",
    f"mkdir -p {' '.join(f'{EMHTTP}/{folder}' for folder in folders)} /boot/config/plugins/{NAME}",
    MIGRATE_OLD_NAME,
    MARK_UPDATED,
]
BINARY = {".woff2", ".woff", ".png", ".svg"}
for target, path in sorted(files.items()):
    if path.suffix in BINARY:
        # Fonts and images travel base64-encoded and are decoded on the server.
        encoded = base64.encodebytes(path.read_bytes()).decode("ascii")
        install.append(f"base64 -d > {EMHTTP}/{target} <<'{DELIMITER}'\n{encoded}{DELIMITER}")
        continue
    text = path.read_text(encoding="utf-8").replace("@@GITHUB_REPO@@", GITHUB_REPO).replace("@@VERSION@@", version)
    if not text.endswith("\n"):
        text += "\n"
    for forbidden in ("]]>", DELIMITER):
        if forbidden in text:
            sys.exit(f"{path}: contains {forbidden!r}, which would break the .plg")
    install.append(f"cat > {EMHTTP}/{target} <<'{DELIMITER}'\n{text}{DELIMITER}")
# Earlier versions remembered the install location for updates; updates now come from GitHub.
FORGET_SOURCE = f"rm -f /boot/config/plugins/{NAME}/update-source"

# Login page: Unraid's login and first-password pages get one line that includes
# include/login-head.php before </head>. The files live in RAM, so this runs at every boot
# (Unraid reinstalls plugins then); the line does nothing once the plugin file is gone.
LOGIN_HOOK = r"""
for page in /usr/local/emhttp/plugins/dynamix/include/.login.php /usr/local/emhttp/plugins/dynamix/include/.set-password.php; do
  [ -f "$page" ] || continue
  grep -q '@NAME@/include/login-head.php' "$page" && continue
  grep -q '</head>' "$page" || continue
  sed -i '0,/<\/head>/s##<?php @include "/usr/local/emhttp/plugins/@NAME@/include/login-head.php"; ?>\n</head>#' "$page"
done
""".strip().replace("@NAME@", NAME)

install += [
    FORGET_SOURCE,
    LOGIN_HOOK,
    f"find {EMHTTP} -type d -exec chmod 755 {{}} +",
    f"find {EMHTTP} -type f -exec chmod 644 {{}} +",
    f"chmod 755 {EMHTTP}/scripts/collect.php {EMHTTP}/scripts/autoupdate.php {EMHTTP}/scripts/schedule.php",
    "# Unraid builds the crontab from the .cron files in each plugin's folder on the flash drive.",
    f"cat > /boot/config/plugins/{NAME}/stats.cron <<'{DELIMITER}'\n"
    "# Aurora Theme: one statistics sample per minute\n"
    f"* * * * * /usr/bin/php {EMHTTP}/scripts/collect.php &> /dev/null\n\n{DELIMITER}",
    # Automatic updates at the time chosen on the settings page; this also reloads the crontab.
    f"/usr/bin/php {EMHTTP}/scripts/schedule.php",
    'echo ""',
    f'echo "{NAME} {version} is installed."',
    'echo "Settings: Settings > User Utilities > Aurora Theme"',
    'echo ""',
]

plg = f"""<?xml version='1.0' standalone='yes'?>
<!DOCTYPE PLUGIN>

<PLUGIN name="{NAME}"
        author="{escape(AUTHOR)}"
        version="{version}"
        launch="Settings/AuroraThemeSettings"
        pluginURL="{PLUGIN_URL}"
        support="{SUPPORT_URL}"
        icon="paint-brush"
        min="{MIN_UNRAID}">

<CHANGES>
###{version}
- New colours, fonts, tables, buttons, dialogs and notification panel for the Black and White themes.
- Optional sidebar navigation layout.
- Page enhancements: brand and server card in the sidebar, slim top bar, page headings, status pills, Docker summary and filters.
- Own Stats page with a built-in collector, replacing Dynamix System Statistics.
- Docker application groups, compact container list, restyled switches and menus.
- Updates from the GitHub releases: "Check for updates" and "Update now" on the settings page, and automatic updates (on by default, weekly).
- Redesigned Main, Users, VMs and login page; live port check in the Docker editor; dark / light switch.
- Redesigned top bar, Apps tab, tool pages, help boxes and notices; the processor tile shows its cores as a compact grid.
- Phone layout fixes across the webGUI: Dashboard tiles, wide tables, VM editor, Apps, header and pop-ups.
- Plugins page: a plugin whose update check failed for a moment ("not available") is checked again; Aurora's own check needs a single request.
- Choose when automatic updates run (hourly, daily or weekly at a set time); redesigned GPU Statistics tile.
- GPU tile: an idle GPU's clock reads "idle"; NVIDIA and AMD rows tidied.
- Docker page loads much faster with many containers, with a loading status; array usage widget; custom banner and header colours shown; Display Settings fixes.
- FolderView support with an Aurora / FolderViewPlugin switch; groups on the Dashboard with app icons and CPU / RAM sums; VM usage cards, accent colour, phone fixes.
- Containers keep Unraid's order and start in the order they are listed: drag them within and between groups, and move whole groups while the list is unlocked. VM groups on the VMs tab and the Dashboard, a buttons column on the VMs tab, group icons that open the app's menu and show stopped apps too. The sidebar can be hidden. FolderView3: the view switch on the VMs tab as well, drag to the top of the list, its autostart sequence respected, a tidier settings page. Fixes for long names on phones, the updates count and the server card.
- Top layout: with the array usage indicator on, Stats and Tools are back in the menu; the indicator sits in the top bar on wide screens.
- New "Fonts" setting: Aurora's Inter and Space Grotesk, or Unraid's own Clear Sans.
- Dark / light switch: only the theme setting in dynamix.cfg is changed, and settings lost while the Unraid API rewrites the file are put back (two quick switches could empty it).
- With "Favorites enabled" set to No in Display Settings, Unraid's Favorites tab is hidden too.
- Docker start delay ("wait") field wide enough for its number in FolderView3's view.
- An orange dot on a container's icon when an update is ready, running or not: on the Dashboard, in group and folder icons and in the Docker tab's compact list. A stopped container with an update stays on the Dashboard when stopped containers are hidden.
- FolderView Plus support: with it installed, its folders arrange the Docker and VMs tabs and the Dashboard, and Aurora keeps to colours and layout (no view switch).
- After an update, the next page shows "Aurora Theme updated" with the new version and its release notes; automatic updates also show an Unraid notification. Automatic updates are checked weekly by default.
- Docker and VMs tabs with FolderView3 or FolderView Plus: a "beta" note in the top bar; their support still has compatibility issues and is being worked on. With both installed, a warning that this is not supported (also on the Dashboard and the Plugins page).
- Phones: pages fit the screen width exactly; the "back to top" / "to the end" buttons no longer let the page be pushed sideways.
- Faster on busy pages: style rules that the browser checked again on every change of any page (Community Applications cards, GPU tile) are limited to their page or replaced.
- FolderView Plus: long container, VM and folder names end in "..." inside their chips and name boxes. Dashboard Array and pool tiles keep their columns in one row; on phones the status column has room for "standby".
- Update channel: "Dev builds (testing)" also installs the dev builds published between releases; an "Aurora Dev" badge in the top bar shows when one is installed, and "Install stable" goes back to the stable release.
- "Aurora Theme updated" dialog: after skipping versions, it lists the notes of every release since the previous version, newest first, each with its date.
- Docker tab and Dashboard: a container updated in the background (CA Auto Update, "Update All" in another tab, the scheduled check) no longer shows "update ready" until the page is reloaded; the list is loaded again within 20 seconds.
- Docker tab (Aurora view): images no container uses ("orphan image") are collected in an "Orphans" section at the end of the list, also in the basic view, with a "Remove all" button.
- Docker tab on phones: each container's card also shows its addresses and its mounts (#27).
- Phones: dialogs fit the part of the screen the browser leaves visible, so the Done button of a container update and the buttons of long dialogs no longer end up behind the browser's bars; long texts scroll between the title and the buttons.
- Docker tab and Dashboard: "Check for Updates" and Unraid's scheduled check are no longer interrupted by the list's automatic refresh, which showed half the results, ended the "checking" state early and could put the old results back; the list now waits until the check is done.
- File and folder pickers (Plugins > Install Plugin, the path fields of the Docker and VM editors, ...) in the theme's style, with folder and file icons; command output on a disk's page (btrfs status, ...) is monospaced again, so its columns line up.
- Dashboard, Virtual Machines Usage: each VM's card is wide again, and its CPU bars and network reading stay inside it (#29).
- Unraid OS update notice beside the version: a round icon without animation (a download arrow in the accent for an update, a restart arrow in amber for "Reboot to Update"); the tooltip says which version. In the sidebar layout the "Aurora Dev" badge sits centred on its own line under the version.
- Apps tab: the "DockerHub" / "Apps" button sits in the middle of the search bar; the "Docker Hub", "Similar" and "Install" buttons of Docker Hub search results take clicks again.
- Docker tab, VMs tab and Dashboard: while a container or VM starts, stops or restarts, its status pill turns blue with a spinning ring and says "starting", "stopping" or "restarting" until it is done, also in the Docker tab's Status column, whichever button or menu started it; a group's Start / Stop shows this on each of its apps in turn (#30).
- Settings, "Update notifications": automatic updates show an Unraid notification for every update and failure (default), only for failures, or never (#31).
- Container window (click an app's icon): when an update is available, the "Update" button is amber like the "Update available" tag, so it stands out (#33).
- Top layout: the Dashboard's tile buttons and icons no longer show on top of the menu bar while scrolling (#34).
- Unraid 7.4: the header is laid out as before. Logo and version above the sidebar again, the array usage widget back beside the logo in the top layout (it had moved into the menu row and covered tabs), and the dark / light switch and the "Aurora Dev" badge back in the header. The "Dismiss" button of Unraid 7.4's task window uses the language's word for "Close" where the language pack has no translation for it yet (#36).
- Login page: your own CSS for it in /boot/config/plugins/Aurora-Theme/custom-login.css, loaded after the theme, for example to match the colours of your custom.css (#35).
- Login page: follows the accent colour setting (buttons, logo tile, background glow), with readable button text on light accents; custom-login.css still has the last word.
- Docker tab, compact view: the Status column of a container from a Compose stack (Compose Manager Plus and others) says just "started" or "stopped" again, instead of "startedCompose Stack: name" running into the next column; the stack's name shows as the pill's tooltip (#37).
- Dashboard, Processor tile: the core tiles are never narrower than their content, so the core numbers and the "P" / "E" badge are no longer cut off when the loads have two or three digits; on a narrow tile there are fewer cores per line instead (#38).
- Plugins with their own code editor, such as StaXX's Compose editor: the cursor sits where you click again and typing lands at the cursor. Aurora's font had replaced the editor's monospace font on the text box, but not on the coloured text drawn over it (#39).
- Drop-down lists in plugin windows, such as StaXX's stack editor (restart policy, protocol, ...): they open again. Aurora's list opened behind the window, so nothing seemed to happen; it now opens on top of it, and Escape closes just the list. On StaXX's pages the lists use StaXX's orange accent instead of Aurora's (#39).
- Docker and VM groups get their own icon (#40): the group's new picture button offers your containers' or VMs' icons, a set of symbols, an image uploaded from your PC or one fetched from a web address (PNG, JPEG, GIF or WebP, up to 1 MB and 2048 × 2048 pixels, kept on the flash drive). A file from your PC is checked before it is sent, and a bar shows the upload or download. The icon shows in front of the group's name on the Docker and VMs tabs and on the group's Dashboard tile.
- Apps tab with the Modern App Store plugin: the search bar no longer covers the page heading, the plugin's "Modern view" switch and buttons no longer sit on top of the search field, and the category menu no longer overlaps the heading. With the plugin installed the search bar keeps Community Applications' own full-width place, and in the plugin's view Aurora leaves its page heading out. Aurora is also ready for Community Applications' coming layout, which pins the search bar, menu and app grid to the window (#41).
- Dev update channel: dev builds are found again when GitHub's hourly request limit is used up (it counts per internet address, 60 an hour). The check then said there was no update, because only that list shows dev builds; it now reads the newest build from the dev branch in that case.
- Apps tab with the Modern App Store plugin: while the plugin loads its view, a spinner with "Loading apps…" shows in the middle of the window; the page was empty until then, because the plugin hides Unraid's own loading animation.
- Plugins page: the "Uninstall" column with the Remove button is no longer cut off at the right when a plugin's description holds text that cannot wrap, such as a long web address; such text now wraps.
- Apps tab, sidebar layout: Unraid's logo no longer jumps from the sidebar into the top bar while Community Applications updates its catalogue. With the Modern App Store plugin, its "no GitHub token" notice no longer covers the "All Apps" title.
- Dashboard, Disk Location plugin tile: groups of standing drives ("vertical" tray direction) now get the same rounded cards and state colours as groups of lying drives, as standing cards with the dot above the bay number. They kept the plugin's small square tiles before (#42).
- Apps tab: the buttons on the app cards (Info, Support, Install) and in the app panel (Install, Support, Pin App, All Apps, Profile, Favourite, Close) look like the theme's other buttons instead of Community Applications' glossy gradient; Install takes the primary style of the Main page's Check and Start buttons.
- Buttons in the accent colour (Install on the Apps tab, Check and Start on Main, and the others drawn on the accent gradient): the text is readable along the whole button. In the White theme the gradient behind the white text ended in a light cyan, and with a custom accent colour in a lighter shade of it; it now ends in a darker shade wherever the text is white. A custom.css that sets its own gradient colours can set --tp-gradient-end.
- Apps tab, app panel on a phone: Install, Support and Pin App no longer pile up without a gap and run into the description when they do not fit on one line; the panel's header grows with them.
- Apps tab, app cards: the row of buttons sits midway between the category line and the description instead of touching the text above it, and the type, favourite and pin icons line up with the buttons.
- Docker editor, "Show docker allocations": a click on a column heading (Container, Network, Address, Ports) sorts the list by it, a second click reverses the order. Addresses sort as numbers, ports by the lowest published port, and containers without an address or ports stay at the end. The order holds while you filter; on a phone the headings are a row of buttons above the list (#46).
- Unraid in a language other than English: the theme recognises the page again. It read the current tab from the menu's text, which Unraid translates, so page headings lost their description, sub-pages showed the tab's name as their title, and the search on Settings and Tools, favourites and the Users page layout were missing. It now goes by the menu entry's address. The Dashboard's summary shows the array's usage in every language (it looked for the English words "used of"), and tile headings in Chinese, Japanese and Korean no longer break in the middle of a word (#44).
- Translations: the theme's own text (its settings page, the Stats page, labels and dialogs on the Dashboard, Docker and VMs tabs) can now be translated and follows Unraid's language (Settings, Display Settings). Simplified Chinese (zh_CN) is included, reviewed by a native speaker (thanks to gldl137); every other language keeps reading English. A language is one file, see docs/translating.md on GitHub for how to add or correct one (#44).
- Docker and VMs tabs: groups can sit inside other groups, three levels deep. The new button in a group's header puts the group into another one, back to the top level, or makes a new group inside it. A group shows indented under its parent; its count, icons, CPU and memory and its start and stop buttons include the groups inside it, and closing it hides them too. Deleting a group moves the groups inside it up one level. The Dashboard keeps one chip per group (#47).
- Dashboard, Disk Location plugin tile: Aurora's look keeps what you set up in Disk Location: the colours of the bays, where each group sits, and its blinking for drives with warnings. The bay numbers are in white or black, whichever reads better on the colour; drives with a warning or a problem get a yellow or red ring. A long row of bays is no longer cut off at the right: the groups shrink to fit the tile. Hidden bays stay hidden. The new setting "Disk Location tile" (Settings, Aurora Theme) can leave the tile entirely to the plugin's own look (#48).
- Docker tab: starting, stopping or restarting a container no longer closes the "Ungrouped" section. Its containers disappeared after such an action (and came back after the next one) while the section still showed as open; this came with groups inside groups in 2026.12.19.1213.
- Translations: Spanish (Spain, es_ES) is included, thanks to PoMpls. It shows when Unraid is set to Spanish (Settings, Display Settings) (#49).
- Docker tab, VMs tab and Dashboard: the small container icons in a group's header follow the containers' own icons. An icon that once showed Unraid's "no image" picture kept it until the container was started or stopped, then switched back; containers with a font icon instead of a picture showed "no image" there all the time.
- Settings: the new Fonts choice "Custom" lets you pick the fonts for text, headings and code yourself, such as JetBrains Mono for code. Type the name of a font installed on your computer, or upload a font file (WOFF2, WOFF, TTF or OTF, up to 2 MB) on the settings page; uploaded fonts are kept on the flash drive and work on every device. Choosing "Custom" and each upload first show a short note on what custom fonts can and cannot do (#50).
- Docker tab, Dashboard and every other page: on servers where Unraid's "no image" picture (question.png) does not load, a container without an icon of its own no longer asks for it hundreds of times a second, which made icons flicker and filled the browser console with errors. Aurora shows its own grey placeholder instead.
- Main: the Used and Free values above the usage bars show in full again; on phones, tablets and next to the sidebar their last letters were cut off ("7.44 TE" instead of "7.44 TB") (#52). Dashboard: in the array and pool tiles the utilization bar is long enough to read when two tiles stand side by side (tablets, next to the sidebar).
- Browse: in the file editor the text cursor stays on the letter you click; it used to drift further to the right along a line, because the editor showed Aurora's text font instead of a monospaced one (#53).
</CHANGES>

<!-- Install: write all plugin files. Generated by plugin/build.py; edit the sources, not this file. -->
<FILE Run="/bin/bash">
<INLINE>
<![CDATA[
{chr(10).join(install)}
]]>
</INLINE>
</FILE>

<!-- Remove: delete the plugin files and its settings, including custom.css and custom.js. -->
<FILE Run="/bin/bash" Method="remove">
<INLINE>
<![CDATA[
rm -rf {EMHTTP}
for page in /usr/local/emhttp/plugins/dynamix/include/.login.php /usr/local/emhttp/plugins/dynamix/include/.set-password.php; do
  [ -f "$page" ] && sed -i '\\#{NAME}/include/login-head.php#d' "$page"
done
rm -rf /boot/config/plugins/{NAME}
rm -rf /var/lib/aurora-theme
/usr/local/sbin/update_cron
echo ""
echo "{NAME} has been removed."
echo ""
]]>
</INLINE>
</FILE>

</PLUGIN>
"""

out = root.parent / f"{NAME}.plg"
out.write_text(plg, encoding="utf-8")
print(f"wrote {out} ({len(plg)} bytes, {len(files)} files, version {version})")

# Also drop the build on the server's share (mounted here), from where it is installed.
# AURORA_DEPLOY overrides the folder; set it to an empty value to skip the copy.
deploy = os.environ.get("AURORA_DEPLOY", "/mnt/filesharing/unraid")
if deploy and pathlib.Path(deploy).is_dir():
    target = pathlib.Path(deploy) / out.name
    shutil.copyfile(out, target)
    print(f"copied to {target}")
elif deploy:
    print(f"not copied: {deploy} is not available")
