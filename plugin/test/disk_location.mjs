// Dashboard, Disk Location plugin tile: Aurora turns every bay into a small card. This check
// builds the tile as the plugin prints it (disklocation_dashboard.page, pages/devices.php), loads
// the plugin's own disk.css and signals.static.css from a checkout and Aurora's files from this
// working tree. The tile is set up like the one in #48: a row of twelve standing drives and a
// group beside it (the plugin's "float: left"), a group placed on the right, a group of lying
// drives, one standing column, a hidden bay, a group whose name is hidden, and bays in colours
// the user chose in Disk Location (parity purple, data orange, empty grey, cache green).
//
// Aurora's look fails when a bay keeps the plugin's square look, loses the user's colour, has an
// unreadable number, cuts off its dot or number, when a state looks different in the two
// directions, bays overlap, a row does not fit the tile, a group leaves its place, a hidden bay
// shows or an unnamed group gets a "Group" label (#42, #48). The setting "the plugin's own look"
// (class tp-disklocation-plugin) fails when Aurora changes anything in the tile.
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

// Colours a user might give the bays in Disk Location (its colour settings).
const PARITY = '8E44AD';
const DATA = 'EF6441';
const EMPTY = '7C7C7C';
const CACHE = '4CAF50';

/**
 * One bay as devices.php prints it for the Dashboard: name is its group's, direction "h" or
 * "v", orb the state colour (grey for an empty bay), size the plugin's inline tray size,
 * background the bay's colour, hidden for a bay the user hid. Unraid keeps the tooltip in
 * a.info hidden until the pointer is on it; the page's own style does that here.
 */
function bay(name, direction, number, orb, size, background, hidden = false) {
    const look = hidden ? 'border-color: transparent; background-color: transparent' : `background-color: #${background}`;
    const dot = hidden ? '&nbsp;' : `<a href="/Main/Device?name=fixture${number}" class='info'>`
        + `<i class='fa fa-circle orb-disklocation ${orb}-orb-disklocation'></i><span style="text-align: left;">31°C | SMART: Passed | Active</span></a>`;
    return `<div style="order: ${number}"><div class="flex-container-layout_${direction}">`
        + `<div id="bg4-${name}${number}" style="${look}; width: ${size[0]}px; height: ${size[1]}px;">`
        + `<div class="flex-container-start" style="text-align: center;">${dot}</div>`
        + `<div class="flex-container-middle_${direction}" style="padding: 0 0 10px 0;"></div>`
        + `<div class="flex-container-end">${hidden ? '' : `<b>${number}</b>`}</div></div></div></div>`;
}

/**
 * One group as disklocation_dashboard.page prints it: its name (empty when hidden), where it is
 * placed (float), and a grid of bays; bays is a list of [orb, background, hidden].
 */
function group(name, label, float, direction, bays, columns, size) {
    const rows = Math.ceil(bays.length / columns);
    const grid = `grid-template-columns: ${' auto'.repeat(columns)}; grid-template-rows: ${' auto'.repeat(rows)}; grid-auto-flow: column; justify-content: center;`;
    return `<div class="dl-group-wrap" data-name="${name}" style="float: ${float}; vertical-align: top; padding${float === 'none' ? '-bottom: 10px' : '0'};">`
        + `<div style="text-align: center; "><b>${label}</b></div><div class="grid-container" style="${grid}">`
        + bays.map(([orb, background, hidden], index) => bay(name, direction, index + 1, orb, size, background, hidden)).join('')
        + `</div></div>`;
}

const STANDING = [17, 40];
const LYING = [114, 20];
const mainArray = ['green', 'green', 'grey', 'grey', 'green', 'yellow', 'grey', 'green', 'red', 'green', 'grey', 'blue']
    .map((orb, index) => [orb, index < 2 ? PARITY : orb === 'grey' ? EMPTY : DATA]);
