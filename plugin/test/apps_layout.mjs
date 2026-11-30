// Apps tab layout (#41), run by apps_layout.sh against its fake Unraid server (AURORA_APPS, with
// Aurora's LAYOUT there and CA: "release" for the released Community Applications, whose search
// bar is in the page's flow, or "newest" for the repository's code, which pins its parts to the
// window). With the Modern App Store plugin installed, Aurora's heading, the search field, the
// plugin's view switch, the category menu and the app grid must not overlap and must stay
// inside the content area (clear of Aurora's sidebar). Checked in Community Applications' own
// view and in Modern App Store's, at two window widths.
import fs from 'node:fs';
import path from 'node:path';
import { loadPlaywright, repo } from './compat_lib.mjs';

const origin = process.env.AURORA_APPS;
const layout = process.env.LAYOUT || 'sidebar';
const ca = process.env.CA || 'newest';
const shots = process.env.SCREENSHOTS || '';
if (!origin) {
    console.error('Run plugin/test/apps_layout.sh; it starts the server and sets AURORA_APPS.');
    process.exit(2);
}

/** In the page: the boxes of the Apps page's parts and whether Aurora marked the new layout. */
function parts() {
    const box = node => {
        if (!node) return null;
        const rect = node.getBoundingClientRect();
        return rect.width && rect.height ? { left: rect.left, top: rect.top, right: rect.right, bottom: rect.bottom } : null;
    };
    const visible = selector => [...document.querySelectorAll(selector)].find(node => box(node)) || null;
    const display = document.getElementById('displaybox');
    const style = getComputedStyle(display);
    const area = display.getBoundingClientRect();
    // The first card's button row: the gap to the text above it and to the description below.
    let row = null;
    for (const card of document.querySelectorAll('.mainArea .ca_holder')) {
        const button = card.querySelector('.ca_bottomLine .caButton');
        const description = card.querySelector('.cardDescription, .cardDesc');
        const texts = [...card.querySelectorAll('.ca_applicationName, .ca_author, .cardCategory, .ca_categories')].filter(node => node.getBoundingClientRect().height);
        if (!button || !description || !texts.length || !button.getBoundingClientRect().width) continue;
        const above = Math.max(...texts.map(node => node.getBoundingClientRect().bottom));
        row = { above: Math.round(button.getBoundingClientRect().top - above), below: Math.round(description.getBoundingClientRect().top - button.getBoundingClientRect().bottom) };
        break;
    }
    return {
        row,
        marked: document.documentElement.classList.contains('tp-ca-fixed'),
        modern: document.body.classList.contains('asga-active'),
        contentLeft: area.left + parseFloat(style.paddingLeft),
        contentRight: area.right,
        heading: box(document.querySelector('#displaybox > .tp-heading')),
        search: box(visible('#caInlineSearchBox, #searchBox')),
        toggle: box(visible('.asga-toggle')),
        entry: box(visible('.menuItems .caMenuItem')),
        menu: box(document.querySelector('.menuItems')),
        grid: box(document.querySelector('.mainArea')),
        cards: document.querySelectorAll('#asga-view [class*="card"], .mainArea .ca_holder').length,
    };
}

/** In the page: where the buttons in the open app panel's header are, and the description under them. */
function panelHeader() {
    const info = document.querySelector('.ca_popupIconArea > .popupInfo');
    const description = document.querySelector('.popupDescription');
    if (!info || !description) return null;
    const boxes = [...info.querySelectorAll('.caButton')].map(node => node.getBoundingClientRect()).filter(box => box.width);
    return {
        piled: boxes.some((a, first) => boxes.some((b, second) => second > first && a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1)),
        buttonBottom: Math.round(Math.max(...boxes.map(box => box.bottom))),
        buttonRight: Math.round(Math.max(...boxes.map(box => box.right))),
        descriptionTop: Math.round(description.getBoundingClientRect().top),
        right: Math.round(info.getBoundingClientRect().right),
    };
}

