// Main page and Dashboard: the values beside the usage bars must show in full. Unraid's device
// tables (array, pools, boot, the totals row) use a fixed layout and hide what does not fit a
// cell, so a value wider than its column lost its last letters: "7.44 TB" read "7.44 TE" on a
// phone (#52). This check builds the tables as Unraid prints them (ArrayDevices.page,
// nchan/device_list fs_info()) and an Unassigned Devices table (UnassignedDevices.php), loads
// Aurora's theme.css and layout-sidebar.css from this working tree, and measures every value
// against its cell at phone, tablet and desktop widths in the top bar and sidebar layout. The
// Dashboard's array tile (DashStats.page, nchan/update_2 array_group()) and its CPU load row are
// measured the same way: their columns cut off what does not fit, too.
// UNRAID_WEBGUI (a checkout of unraid/webgui) adds Unraid's real stylesheets.
//
// Usage: node plugin/test/usage_values.mjs   (THEME=white for the light palette,
//        SCREENSHOTS=dir to save the tables)
import fs from 'node:fs';
import path from 'node:path';
import { repo, loadPlaywright } from './compat_lib.mjs';

const { chromium } = loadPlaywright(repo);
const theme = process.env.THEME === 'white' ? 'white' : 'black';
const shots = process.env.SCREENSHOTS || '';
const webgui = process.env.UNRAID_WEBGUI ? path.join(process.env.UNRAID_WEBGUI, 'emhttp/plugins/dynamix') : '';
const unraidSheets = webgui
    ? ['styles/default-base.css', 'styles/default-dynamix.css', `styles/themes/${theme}.css`, 'sheets/DashStats.css'].map(name => `<link rel="stylesheet" href="/webGui/${name}">`).join('')
    : '';

/** The usage cell fs_info() prints: the bar, then the value. */
function usage(percent, value) {
    return `<td><div class='usage-disk'><span style='width:${percent}%' class='${percent > 90 ? 'redbar' : 'greenbar'}'></span><span>${value}</span></div></td>`;
}

/** One mounted device row of a Main table: name, model, the numbers, then size, used and free. */
function deviceRow(name, model, size, used, free, percent) {
    return `<tr><td><a class='view'></a><i class='orb green-orb'></i><a href='#'>${name}</a></td>`
        + `<td class='desc'><a class='info'><i class='icon-disk icon'></i></a>${model}</td>`
        + `<td>35 &#8451;</td><td><span class='number'>1,234</span></td><td><span class='number'>5,678</span></td><td>0</td>`
        + `<td>xfs</td><td>${size}</td>${usage(percent, used)}${usage(100 - percent, free)}</tr>`;
}

/** The totals row under the array (device_list, array_total). */
function totalRow(size, used, free, percent) {
    return `<tr class='tr_last'><td><a class='info'><i class='fa fa-toggle-down control'></i></a></td>`
        + `<td><a class='static'><i class='icon-disks icon'></i></a><span></span>Array of four devices</td>`
        + `<td>36 &#8451;</td><td><span class='number'>99,999</span></td><td><span class='number'>99,999</span></td><td>0</td><td></td>`
        + `<td>${size}</td>${usage(percent, used)}${usage(100 - percent, free)}</tr>`;
}

/** A Main device table with the header ArrayDevices.page writes. */
function mainTable(id, rows) {
    const head = ['Device', 'Identification', 'Temp', 'Reads', 'Writes', 'Errors', 'FS', 'Size', 'Used', 'Free'];
    return `<div class="TableContainer"><table class="unraid disk_status"><thead><tr>${head.map(text => `<td>${text}</td>`).join('')}</tr></thead>`
        + `<tbody id="${id}">${rows.join('')}</tbody></table></div>`;
}

// The widest values Unraid writes: three digits and a two-letter unit, also with a decimal
// comma (users with a comma as decimal mark).
const array = mainTable('array_devices', [
    deviceRow('Disk 1', 'FIXTURE_DISK_A_18TB_0001 (sdb)', '18 TB', '7.44 TB', '10.6 TB', 41),
    deviceRow('Disk 2', 'FIXTURE_DISK_B_18TB_0002 (sdc)', '18 TB', '17,98 TB', '562 GB', 97),
    deviceRow('Disk 3', 'FIXTURE_DISK_C_4TB_0003 (sdd)', '4 TB', '999 GB', '3.00 TB', 25),
    totalRow('40 TB', '26,42 TB', '14,16 TB', 66),
]);
const pool = mainTable('pool_device0', [deviceRow('Cache', 'FIXTURE_NVME_2TB_0004 (nvme0n1)', '2 TB', '1.23 TB', '777 GB', 61)]);
const boot = mainTable('boot_device', [deviceRow('Flash', 'Fixture_USB_Stick (sda)', '32.0 GB', '1.17 GB', '30.9 GB', 4)]);
const unassigned = `<table id="usb_devices_list" class="usb_mounts"><thead><tr>${['Device', 'Identification', '', 'Temp.', 'Reads', 'Writes', 'Settings', 'FS', 'Size', 'Used', 'Free']
    .map(text => `<td>${text}</td>`).join('')}</tr></thead><tbody id="disk-table-body"><tr><td>Dev 1</td><td>FIXTURE_USB_DISK (sde)</td><td></td><td>*</td><td>0</td><td>0</td><td></td>`
    + `<td>ntfs</td><td>4.00 TB</td><td><div class='usage-disk'><span style='margin:0;width:93%' class='redbar'></span><span>3.72 TB</span></div></td>`
    + `<td><div class='usage-disk'><span style='margin:0;width:7%' class='greenbar'></span><span>280 GB</span></div></td></tr></tbody></table>`;

