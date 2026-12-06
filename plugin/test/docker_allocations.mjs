// Docker editor, "Show docker allocations": Aurora draws the list with a filter and column
// headings that sort it (#46). This check builds the part of Unraid's Add / Edit Container page
// the view needs (CreateDocker.php: the name field, the network select, #configLocation, the
// Allocations list and the box Unraid fills from it), loads Aurora's files from this working
// tree, and fails when a heading does not sort its column both ways, when the order is lost
// while filtering or after Unraid refills the box, or when the headings do not fit.
//
// Usage: node plugin/test/docker_allocations.mjs
//        (UNRAID_WEBGUI=/path/to/webgui adds Unraid's own stylesheets, as on a server;
//        THEME=white for the light palette, SCREENSHOTS=dir to save the view)
import fs from 'node:fs';
import path from 'node:path';
import { repo, loadPlaywright } from './compat_lib.mjs';

const { chromium } = loadPlaywright(repo);
const theme = process.env.THEME === 'white' ? 'white' : 'black';
const shots = process.env.SCREENSHOTS || '';
const webgui = process.env.UNRAID_WEBGUI ? path.join(process.env.UNRAID_WEBGUI, 'emhttp/plugins/dynamix') : '';

// Made-up containers in the order Unraid would list them: [name, network, address, ports].
const containers = [
    ['fixture-app-1', 'bridge', '192.168.1.10', '8080, 8443'],
    ['fixture-app-10', 'br0', '192.168.1.9', '443'],
    ['fixture-app-2', 'host', '192.168.1.10', '???'],
    ['Fixture-Media', 'br0', '192.168.1.151', '25500, 25501, 25502'],
    ['fixture-vpn', 'container:fixture-app-1', '', '???'],
    ['fixture-db', 'br0', 'invalid IP', '3306'],
    ['fixture-web', 'bridge', '192.168.1.10', '80'],
];
const allocations = containers.map(([name, network, address, ports]) => ({
    Name: name,
    Port: `<span>${network}</span><span>${address}</span><span>${ports}</span>`,
}));

// Unraid's stylesheets in the order DefaultPageLayout.php loads them, when a checkout is given.
const unraidSheets = !webgui ? '<style>html { font-size: 62.5%; }</style>'
    : ['default-fonts', 'font-awesome', 'jquery.ui', 'default-color-palette', 'default-base', 'default-dynamix', `themes/${theme}`]
        .map(name => `<link rel="stylesheet" href="/webGui/styles/${name}.css">`).join('\n');

const html = `<!doctype html><html class="Theme--${theme} Theme--nav-top tp-enhance"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>Tower/UpdateContainer</title>
${unraidSheets}
<link rel="stylesheet" href="/plugins/Aurora-Theme/styles/theme.css">
<link rel="stylesheet" href="/plugins/Aurora-Theme/styles/enhance.css">
<script>var Allocations = ${JSON.stringify(allocations)};</script>
</head><body><div id="displaybox"><div class="content"><form method="POST" autocomplete="off" onsubmit="window.submitted = true; return false">
<dl><dt>Name:</dt><dd><input type="text" name="contName" value="fixture-web"></dd></dl>
<dl><dt>Network Type:</dt><dd><select name="contNetwork"><option value="bridge" selected>Bridge</option><option value="host">Host</option><option value="br0">Custom: br0</option></select></dd></dl>
<div id="configLocation"></div>
<div id="dockerAllocations"></div>
<input type="submit" value="Apply">
</form></div></div>
<script>
// As CreateDocker.php fills the box (makeAllocations with #templateAllocations after Markdown).
function fillAllocations() {
    document.getElementById('dockerAllocations').innerHTML = Allocations.map(function (ct) {
        return '<dl><dt><span class="docker-allocation-dt">&nbsp;</span></dt><dd><span class="docker-allocation-row"><span>' + ct.Name + '</span>' + ct.Port + '</span></dd></dl>';
    }).join('');
}
fillAllocations();
</script>
<script src="/plugins/Aurora-Theme/scripts/enhance.js"></script></body></html>`;

