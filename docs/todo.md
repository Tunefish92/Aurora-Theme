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

- **Status:** closed by the reporter on 2026-12-07, cause not confirmed. "Dynamix color theme" under Display Settings was White while the pages looked dark ("I thought it was dark until I used the sun/moon button"); after setting Black there and switching with the button it works. So the pages can look dark while dynamix.cfg says `white`, which the login page then follows. How that state came about is not known; the plan below still applies if it is reported again.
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