const cache = [['grey', EMPTY], ['grey', EMPTY], ['green', CACHE]];
const expansion = [['grey', EMPTY], ['green', DATA], ['grey', EMPTY, true], ['green', DATA]];
const column = [['green', DATA], ['red', DATA], ['grey', EMPTY]];
const tile = group('main', 'Main Array', 'left', 'v', mainArray, 12, STANDING)
    + group('cache', 'Cache', 'left', 'v', cache, 3, STANDING)
    + group('expansion', 'Expansion', 'right', 'h', expansion, 2, LYING)
    + group('column', '', 'none', 'v', column, 1, STANDING);

/** The test page; look 'plugin' sets the class of the setting "the plugin's own look". */
function page(look) {
    return `<!doctype html><html class="Theme--${theme} tp-enhance tp-on-dashboard${look === 'plugin' ? ' tp-disklocation-plugin' : ''}"><head><meta charset="utf-8">
<title>Tower/Dashboard</title>
<style>html { font-size: 62.5%; } body { margin: 0; } #wrap { width: var(--w, 560px); } a.info { position: relative; } a.info > span { display: none; position: absolute; }</style>
<link rel="stylesheet" href="/plugins/Aurora-Theme/styles/theme.css">
<link rel="stylesheet" href="/plugins/Aurora-Theme/styles/enhance.css">
<style>${pluginStyles}</style>
</head><body><div id="wrap"><table class="dashboard"><tbody id="tblDiskLocation" title="Disk Location">
<tr><td><span class="tile-header"><span class="tile-header-left"><i class="icon-disks f32"></i><div class="section">
<h3 class="tile-header-main">Disk Location</h3><span>14 of 22 drives assigned.</span></div></span></span></td></tr>
<tr><td>${tile}</td></tr>
</tbody></table></div>
<script src="/plugins/Aurora-Theme/scripts/enhance.js"></script></body></html>`;
}

/** Serves the test page and Aurora's files (theme.css is the repo's unraid-tapeory.css). */
async function serve(tab) {
    await tab.route('http://aurora.test/**', route => {
        const url = new URL(route.request().url());
        if (url.pathname === '/Dashboard') return route.fulfill({ contentType: 'text/html', body: page(url.searchParams.get('look')) });
        const rel = url.pathname.replace('/plugins/Aurora-Theme/', '');
        const file = rel === 'styles/theme.css' ? path.join(repo, 'unraid-tapeory.css') : path.join(repo, 'plugin/src', rel);
        if (!file.startsWith(repo) || !fs.existsSync(file)) return route.fulfill({ status: 404, body: '' });
        const type = file.endsWith('.css') ? 'text/css' : file.endsWith('.js') ? 'text/javascript' : 'font/woff2';
        return route.fulfill({ contentType: type, body: fs.readFileSync(file) });
    });
}

/** Sets the tile's width and waits two frames, so enhance.js has fitted the groups to it. */
async function setWidth(tab, width) {
    await tab.evaluate(async value => {
        document.getElementById('wrap').style.setProperty('--w', value + 'px');
        for (let frame = 0; frame < 3; frame++) {
            await new Promise(resolve => requestAnimationFrame(resolve));
        }
    }, width);
}

/**
 * In the page, Aurora's look: what is wrong with the bays at the tile's current width (see the
 * list at the top of this file).
 */
