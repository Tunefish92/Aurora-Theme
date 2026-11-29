// Dashboard, Disk Location plugin tile: Aurora turns every bay into a small card. This check
// builds the tile as the plugin prints it (disklocation_dashboard.page, pages/devices.php) with
// one group of lying drives ("horizontal" tray direction) and one of standing drives
// ("vertical"; one group stacked, one in a row), loads the plugin's own disk.css and signals.static.css from a checkout and
// Aurora's files from this working tree, and fails when a bay of either direction keeps the
// plugin's square look, misses its state colour, or cuts off its dot or number (#42).
//
// Usage: DISKLOCATION=/path/to/disklocation node plugin/test/disk_location.mjs
//        (a checkout of olehj/disklocation; THEME=white for the light palette,
//        SCREENSHOTS=dir to save the tile)
import fs from 'node:fs';
import path from 'node:path';
import { repo, loadPlaywright, requireCheckout } from './compat_lib.mjs';

const { chromium } = loadPlaywright(repo);
const theme = process.env.THEME === 'white' ? 'white' : 'black';
const shots = process.env.SCREENSHOTS || '';
const plugin = requireCheckout('DISKLOCATION', 'disklocation/pages/styles/disk.css',
    'Set DISKLOCATION to a checkout of https://github.com/olehj/disklocation');
const pluginStyles = ['disk.css', 'signals.static.css']
    .map(name => fs.readFileSync(path.join(plugin, 'disklocation/pages/styles', name), 'utf8')).join('\n');

/**
 * One bay as devices.php prints it for the Dashboard: name is its group's, direction "h" or
 * "v", colour the orb's (grey for an empty bay), size the plugin's inline tray size. Unraid
 * keeps the tooltip in a.info hidden until the pointer is on it; the page's own style does that here.
 */
function bay(name, direction, number, colour, size) {
    const background = colour === 'grey' ? '7C7C7C' : 'EF6441';
    return `<div style="order: ${number}"><div class="flex-container-layout_${direction}">`
        + `<div id="bg4-${name}${number}" style="background-color: #${background}; width: ${size[0]}px; height: ${size[1]}px;">`
        + `<div class="flex-container-start" style="text-align: center;"><a href="/Main/Device?name=fixture${number}" class='info'>`
        + `<i class='fa fa-circle orb-disklocation ${colour}-orb-disklocation'></i><span style="text-align: left;">31°C | SMART: Passed | Active</span></a></div>`
        + `<div class="flex-container-middle_${direction}" style="padding: 0 0 10px 0;"></div>`
        + `<div class="flex-container-end"><b>${number}</b></div></div></div></div>`;
}

/** One group as disklocation_dashboard.page prints it: its name and a grid of bays. */
function group(name, direction, colours, columns, size) {
    const rows = Math.ceil(colours.length / columns);
    const grid = `grid-template-columns: ${' auto'.repeat(columns)}; grid-template-rows: ${' auto'.repeat(rows)}; grid-auto-flow: column; justify-content: center;`;
    return `<div class="dl-group-wrap" style="float: none; vertical-align: top; padding-bottom: 10px;">`
        + `<div style="text-align: center; "><b>${name}</b></div><div class="grid-container" style="${grid}">`
        + colours.map((colour, index) => bay(name.toLowerCase().replace(' ', '-'), direction, index + 1, colour, size)).join('')
        + `</div></div>`;
}

const states = ['green', 'green', 'grey', 'yellow', 'red', 'blue', 'grey', 'green'];
const html = `<!doctype html><html class="Theme--${theme} tp-enhance tp-on-dashboard"><head><meta charset="utf-8">
<title>Tower/Dashboard</title>
<style>html { font-size: 62.5%; } body { margin: 0; } #wrap { width: var(--w, 560px); } a.info { position: relative; } a.info > span { display: none; position: absolute; }</style>
<link rel="stylesheet" href="/plugins/Aurora-Theme/styles/theme.css">
<link rel="stylesheet" href="/plugins/Aurora-Theme/styles/enhance.css">
<style>${pluginStyles}</style>
</head><body><div id="wrap"><table class="dashboard"><tbody id="tblDiskLocation" title="Disk Location">
<tr><td><span class="tile-header"><span class="tile-header-left"><i class="icon-disks f32"></i><div class="section">
<h3 class="tile-header-main">Disk Location</h3><span>12 of 16 drives assigned.</span></div></span></span></td></tr>
<tr><td>${group('Standing', 'v', states, 1, [20, 114])}${group('Standing row', 'v', states, 8, [20, 114])}${group('Lying', 'h', states, 4, [114, 20])}</td></tr>
</tbody></table></div>
<script src="/plugins/Aurora-Theme/scripts/enhance.js"></script></body></html>`;