const browser = await loadPlaywright(repo).chromium.launch();
const problems = [];
for (const modern of [true, false]) {
    for (const width of [1551, 1280]) {
        const label = `${ca} Community Applications, ${layout} layout, ${modern ? 'Modern App Store view' : "Community Applications' view"}, ${width} px`;
        const context = await browser.newContext({ viewport: { width, height: 900 } });
        if (!modern) await context.addInitScript(() => { try { localStorage.setItem('asga_view_off', '1'); } catch (error) { /* storage blocked */ } });
        const tab = await context.newPage();
        const errors = [];
        tab.on('pageerror', error => errors.push(error.message));
        await tab.goto(origin + '/Apps', { waitUntil: 'load' });
        // Community Applications' disclaimers on first use.
        for (let dialog = 0; dialog < 3; dialog++) await tab.locator('.sweet-alert button.confirm:visible').first().click({ timeout: 4000 }).catch(() => {});
        const ready = await tab.waitForFunction(() => document.querySelector('#asga-view') || document.querySelectorAll('.mainArea .ca_holder').length > 3, null, { timeout: 90000 }).then(() => true, () => false);
        await tab.waitForTimeout(3000);
        const now = await tab.evaluate(parts);
        const fail = message => problems.push(`${label}: ${message}`);
        // Community Applications' own view needs its feed, downloaded anew in each container; when
        // that does not arrive, the layout around the empty grid is still checked.
        if (!ready && modern) fail('no apps appeared within 90 s');
        else if (!ready) console.log(`note ${label}: Community Applications' feed did not load; layout checked without apps`);
        if (ca === 'newest' && !now.marked) fail('Aurora did not recognise the pinned layout (tp-ca-fixed missing)');
        if (now.modern !== modern) fail(`the Modern App Store view is ${now.modern ? 'on' : 'off'}`);
        // In the plugin's view on the released Community Applications Aurora leaves its heading out.
        const expected = modern && ca === 'release' ? ['search', 'toggle', 'entry', 'menu', 'grid'] : ['heading', 'search', 'toggle', 'entry', 'menu', 'grid'];
        for (const name of expected) if (!now[name]) fail(`${name} is not shown`);
        /** Whether two boxes share more than a pixel in both directions. */
        const overlap = (a, b) => Boolean(a && b) && a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1;
        if (overlap(now.search, now.heading)) fail(`the search field (top ${Math.round(now.search.top)}) covers the heading (bottom ${Math.round(now.heading.bottom)})`);
        if (overlap(now.entry, now.heading)) fail('the menu covers the heading');
        if (overlap(now.toggle, now.heading)) fail('the plugin\'s view switch covers the heading');
        if (overlap(now.entry, now.search)) fail('the menu\'s first entry is under the search field');
        if (overlap(now.toggle, now.search)) fail('the plugin\'s view switch covers the search field');
        if (now.entry && now.grid && now.entry.right > now.grid.left + 1) fail(`the menu (right ${Math.round(now.entry.right)}) covers the app grid (left ${Math.round(now.grid.left)})`);
        for (const name of ['search', 'toggle', 'entry', 'grid']) {
            if (now[name] && now[name].left < now.contentLeft - 1) fail(`${name} starts at ${Math.round(now[name].left)} px, left of the content (${Math.round(now.contentLeft)} px), under the sidebar or off the page`);
            if (now[name] && now[name].right > now.contentRight + 1) fail(`${name} runs past the content's right edge`);
        }
        // Community Applications' cards: the buttons keep clear of the text above and the
        // description below, and sit midway between them.
        if (now.row && (now.row.above < 4 || now.row.below < 4)) fail(`a card's buttons touch the text around them (${now.row.above} px above, ${now.row.below} px below)`);
        if (now.row && Math.abs(now.row.above - now.row.below) > 6) fail(`a card's buttons are not centred between the text above and the description (${now.row.above} px above, ${now.row.below} px below)`);
        if (errors.length) fail('script errors: ' + [...new Set(errors)].join('; '));
        if (shots) {
            fs.mkdirSync(shots, { recursive: true });
            await tab.screenshot({ path: path.join(shots, `apps-${ca}-${layout}-${modern ? 'modern' : 'ca'}-${width}.png`) });
        }
        await context.close();
    }
}
// The app panel that opens from a card, at desktop and phone width: its buttons must not pile
// up on each other or run into the description below them (they wrap on a phone).
for (const width of [1551, 390]) {
    const label = `${ca} Community Applications, ${layout} layout, app panel, ${width} px`;
    const context = await browser.newContext({ viewport: { width, height: 900 } });
    await context.addInitScript(() => { try { localStorage.setItem('asga_view_off', '1'); } catch (error) { /* storage blocked */ } });
    const tab = await context.newPage();
    await tab.goto(origin + '/Apps', { waitUntil: 'load' });
    for (let dialog = 0; dialog < 3; dialog++) await tab.locator('.sweet-alert button.confirm:visible').first().click({ timeout: 4000 }).catch(() => {});
    const ready = await tab.waitForFunction(() => document.querySelectorAll('.mainArea .ca_holder').length > 3, null, { timeout: 90000 }).then(() => true, () => false);
    if (!ready) {
        console.log(`note ${label}: Community Applications' feed did not load; panel not checked`);
        await context.close();
        continue;
    }
    await tab.locator('.ca_holder .caButton:visible').first().click();
    const opened = await tab.waitForSelector('.ca_popupIconArea > .popupInfo .caButton', { timeout: 15000 }).then(() => true, () => false);
    await tab.waitForTimeout(1500);
    const panel = opened && await tab.evaluate(panelHeader);
    if (!panel) problems.push(`${label}: the panel did not open`);
    else {
        if (panel.piled) problems.push(`${label}: buttons in the header lie on top of each other`);
        if (panel.buttonBottom > panel.descriptionTop + 1) problems.push(`${label}: the header's buttons (bottom ${panel.buttonBottom}) run into the description (top ${panel.descriptionTop})`);
        if (panel.buttonRight > panel.right + 1) problems.push(`${label}: a header button runs past the panel's right edge`);
    }
    if (shots) await tab.screenshot({ path: path.join(shots, `apps-${ca}-${layout}-panel-${width}.png`) });
    await context.close();
}
await browser.close();
if (problems.length) {
    console.log(`FAIL apps layout, ${ca} Community Applications, ${layout}:\n  ` + problems.join('\n  '));
    process.exit(1);
}
console.log(`ok   apps layout, ${ca} Community Applications, ${layout}`);