/** Serves the test page, Unraid's stylesheets from the checkout and Aurora's files from the repo. */
async function serve(tab) {
    await tab.route('http://aurora.test/**', route => {
        const url = new URL(route.request().url());
        if (url.pathname === '/Docker/UpdateContainer') return route.fulfill({ contentType: 'text/html', body: html });
        let file = '';
        if (url.pathname.startsWith('/webGui/') && webgui) {
            file = path.join(webgui, url.pathname.slice('/webGui/'.length));
        } else if (url.pathname.startsWith('/plugins/Aurora-Theme/')) {
            const rel = url.pathname.replace('/plugins/Aurora-Theme/', '');
            file = rel === 'styles/theme.css' ? path.join(repo, 'unraid-tapeory.css') : path.join(repo, 'plugin/src', rel);
        }
        if (!file || !file.startsWith(webgui && url.pathname.startsWith('/webGui/') ? webgui : repo) || !fs.existsSync(file) || !fs.statSync(file).isFile()) {
            return route.fulfill({ status: 404, body: '' });
        }
        const type = file.endsWith('.css') ? 'text/css' : file.endsWith('.js') ? 'text/javascript' : 'font/woff2';
        return route.fulfill({ contentType: type, body: fs.readFileSync(file) });
    });
}

/** In the page: the container names in the order the view shows them. */
function shownNames() {
    return [...document.querySelectorAll('#dockerAllocations .tp-alloc-list .tp-alloc-row .tp-alloc-name')].map(name => name.firstChild.textContent);
}

/**
 * In the page: what is wrong with the headings' look. Each must be a plain text button inside
 * the view (no pill, border or gradient from the page's button rules), the sorted one must show
 * its arrow, and nothing may reach past the view's edge.
 */
function headingProblems() {
    const problems = [];
    const view = document.querySelector('#dockerAllocations .tp-alloc').getBoundingClientRect();
    for (const button of document.querySelectorAll('#dockerAllocations .tp-alloc-sort')) {
        const style = getComputedStyle(button);
        const box = button.getBoundingClientRect();
        const name = button.textContent;
        if (!box.width || !box.height) problems.push(`${name}: heading not shown`);
        if (box.left < view.left - 0.5 || box.right > view.right + 0.5) problems.push(`${name}: heading outside the view`);
        if (box.height > 40) problems.push(`${name}: heading ${Math.round(box.height)} px high`);
        if (style.backgroundImage !== 'none' || parseFloat(style.borderTopWidth) > 0) problems.push(`${name}: still looks like a page button (${style.backgroundImage}, border ${style.borderTopWidth})`);
        if (!/rgba\(0, 0, 0, 0\)|transparent/.test(style.backgroundColor)) problems.push(`${name}: background ${style.backgroundColor}`);
        const sorted = button.matches('.tp-sort-up, .tp-sort-down');
        const arrow = getComputedStyle(button, '::after');
        if (sorted && arrow.opacity !== '1') problems.push(`${name}: sorted, but no arrow`);
        if (!sorted && !button.matches(':hover, :focus-visible') && arrow.opacity !== '0') problems.push(`${name}: arrow without being sorted`);
    }
    return problems;
}

const problems = [];
/** Notes a problem when the names shown differ from the expected ones. */
async function expectOrder(tab, step, expected) {
    const names = await tab.evaluate(shownNames);
    if (names.join(' | ') !== expected.join(' | ')) {
        problems.push(`${step}: ${names.join(', ')} (expected ${expected.join(', ')})`);
    }
}

const browser = await chromium.launch();
const tab = await browser.newPage({ viewport: { width: 1400, height: 1000 } });
tab.on('pageerror', error => problems.push('script error: ' + error.message));
await serve(tab);
await tab.goto('http://aurora.test/Docker/UpdateContainer');
await tab.waitForSelector('#dockerAllocations .tp-alloc-list .tp-alloc-row', { timeout: 10000 }).catch(() => {});
await tab.evaluate(() => document.fonts.ready);
const heading = name => tab.locator('#dockerAllocations .tp-alloc-sort', { hasText: name });