function auroraProblems() {
    const problems = [];
    const looks = {};
    const boxes = [];
    const sizes = new Set();
    /** Parses "rgb(r, g, b)" into [r, g, b]. */
    const rgb = colour => (colour.match(/[\d.]+/g) || []).slice(0, 3).map(Number);
    /** Relative luminance (WCAG) of [r, g, b]. */
    const luminance = parts => parts.map(value => value / 255).map(share => (share <= 0.04045 ? share / 12.92 : ((share + 0.055) / 1.055) ** 2.4))
        .reduce((sum, value, index) => sum + value * [0.2126, 0.7152, 0.0722][index], 0);
    for (const card of document.querySelectorAll('#tblDiskLocation [id^="bg4-"]')) {
        const direction = card.parentElement.className.slice(-1);
        const style = getComputedStyle(card);
        const box = card.getBoundingClientRect();
        const name = card.id.slice(4);
        const inline = card.style.backgroundColor;
        if (inline === 'transparent') {
            if (style.borderTopColor !== 'rgba(0, 0, 0, 0)' || style.backgroundColor !== 'rgba(0, 0, 0, 0)') problems.push(`${name}: hidden bay shows (${style.borderTopColor}, ${style.backgroundColor})`);
            continue;
        }
        const state = card.dataset.tpOrbs;
        if (!state) problems.push(`${name}: no state from enhance.js`);
        if (parseFloat(style.borderTopLeftRadius) < 8) problems.push(`${name}: corners not rounded (${style.borderTopLeftRadius})`);
        if (style.backgroundColor !== inline) problems.push(`${name}: background ${style.backgroundColor}, not the user's ${inline}`);
        const number = card.querySelector('.flex-container-end b');
        const [light, dark] = [luminance(rgb(getComputedStyle(number).color)), luminance(rgb(style.backgroundColor))].sort((a, b) => b - a);
        const contrast = (light + 0.05) / (dark + 0.05);
        if (contrast < 4.5) problems.push(`${name}: number contrast ${contrast.toFixed(2)} on ${style.backgroundColor}`);
        if (direction === 'v' ? box.height <= box.width : box.width <= box.height) problems.push(`${name}: ${Math.round(box.width)}x${Math.round(box.height)} for direction ${direction}`);
        for (const part of card.querySelectorAll('i.orb-disklocation, .flex-container-end b')) {
            const inner = part.getBoundingClientRect();
            if (!inner.width || inner.left < box.left - 0.5 || inner.right > box.right + 0.5 || inner.top < box.top - 0.5 || inner.bottom > box.bottom + 0.5) {
                problems.push(`${name}: ${part.tagName === 'I' ? 'dot' : 'number'} outside the bay`);
            }
        }
        const look = [style.borderTopColor, style.opacity, style.boxShadow, getComputedStyle(number).font].join(' | ');
        looks[state] = looks[state] || {};
        looks[state][direction] = look;
        sizes.add(`${direction} ${Math.round(box.width)}x${Math.round(box.height)}`);
        boxes.push({ name, box });
    }
    for (const [state, look] of Object.entries(looks)) {
        if (look.h && look.v && look.h !== look.v) problems.push(`${state}: lying and standing bays differ (${look.h} / ${look.v})`);
    }
    if (sizes.size > 2) problems.push(`bays of one direction differ in size: ${[...sizes].join(', ')}`);
    boxes.forEach((first, index) => boxes.slice(index + 1).forEach(second => {
        const overlap = Math.min(first.box.right, second.box.right) - Math.max(first.box.left, second.box.left) > 0.5
            && Math.min(first.box.bottom, second.box.bottom) - Math.max(first.box.top, second.box.top) > 0.5;
        if (overlap) problems.push(`${first.name} and ${second.name} overlap`);
    }));
    const cell = document.querySelector('#tblDiskLocation .dl-group-wrap').parentElement.getBoundingClientRect();
    for (const { name, box } of boxes) {
        if (box.left < cell.left - 0.5 || box.right > cell.right + 0.5) problems.push(`${name}: outside the tile (${Math.round(box.left)}-${Math.round(box.right)} in ${Math.round(cell.left)}-${Math.round(cell.right)})`);
    }
    for (const wrap of document.querySelectorAll('#tblDiskLocation .dl-group-wrap')) {
        if (getComputedStyle(wrap).float !== wrap.style.float) problems.push(`${wrap.dataset.name}: float ${getComputedStyle(wrap).float}, set to ${wrap.style.float}`);
        const label = wrap.querySelector(':scope > div:first-child > b');
        const before = getComputedStyle(label, '::before').content;
        if (label.textContent === '' && before !== 'none') problems.push(`${wrap.dataset.name}: hidden name shows ${before}`);
        if (label.textContent !== '' && !/Group/.test(before)) problems.push(`${wrap.dataset.name}: no "Group" before the name`);
    }
    if (!boxes.length) problems.push('no bays found');
    return problems;
}

