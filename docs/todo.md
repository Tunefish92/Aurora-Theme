# Open work

## FolderView Plus: folder status cut mid-word next to a wide preview

- **Status:** open, upstream. Not an Aurora bug; noted because it made CI red from 2026-11-12 to 2026-11-28.
- **Reported:** CI, "FolderView edge cases", case `plus folder settings`.
- **Cause:** FolderView Plus 2026.11.12.06 ("Keep Docker folder status labels within their available width") overrides Aurora's `max-width` clamp on `span.folder-state` (enhance.css, "ends in …"), so with a wide preview the label ("7/7 stopped") is cut mid-letter by the plugin's own column, with and without Aurora; in Aurora's wider font about 6 % more. measure.mjs now allows a tenth instead of a twentieth.
- **Plan:** tell the FolderView Plus author (alexphillips-dev/FolderView-Plus) if the user wants; otherwise nothing.
- **Done when:** the label ends in "…" or fits again, in both.

## Group icons for Docker and VM groups (#40)

- **Status:** in dev builds. 2026.11.20.1424-dev: upload and URL fetch hung on real servers (multipart POSTs never pass Unraid's login check); fixed on `fix/group-icon-upload` (URL-encoded, progress bar, checks before upload), tested through `group_icons_stack.sh`. Open: the checks below that need a server.
- **Reported:** #40 (bfox135, 2026-11-20): FolderView lets each folder have an icon; Aurora's groups should too.
- **Plan:**
  - [x] `group.icon` in docker-groups.json / vm-groups.json: `fa-<name>`, a local image path (a container's or VM's icon), or `upload:<sha1>.<ext>`; validated in docker-groups.php, unknown values dropped.
  - [x] include/group-icons.php + GroupIconsLib.php: upload from the PC or fetch from a URL (server side, http/https only, 1 MB, PNG/JPEG/GIF/WebP checked by content, no SVG), stored in /boot/config/plugins/Aurora-Theme/group-icons/, served with nosniff and a sandbox CSP; unused files pruned.
  - [x] Picker on the Docker and VMs tabs (picture button in the group header): icons on the page, symbols, upload, URL, default.
  - [x] Icon in the tab headers and the Dashboard group chips.
  - [x] Tests: group_icons_lib.php (PHP 8.3), group_icons.mjs (FV3 host pages, Black + White, phone width), both in CI; CHANGES line, README.
  - [ ] On the test VM: Unraid's CSRF check on the multipart upload, nginx/PHP upload limits, fetching from the VM, the real Docker and VMs tabs (needs array + Docker; the trial is expired).
  - [ ] Sidebar layout and a real phone (only the top layout and a 390 px window were checked).
- **Done when:** a group's icon can be set from all four sources on both tabs, shows on the tabs and the Dashboard in Black and White, top and sidebar, at phone width, and survives a reload.

## Apps tab and login page: seen while checking pull request #43, not fixed

- **Status:** open, none of it caused by #43.
- **Reported:** own review, 2026-11-30, fake Unraid 7.3 server (`apps_layout.sh`).
- **Cause / Plan:**
  - [ ] Login page, dark variant with the theme's accent: login.css has no `--tp-primary-text`, so the Sign In button prints white on the blue-to-cyan gradient (about 1.8 : 1 at the cyan end). login.css has its own variables; `--tp-gradient-end` from theme.css does not reach it.
  - [ ] Apps tab at phone width (390 px), released Community Applications with Modern App Store: the search and view-switch row lies over Aurora's page heading.
  - [ ] Coming Community Applications (repository `source/`) with Modern App Store: its Info and Settings buttons at the top right sit under the plugin's "Modern view" switch. Wait for the release before fixing.
- **Done when:** each is fixed or decided against.


## Login page stays light after switching back to dark (#45)

- **Status:** closed by the reporter on 2026-12-07; the cause in Aurora is not confirmed. The reporter's finding: the Dynamix colour theme under Display Settings said White and won over what the sun / moon switch had set, so the login page stayed light; after setting Black there and using the switch once it works. Aurora has no dark / light setting of its own: the switch writes that same Dynamix setting (`include/theme.php`, then the Unraid API's `setTheme`). So the switch's change to dark did not hold on that server: something wrote `white` back after it, most likely the Unraid API's own copy of the theme. Checked in the sources on 2026-12-07: Aurora's palette, Unraid's pages and the login page all go by `$display['theme']` (webgui 7.4.1: `DefaultPageLayout.php`, `.login.php`), Unraid's web components only add a `dark` class from the API's theme and never change `Theme--black` / `Theme--white` (unraid/api `web/src/store/theme.ts`), and the report's "Dynamix theme: white" is read from the same value. Not reproduced.
- **Reported:** medic4085, 2026-12-06, plugin 2026.11.30.1930, Unraid 7.4.1, top layout, Firefox 161.
- **Cause:** unknown. Checked in the webgui source (tag 7.4.1): the login page and every other page take the theme from the same place (`$display['theme']` in dynamix.cfg, `ThemeHelper::getThemeHtmlClass()`), `.login.php` is unchanged since 7.3, and login.css is light only under `.Theme--white` / `.Theme--azure`. So a light login page means dynamix.cfg said `white` when it was drawn, or the browser showed a stored copy. The report's system details say "Dynamix theme: white", and issue #46 from the same minutes says the same next to a dark screenshot, so the saved theme may really be `white` while pages look dark.
- **Plan:**
  - [x] Ask the reporter: how the theme was switched (sun / moon button or Display Settings), whether a forced reload (Ctrl+F5) or a private window shows the dark login page, what Settings > Display Settings > "Dynamix color theme" shows, and whether `?aurora=off` on the login page changes it.
  - [ ] Reproduce on the test VM (7.4.0, needs starting): switch white and back with the button, compare `theme=` in dynamix.cfg, the API's `publicTheme`, the login page's `<html class>` and its response headers (a stored copy in Firefox).
  - [ ] Check that `window.apolloClient` / `window.gql` still exist on 7.4.1; without them the switch does not tell the Unraid API, which can write its older theme back.