/** Serves the test page and Aurora's files (theme.css is the repo's unraid-tapeory.css). */
async function serve(tab) {
    await tab.route('http://aurora.test/**', route => {
        const url = new URL(route.request().url());
        if (url.pathname === '/Dashboard') return route.fulfill({ contentType: 'text/html', body: html });
        const rel = url.pathname.replace('/plugins/Aurora-Theme/', '');
        const file = rel === 'styles/theme.css' ? path.join(repo, 'unraid-tapeory.css') : path.join(repo, 'plugin/src', rel);
        if (!file.startsWith(repo) || !fs.existsSync(file)) return route.fulfill({ status: 404, body: '' });
        const type = file.endsWith('.css') ? 'text/css' : file.endsWith('.js') ? 'text/javascript' : 'font/woff2';
        return route.fulfill({ contentType: type, body: fs.readFileSync(file) });
    });
}

/**
 * In the page: what is wrong with the bays at the given tile width. Every bay must be a rounded
 * card in Aurora's colours with its dot and number inside, bays must not overlap, standing bays
 * stand and lying bays lie, and a state looks the same in both directions.
 */
function bayProblems(width) {
    document.getElementById('wrap').style.setProperty('--w', width + 'px');
    const problems = [];
    const looks = {};
    const boxes = [];
    for (const card of document.querySelectorAll('#tblDiskLocation [id^="bg4-"]')) {
        const direction = card.parentElement.className.slice(-1);
        const style = getComputedStyle(card);
        const box = card.getBoundingClientRect();
        const name = card.id.slice(4);
        const state = card.dataset.tpOrbs;
        if (!state) problems.push(`${name}: no state from enhance.js`);
        if (parseFloat(style.borderTopLeftRadius) < 8) problems.push(`${name}: corners not rounded (${style.borderTopLeftRadius})`);
        if (/rgb\((124, 124, 124|239, 100, 65)\)/.test(style.backgroundColor)) problems.push(`${name}: still the plugin's background`);
        if (direction === 'v' ? box.height <= box.width : box.width <= box.height) problems.push(`${name}: ${Math.round(box.width)}x${Math.round(box.height)} for direction ${direction}`);
        for (const part of card.querySelectorAll('i.orb-disklocation, .flex-container-end b')) {
            const inner = part.getBoundingClientRect();
            if (!inner.width || inner.left < box.left - 0.5 || inner.right > box.right + 0.5 || inner.top < box.top - 0.5 || inner.bottom > box.bottom + 0.5) {
                problems.push(`${name}: ${part.tagName === 'I' ? 'dot' : 'number'} outside the bay`);
            }
        }
        const look = [style.backgroundColor, style.borderTopColor, style.opacity, getComputedStyle(card.querySelector('b')).font].join(' | ');
        looks[state] = looks[state] || {};
        looks[state][direction] = look;
        boxes.push({ name, box });
    }
    for (const [state, look] of Object.entries(looks)) {
        if (look.h !== look.v) problems.push(`${state}: lying and standing bays differ (${look.h} / ${look.v})`);
    }
    boxes.forEach((first, index) => boxes.slice(index + 1).forEach(second => {
        const overlap = Math.min(first.box.right, second.box.right) - Math.max(first.box.left, second.box.left) > 0.5
            && Math.min(first.box.bottom, second.box.bottom) - Math.max(first.box.top, second.box.top) > 0.5;
        if (overlap) problems.push(`${first.name} and ${second.name} overlap`);
    }));
    const tile = document.getElementById('wrap');
    if (tile.scrollWidth > tile.clientWidth + 1 && width >= 480) problems.push(`tile content ${tile.scrollWidth} px wide in ${tile.clientWidth} px`);
    if (!boxes.length) problems.push('no bays found');
    return problems;
}

const browser = await chromium.launch();
const tab = await browser.newPage({ viewport: { width: 1400, height: 1200 } });
const errors = [];
tab.on('pageerror', error => errors.push(error.message));
await serve(tab);
await tab.goto('http://aurora.test/Dashboard');
await tab.waitForSelector('#tblDiskLocation [data-tp-orbs]', { state: 'attached', timeout: 10000 }).catch(() => {});
await tab.evaluate(() => document.fonts.ready);
const problems = errors.map(message => 'script error: ' + message);
for (const width of [360, 480, 560, 900]) {
    for (const problem of await tab.evaluate(bayProblems, width)) {
        problems.push(`${width} px: ${problem}`);
    }
}
if (shots) {
    fs.mkdirSync(shots, { recursive: true });
    await tab.evaluate(() => document.getElementById('wrap').style.setProperty('--w', '560px'));
    await tab.locator('#wrap').screenshot({ path: path.join(shots, `disk-location-${theme}.png`) });
}
await browser.close();
if (problems.length) {
    console.log(`FAIL Disk Location bays, ${theme}:\n  ` + problems.slice(0, 12).join('\n  '));
    process.exit(1);
}
console.log(`ok   Disk Location bays, ${theme}`);