/** One device of the Dashboard's array tile: name, status, temperature, SMART, then the utilization. */
function dashRow(name, percent) {
    const used = percent === null
        ? "<span class='load'>-</span><div class='usage-disk sys none'><span></span></div>"
        : `<span class='load'>${percent}%</span><div class='usage-disk sys'><span style='width:${percent}%' class='${percent > 90 ? 'redbar' : 'greenbar'}'></span><span></span></div>`;
    return `<tr class='updated'><td><span class='w26'><i class='icon-disk f14'></i>${name}</span><span class='w18'><i class='fa fa-circle orb green-orb'></i>Active</span>`
        + `<span class='w18'>35 &#8451;</span><span class='w18'><span id='smart-${name}' class='fa fa-thumbs-o-up green-text'></span><span id='text-${name}'>healthy</span></span><span class='w18'>${used}</span></td></tr>`;
}
const dashboard = `<div class='grid'><table id='db_box1' class='dashboard'><tbody id='cpu_view'><tr><td><span class='w26'>Overall Load:</span>`
    + `<span class='w72'><span class='cpu load resize'>100%</span><div class='usage-disk sys'><span id='cpu' style='width:100%'></span><span></span></div></span></td></tr></tbody></table>`
    + `<table id='db_box2' class='dashboard'><tbody><tr><td>Fixture tile</td></tr></tbody></table>`
    + `<table id='db_box3' class='dashboard'><tbody id='array_list'><tr class='header'><td><span class='w26'>Device</span><span class='w18'>Status</span>`
    + `<span class='w18'>Temp</span><span class='w18'>SMART</span><span class='w18'>Utilization</span></td></tr>`
    + dashRow('parity', null) + dashRow('disk1', 100) + dashRow('disk2', 7) + `</tbody></table></div>`;

/** The Main page or the Dashboard in the given layout; Unraid's rules the check relies on, in case no checkout is given. */
function pageHtml(page, layout) {
    return `<!doctype html><html class="Theme--${theme} Theme--nav-top tp-enhance tp-on-${page}${layout === 'sidebar' ? ' tp-sidebar' : ''}"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<style>html { font-size: 62.5%; } body { margin: 0; }
table.unraid { width: 100%; } table.unraid tr > td { overflow: hidden; text-overflow: ellipsis; padding-left: 8px; }
table.disk_status { table-layout: fixed; } table.disk_status tr > td:last-child { padding-right: 8px; }
table.disk_status tr > td:nth-child(1) { width: 13%; } table.disk_status tr > td:nth-child(2) { width: 30%; }
table.disk_status tr > td:nth-child(3) { width: 8%; text-align: right; } table.disk_status tr > td:nth-child(n + 4) { width: 7%; text-align: right; }
table.usb_mounts { border-collapse: collapse; white-space: nowrap; } table.usb_mounts td { padding-left: 10px; padding-right: 4px; }
.usage-disk { position: relative; height: 1.8rem; margin: 0; } .usage-disk > span:first-child { position: absolute; left: 0; height: 1.8rem; }
.usage-disk > span:last-child { position: relative; top: -0.4rem; right: 0; padding-right: 6px; z-index: 1; }
div.grid { display: grid; grid-template-columns: 1fr; gap: 2rem; } @media (min-width: 768px) { div.grid { grid-template-columns: repeat(2, 1fr); } }
@media (min-width: 1600px) { div.grid { grid-template-columns: repeat(3, 1fr); } } table.dashboard { width: 100%; }
span.w18, span.w26, span.w72 { display: inline-block; float: left; overflow: hidden; text-overflow: ellipsis; } span.w18 { min-width: 18%; max-width: 18%; }
span.w26 { min-width: 26%; max-width: 26%; } span.w72 { min-width: 72%; max-width: 72%; }</style>
${unraidSheets}
<link rel="stylesheet" href="/plugins/Aurora-Theme/styles/theme.css">
${layout === 'sidebar' ? '<link rel="stylesheet" href="/plugins/Aurora-Theme/styles/layout-sidebar.css">' : ''}
</head><body><div id="displaybox"><div class="content">${page === 'main' ? array + pool + boot + unassigned : dashboard}</div></div></body></html>`;
}