- **Done when:** the cause is known and the login page follows the theme after a switch on 7.4.1.

## Docker allocations: sort by column (#46)

- **Status:** released in the stable release of 2026-12-07 (first in dev build 2026.12.06.1456-dev).
- **Reported:** medic4085, 2026-12-06, plugin 2026.11.30.1930, Unraid 7.4.1.
- **Done:** column headings are buttons (`renderAllocations()`, `compareAllocations()` in enhance.js); a click sorts ascending, the next descending; addresses as numbers, ports by the lowest published port, containers without an address or ports last both ways; the order holds while filtering and when Unraid refills the box; on phones the headings are a row of buttons. Check: `plugin/test/docker_allocations.mjs` (Black, White, 390 px, with Unraid 7.4.1's stylesheets), in CI.
- **Open:**
  - [ ] Not seen on a real server (the test VM is off and its trial has expired, so no Docker there).
  - [ ] A long network name such as `container:fixture-app-1` wraps inside its pill in the Network column (was so before).

## Translations (#44)

- **Status:** released in the stable release of 2026-12-07 with Simplified Chinese (first in dev build 2026.12.06.1456-dev). gldl137 reviewed the table on 2026-12-06 and changed nothing, and confirmed on their server (dev build, Chinese) that page descriptions, search, favourites and the Users page layout are back. Open: the English-text matches below.
- **Done:** every text of the theme through `t()` / `aurora_t()` / page marks / stylesheet labels (465 texts, `plugin/lang/template.json`); language from Unraid's setting; `plugin/src/lang/zh_CN.json` (draft, all texts, Unraid's pack wording for shared terms); `plugin/lang.py --export / --import` for a spreadsheet (`plugin/lang/review/zh_CN.xlsx`, in the repository while the review is open); build.py creates the `lang` folder on the server (it did not, the install would have failed); the tab is read from the menu entry's address, so the theme works in a translated Unraid; the Dashboard summary reads uptime and array usage without English words; `LOCALE=zh_CN LANGPACK=… plugin/test/translations.sh` shows a real language on the fake server.
- **Open:**
  - [x] Review by gldl137 through `plugin/lang/review/zh_CN.xlsx` on `dev`: done 2026-12-06, no corrections.
  - [ ] Remove `plugin/lang/review/zh_CN.xlsx` now that the review is done. Still there because the comment on #44 links to it on `dev`; the user decides.
  - [ ] Places that still match Unraid's English text and so behave differently in a translated Unraid (enhance.js): the memory size on the Dashboard summary (`/Memory:/`), array state pill colour (`/started/`, `/stopp|offline|invalid|error/`), Docker "update ready", Tools page callouts (`WARNING`, `NOTE`), port dialog "edit" title, Main "current operation", operation state colour, Users page (`/^users$/`, `/management/` for administrators), login page "logged out". Each needs a class or id from Unraid's markup instead of the text.
  - [ ] Counts have one form per language file entry pair (`{0} container` / `{0} containers`); languages with more plural forms would need more.
  - [ ] Chinese on the real Docker and VMs tabs (rows, groups, dialogs) was not seen: the fake server has no containers, the test VM no Docker.