if (await tab.locator('#dockerAllocations .tp-alloc-sort').count() !== 4) {
    problems.push('the view has no four sort headings');
} else {
    await expectOrder(tab, 'before sorting (Unraid\'s order)', containers.map(row => row[0]));
    if (await tab.locator('#dockerAllocations .tp-alloc-sort:is(.tp-sort-up, .tp-sort-down)').count()) problems.push('a heading is marked sorted before any click');

    await heading('Container').click();
    await expectOrder(tab, 'Container', ['fixture-app-1', 'fixture-app-2', 'fixture-app-10', 'fixture-db', 'Fixture-Media', 'fixture-vpn', 'fixture-web']);
    if (await heading('Container').getAttribute('aria-label') !== 'Container, sorted ascending') problems.push('Container: no "sorted ascending" label for screen readers');
    await heading('Container').click();
    await expectOrder(tab, 'Container, second click', ['fixture-web', 'fixture-vpn', 'Fixture-Media', 'fixture-db', 'fixture-app-10', 'fixture-app-2', 'fixture-app-1']);
    if (await heading('Container').getAttribute('aria-label') !== 'Container, sorted descending') problems.push('Container: no "sorted descending" label for screen readers');

    // Equal networks stay in name order; "bridge" before "container:..." before "host".
    await heading('Network').click();
    await expectOrder(tab, 'Network', ['fixture-app-10', 'fixture-db', 'Fixture-Media', 'fixture-app-1', 'fixture-web', 'fixture-vpn', 'fixture-app-2']);
    if (await heading('Container').getAttribute('aria-label') !== null) problems.push('Container: still labelled sorted after sorting by Network');

    // Addresses as numbers (…1.9 before …1.10 before …1.151), then text, then none: in both directions.
    await heading('Address').click();
    await expectOrder(tab, 'Address', ['fixture-app-10', 'fixture-app-1', 'fixture-app-2', 'fixture-web', 'Fixture-Media', 'fixture-db', 'fixture-vpn']);
    await heading('Address').click();
    await expectOrder(tab, 'Address, second click', ['fixture-db', 'Fixture-Media', 'fixture-app-1', 'fixture-app-2', 'fixture-web', 'fixture-app-10', 'fixture-vpn']);

    // By the lowest published port; containers without ports last in both directions.
    await heading('Ports').click();
    await expectOrder(tab, 'Ports', ['fixture-web', 'fixture-app-10', 'fixture-db', 'fixture-app-1', 'Fixture-Media', 'fixture-app-2', 'fixture-vpn']);
    await heading('Ports').click();
    await expectOrder(tab, 'Ports, second click', ['Fixture-Media', 'fixture-app-1', 'fixture-db', 'fixture-app-10', 'fixture-web', 'fixture-app-2', 'fixture-vpn']);
    for (const problem of await tab.evaluate(headingProblems)) problems.push(`1400 px: ${problem}`);
    if (shots) {
        fs.mkdirSync(shots, { recursive: true });
        await tab.locator('#dockerAllocations').screenshot({ path: path.join(shots, `docker-allocations-${theme}.png`) });
    }

    // The order holds while the filter changes and when Unraid fills the box again.
    await tab.locator('#dockerAllocations .tp-alloc-search').fill('br0');
    await expectOrder(tab, 'Ports descending with the filter "br0"', ['Fixture-Media', 'fixture-db', 'fixture-app-10']);
    await tab.locator('#dockerAllocations .tp-alloc-search').fill('');
    await tab.evaluate(() => window.fillAllocations());
    await tab.waitForSelector('#dockerAllocations .tp-alloc-list .tp-alloc-row', { timeout: 5000 }).catch(() => {});
    await expectOrder(tab, 'Ports descending after Unraid refilled the box', ['Fixture-Media', 'fixture-app-1', 'fixture-db', 'fixture-app-10', 'fixture-web', 'fixture-app-2', 'fixture-vpn']);
    if (!await tab.locator('#dockerAllocations .tp-alloc-sort.tp-sort-down', { hasText: 'Ports' }).count()) problems.push('Ports: not marked sorted after Unraid refilled the box');
    if (await tab.locator('#dockerAllocations > dl:not([hidden])').count()) problems.push('Unraid\'s own list shows next to the view');
    if (await tab.locator('#dockerAllocations .tp-alloc-self .tp-alloc-name').first().evaluate(name => name.firstChild.textContent).catch(() => '') !== 'fixture-web') problems.push('"This container" is not marked on fixture-web');
    if (await tab.evaluate(() => window.submitted === true)) problems.push('a click on a heading sent the form');

    // Phone width: no columns, the headings are a row of buttons above the cards.
    await tab.setViewportSize({ width: 390, height: 900 });
    for (const problem of await tab.evaluate(headingProblems)) problems.push(`390 px: ${problem}`);
    await heading('Container').click();
    await expectOrder(tab, 'Container at 390 px', ['fixture-app-1', 'fixture-app-2', 'fixture-app-10', 'fixture-db', 'Fixture-Media', 'fixture-vpn', 'fixture-web']);
    if (await tab.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1)) problems.push('390 px: the page scrolls sideways');
    if (shots) await tab.locator('#dockerAllocations').screenshot({ path: path.join(shots, `docker-allocations-${theme}-phone.png`) });
}
await browser.close();
if (problems.length) {
    console.log(`FAIL Docker allocations sorting, ${theme}:\n  ` + problems.slice(0, 14).join('\n  '));
    process.exit(1);
}
console.log(`ok   Docker allocations sorting, ${theme}${webgui ? '' : " (without Unraid's stylesheets)"}`);
