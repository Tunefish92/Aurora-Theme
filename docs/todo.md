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