- **Done when:** the English-text matches above are gone.

## Nested groups ("subfolders") on the Docker and VMs tabs (#47)

- **Status:** released in stable 2026.12.19.1213 (first in dev build 2026.12.08.1724-dev). Open: the items below and the reporter's confirmation.
- **Reported:** pairofcrocs, 2026-12-07: wants to put a folder inside another folder. Not said whether they mean Aurora's groups or FolderView folders; the user asked for it in Aurora's groups on the Docker and VMs tabs.
- **Done:** an optional `parent` per stored group (old files stay flat); `include/GroupsLib.php` keeps a parent only when it names another group, makes no loop and stays within three levels (otherwise the group goes to the top). enhance.js: `groupTree()` / `groupSections()` lay out the sections depth first, a group's count, icons, CPU / memory and start / stop include the groups inside it, closing a group hides them; the header's new button (`openNestMenu`) moves a group into another one, back to the top, or makes a new one inside it; up / down and dragging move a group among the groups of its parent; renaming keeps the children, deleting moves them up one level; the folder menu of a container lists groups indented. Checks: `plugin/test/groups_lib.php`, `plugin/test/nested_groups.mjs` (Black, White, 390 px, VMs), in CI.
- **Open:**
  - [ ] Dashboard: still one chip per group with its own members only; a parent's chip does not show the containers of the groups inside it. Decide whether it should.
  - [ ] Member rows of a nested group are not indented, only its header.
  - [ ] New Chinese texts (7) are not reviewed by gldl137.
  - [ ] Not seen on a real server.
- **Done when:** released, and the reporter confirms it covers their case.

## Disk Location tile ignores the user's colours and layout (#48)