/** In the page, Aurora's look at a wide tile: Main Array and Cache sit side by side, as set. */
function sideBySide() {
    const [main, cache] = ['main', 'cache'].map(name => document.querySelector(`.dl-group-wrap[data-name="${name}"]`).getBoundingClientRect());
    return Math.abs(main.top - cache.top) < 1 && cache.left >= main.right ? [] : ['Main Array and Cache are not side by side'];
}

/** In the page, the plugin's own look: Aurora must leave the tile as the plugin draws it. */
function pluginProblems() {
    const problems = [];
    const tile = document.getElementById('tblDiskLocation');
    if (tile.style.getPropertyValue('--tp-dl-zoom')) problems.push('groups shrunk by Aurora');
    for (const card of tile.querySelectorAll('[id^="bg4-"]')) {
        const style = getComputedStyle(card);
        const name = card.id.slice(4);
        if (card.dataset.tpOrbs || card.dataset.tpInk) problems.push(`${name}: marked by enhance.js`);
        if (parseFloat(style.borderTopLeftRadius) > 1) problems.push(`${name}: corners rounded (${style.borderTopLeftRadius})`);
        if (Math.abs(parseFloat(style.width) - parseFloat(card.style.width)) > 0.5) problems.push(`${name}: ${style.width} wide, the plugin says ${card.style.width}`);
        const inline = card.style.backgroundColor === 'transparent' ? 'rgba(0, 0, 0, 0)' : card.style.backgroundColor;
        if (style.backgroundColor !== inline) problems.push(`${name}: background ${style.backgroundColor}`);
    }
    for (const label of tile.querySelectorAll('.dl-group-wrap > div:first-child > b')) {
        if (getComputedStyle(label, '::before').content !== 'none') problems.push('"Group" added before a group name');
    }
    return problems;
}

const browser = await chromium.launch();
const tab = await browser.newPage({ viewport: { width: 1400, height: 1200 } });
const errors = [];
tab.on('pageerror', error => errors.push(error.message));
await serve(tab);
const problems = [];

await tab.goto('http://aurora.test/Dashboard');
await tab.waitForSelector('#tblDiskLocation [data-tp-orbs]', { state: 'attached', timeout: 10000 }).catch(() => {});
await tab.evaluate(() => document.fonts.ready);
for (const width of [360, 480, 560, 900, 1200]) {
    await setWidth(tab, width);
    for (const problem of await tab.evaluate(auroraProblems)) {
        problems.push(`Aurora's look, ${width} px: ${problem}`);
    }
}
for (const problem of await tab.evaluate(sideBySide)) {
    problems.push(`Aurora's look, 1200 px: ${problem}`);
}
if (shots) {
    fs.mkdirSync(shots, { recursive: true });
    for (const width of [560, 1200]) {
        await setWidth(tab, width);
        await tab.locator('#wrap').screenshot({ path: path.join(shots, `disk-location-${theme}-${width}.png`) });
    }
}

await tab.goto('http://aurora.test/Dashboard?look=plugin');
await tab.evaluate(() => document.fonts.ready);
await setWidth(tab, 560);
for (const problem of await tab.evaluate(pluginProblems)) {
    problems.push(`plugin's own look: ${problem}`);
}
if (shots) {
    await tab.locator('#wrap').screenshot({ path: path.join(shots, `disk-location-${theme}-plugin.png`) });
}
await browser.close();

problems.unshift(...errors.map(message => 'script error: ' + message));
if (problems.length) {
    console.log(`FAIL Disk Location tile, ${theme}:\n  ` + problems.slice(0, 20).join('\n  '));
    process.exit(1);
}
console.log(`ok   Disk Location tile, ${theme}`);