/**
 * In the page: every usage value whose text reaches past the cell that clips it, with how many
 * pixels are cut off, and every bar that is not under its value.
 */
function clippedValues() {
    const found = [];
    for (const value of document.querySelectorAll('.usage-disk > span:last-child')) {
        const cell = value.closest('td');
        const range = document.createRange();
        range.selectNodeContents(value);
        const text = range.getBoundingClientRect();
        const box = cell.getBoundingClientRect();
        const clips = getComputedStyle(cell).overflowX !== 'visible';
        const label = `${value.closest('tbody').id} "${value.textContent}"`;
        if (clips && (text.right > box.right + 0.5 || text.left < box.left - 0.5)) {
            found.push(`${label} is cut off by ${Math.round(Math.max(text.right - box.right, box.left - text.left))} px`);
        }
        const bar = value.parentElement.getBoundingClientRect();
        if (clips && (bar.right > box.right + 0.5 || bar.width < 16)) {
            found.push(`${label}: its bar is ${Math.round(bar.width)} px wide and ends ${Math.round(bar.right - box.right)} px past the cell`);
        }
    }
    // Dashboard: the value beside the bar, and the bar, inside the column that cuts them off.
    for (const value of document.querySelectorAll('table.dashboard span.load')) {
        let frame = value.parentElement;
        while (frame && getComputedStyle(frame).overflowX === 'visible') {
            frame = frame.parentElement;
        }
        if (!frame) {
            continue;
        }
        const range = document.createRange();
        range.selectNodeContents(value);
        const text = range.getBoundingClientRect();
        const box = frame.getBoundingClientRect();
        const label = `${value.closest('tbody').id} "${value.textContent}"`;
        if (text.right > box.right + 0.5 || text.left < box.left - 0.5) {
            found.push(`${label} is cut off by ${Math.round(Math.max(text.right - box.right, box.left - text.left))} px`);
        }
        const bar = value.nextElementSibling;
        if (bar && !bar.classList.contains('none')) {
            const line = bar.getBoundingClientRect();
            if (line.width < 16 || line.right > box.right + 0.5) {
                found.push(`${label}: its bar is ${Math.round(line.width)} px wide and ends ${Math.round(line.right - box.right)} px past its column`);
            }
        }
    }
    return found;
}

const browser = await chromium.launch();
const problems = [];
const widths = [360, 390, 430, 768, 1024, 1280, 1440, 1920];
for (const [page, layout] of [['main', 'top'], ['main', 'sidebar'], ['dashboard', 'top'], ['dashboard', 'sidebar']]) {
    for (const width of widths) {
        const tab = await browser.newPage({ viewport: { width, height: 900 } });
        await tab.route('http://aurora.test/**', route => {
            const url = new URL(route.request().url());
            if (url.pathname === '/Page') {
                return route.fulfill({ contentType: 'text/html', body: pageHtml(page, layout) });
            }
            const file = url.pathname.startsWith('/webGui/') ? path.join(webgui, url.pathname.replace('/webGui/', ''))
                : url.pathname === '/plugins/Aurora-Theme/styles/theme.css' ? path.join(repo, 'unraid-tapeory.css')
                    : path.join(repo, 'plugin/src', url.pathname.replace('/plugins/Aurora-Theme/', ''));
            if (!fs.existsSync(file) || !fs.statSync(file).isFile()) {
                return route.fulfill({ status: 404, body: '' });
            }
            return route.fulfill({ contentType: file.endsWith('.css') ? 'text/css' : 'font/woff2', body: fs.readFileSync(file) });
        });
        await tab.goto('http://aurora.test/Page');
        await tab.evaluate(() => document.fonts.ready);
        for (const item of await tab.evaluate(clippedValues)) {
            problems.push(`${page}, ${layout}, ${width} px: ${item}`);
        }
        if (shots) {
            fs.mkdirSync(shots, { recursive: true });
            await tab.screenshot({ path: path.join(shots, `usage-values-${theme}-${page}-${layout}-${width}.png`), fullPage: true });
        }
        await tab.close();
    }
}
await browser.close();
if (problems.length) {
    console.log(`FAIL usage values, ${theme}:\n  ` + problems.join('\n  '));
    process.exit(1);
}
console.log(`ok   usage values, ${theme} (Main and Dashboard, ${widths.length} widths, top bar and sidebar)`);