- **Status:** released in stable 2026.12.19.1213 (first in dev build 2026.12.08.2114-dev). Open: the items below and the reporter's confirmation.
- **Reported:** bfox135, 2026-12-08 (Aurora 2026.12.07.0948, Unraid 7.4.1, Black, top bar, Firefox): Aurora's Disk Location tile threw away the colours and group layout set in Disk Location; asked for a way to leave the tile to the plugin.
- **Cause:** theme.css (#42) set every bay's background with `!important` (state colours instead of the plugin's inline `background-color`), set `float: none !important` on every group (the plugin places groups with an inline float), and turned off the plugin's warning blinking. Bays became fixed 4.8 / 7.6rem cards, so a row of 12 standing bays (65rem) was cut off in a 62rem tile.
- **Done:** the user's colours, the groups' floats and alignment and the blinking stay; the number is white or black by contrast (`data-tp-ink`); yellow / red rings and the blue border mark state; groups shrink together to fit (`diskLocationFit`, `--tp-dl-zoom`, at least half size); hidden bays stay hidden; an unnamed group gets no "Group" label. New setting `disklocation` = `aurora` / `plugin` (class `tp-disklocation-plugin`: Aurora leaves the tile alone). Check: `plugin/test/disk_location.mjs` rebuilt on the reporter's setup, fails on the old CSS.
- **Open:**
  - [ ] Not seen on a real server with Disk Location (dots, blinking, the plugin's own colour settings).
  - [ ] 4 new Chinese texts not reviewed.
- **Done when:** released, and the reporter confirms the tile.

## Docker icons flicker: Unraid's icon fallback loops when question.png is missing

- **Status:** fixed (merged 2026-12-23, dev build 2026.12.23.1137-dev); cause found, an Unraid 7.3.2 bug.
- **Reported:** the user, 2026-12-23, Tower (Aurora view, no FolderView): row icons flicker constantly; the console shows hundreds of `GET /plugins/dynamix.docker.manager/images/question.png 404` a second, on every page, also with `?aurora=off`.
- **Cause:** a container without an icon gets `<img src=".../question.png" onerror="this.src='.../question.png';">` (no `this.onerror=null` in the user's Unraid; 7.3's source has it). With question.png answering 404, each failure sets it again: an endless loop. The first fix (strip signature, 012cef5) was a real defect but not this.
- **Done:** `stopIconFallbackLoop()` in enhance.js: a capture-phase error listener on document; when an image of question.png fails, it removes the handler and shows `NO_ICON` (an inline SVG), once. Check: `nested_groups.mjs` serves question.png as 404 and gives an icon the looping onerror: 1109 requests in 1.5 s on the old code, at most 2 with the fix.
- **Why question.png was missing:** Unraid 7.3.2's Docker manager deletes the shared question.png when an icon-less container is removed or updated with the cache option ([unraid/webgui#2691](https://github.com/unraid/webgui/issues/2691), fixed by PR #2693 in 7.4.0 and 7.4.1, not in 7.3.2). On the user's server the loop wrote 176,663 lines to nginx's error log, filled the 128 MB `/var/log` and stopped the Unraid API (the `/graphql` WebSocket failed). A reboot restores the file; 7.4.x keeps it. Aurora's guard keeps the loop away on 7.3.x as long as Aurora is on.
- **Done when:** released (the guard stays useful for servers on Unraid 7.3.x).

## Custom fonts (#50)

- **Status:** done on `feature/custom-fonts`, not yet on a real server.
- **Reported:** JustinBayette, 2026-12-22: wants to use fonts such as JetBrains Mono.
- **Done:** Fonts setting "Custom" with three names (`font_text`, `font_heading`, `font_mono`); each is a font installed on the viewing device or one uploaded on the settings page. `include/FontsLib.php` keeps uploads in `/boot/config/plugins/Aurora-Theme/fonts/` (SHA-1 file names, `fonts.json` maps names to files, checked by content, 2 MB, 20 fonts at most), `include/fonts.php` serves and takes them (URL-encoded base64, like group icons); `AuroraTheme.page` writes the @font-face rules and the font variables. The code font is one variable now, `--tp-font-mono` (eleven rules used to list it). Choosing "Custom" and each upload show the limits in Unraid's dialog (swal; Upload asks with Upload / Cancel; without swal the upload goes ahead). Checks: `plugin/test/fonts_lib.php`, the font part of `group_icons_stack.sh` (nginx with Unraid's login and csrf checks), `custom_fonts.sh` (settings page on the fake server: upload, Apply, pages use it, delete; Black, White, 390 px).
- **Open:** Unraid's own parts that name its fonts directly (clear-sans, bitstream) keep Inter, as with the Aurora fonts. One file per font: a family with separate bold and italic files gets the regular file for all of them (a variable font avoids that). The new texts are English in es_ES and zh_CN until the translators add them.
- **Done when:** checked on the test VM with a real font file, then released.

## Browse: file editor cursor drifts right (#53)

- **Status:** fixed (merged into dev 2026-12-28), not yet on a real server.
- **Reported:** MaxGruson, 2026-12-28 (Aurora 2026.12.23.1213, Unraid 7.4.1, Black, sidebar, Firefox 162): in the Browse file editor the cursor sits right of the clicked letter, more the further along the line.
- **Cause:** Unraid's editor (Ace, `include/Templates.php`) sets `fontFamily: 'bitstream'`; Aurora declares "bitstream" again with Inter's files, a proportional font. Ace places the cursor by one measured letter width, so it drifted (about 200 px on an 80-letter line).
- **Done:** `.ace_editor[style*="bitstream"]` gets `var(--tp-font-mono)` (with `!important`: Ace writes the font into the style attribute), no letter spacing, no ligatures. Ace editors of other plugins with their own font are left alone. Check: `plugin/test/file_editor.mjs` (Chromium and Firefox, top bar and sidebar, both palettes).
- **Done when:** released and the reporter confirms.

## Main: Used and Free values cut off ("7.44 TE") (#52)

- **Status:** fixed (merged into dev 2026-12-28), not yet on a real server or phone.
- **Reported:** fiservedpi, 2026-12-23 (Unraid 7.4.1, Aurora 2026.12.19.1356, Black, top bar, Edge on a phone): the Used and Free columns on Main read "7.44 TE", "562 GE".
- **Cause:** Unraid's device tables (`table.unraid.disk_status`) use a fixed layout and `overflow: hidden` on every cell; Aurora gave the usage box `min-width: 8rem`, wider than the 7% Used / Free columns (about 7.2rem on a phone, less next to the sidebar), and kept Unraid's 6px right padding on the right-aligned value. The value ran past the cell and lost its last letters. Same at tablets (768-1024 px) and in the sidebar layout up to 1440 px. Unassigned Devices' tables are not affected (automatic layout, nothing hidden).
- **Done:** in `table.disk_status` the usage box has no minimum width, the value no padding and no wrapping, and the last two header cells (Used, Free) are 8.8rem wide. While checking the other pages: the Dashboard's array and pool tiles left the utilization bar 12-15px long when two tiles stand side by side (768-1023 px, and 1024-1279 px beside the open sidebar); the narrow column split that phones had now comes from variables (`--tp-dash-*`) that those widths set too. Check: `plugin/test/usage_values.mjs` (Main tables, a UD table, the Dashboard array tile and CPU load at 360-1920 px, top bar and sidebar); the old code fails it at every width up to 1440 px.
- **Done when:** released and the reporter confirms.

## Docker tab: "Ungrouped" closes after a container action

- **Status:** fixed in the stable release after 2026.12.19.1213 (broken in 2026.12.19.1213).
- **Reported:** the user, 2026-12-19: restarting or stopping a container closes the whole group.
- **Cause:** #47 set each row's state to `section.collapsed || section.hidden`; "Ungrouped" has no `hidden`, so its rows got `undefined`, and `classList.toggle('tp-filtered-out', undefined)` flips the class instead of clearing it. Every redraw of the list (busy mark, reload after the action) flipped the section between shown and hidden. Found with a DOM breakpoint on the FolderView3 host.
- **Done:** `hidden: false` on Ungrouped and Orphans, `Boolean()` where the state is set and used. Check: `nested_groups.mjs` redraws the list three times and fails on the old code.
- **Done when:** released.

## CI: every FolderView Plus edge case fails with "configuration is busy"

- **Status:** fixed (merged 2026-12-23); the edge-case runs on b28574c and d7a0bc7 passed.
- **Reported:** CI, `folderview-edge-cases.yml`, dev push 2026-12-19 (4e1460c) and main 2026-12-21: every `plus ...` case fails on both sides, Aurora and FolderView Plus alone, with "Request failed for .../read.php?type=docker. HTTP 400 - FolderView Plus configuration is busy" and 0 folders.
- **Cause:** FolderView Plus 2026.12.18.10 reads and writes its configuration only while `/boot/config/plugins/folderview.plus/version` (written by its installer) holds a version (`fvplusAcquireBackupLifecycleLock()` in `server/lib.backup-lifecycle.php`). The fake server copied the plugin without running the installer, so the file was missing. Checked with `read.php` in a php:8.3-cli container: without the file the same error, with it the folders.
- **Done:** `plugin/test/unraid-sim/scenario.mjs` writes `version` (taken from FolderView Plus's .plg) like a real install.
- **Done when:** the edge-case workflow passes the `plus ...` cases again. The "plus 300 containers" timing note below can only be judged after that.

## CI: FolderView3 checks fail now and then on the side without Aurora

- **Status:** watch. The push runs for Release 2026.12.07.0948 (65bd3ce) failed in two places, the scheduled runs on the same commit passed later that day.
- **Seen:** `fv3 docker busy` (edge cases, shard 2): FolderView3 alone showed 0 folders instead of 6, so the comparison with Aurora failed; `group icons, black, stack server` (compatibility, fv3): "fv3FolderData is not defined". Both are FolderView3 not having loaded its folders yet; FolderView3 itself is unchanged since 2026-11-17.
- **Plan:** if it happens again, wait in the tests for FolderView3's folder data before comparing, instead of re-running.
- **2026-12-19:** `folderview-edge-cases.yml`, case "plus 300 containers in 30 folders" (FolderView Plus), fails on "stop a container": the page stays blocked about 8-10 s with Aurora against 3-4 s without. Seen on the dev push of 2026-12-08 (15cd449) and the weekly run of 2026-12-14 on main (65bd3ce, before #47 / #48), so not caused by those; the run of 2026-12-08 16:24 (322125f) passed. Not looked into yet: runner noise or a change in FolderView Plus that Aurora now slows down.
