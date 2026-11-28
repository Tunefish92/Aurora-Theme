// Apps tab layout (#41), run by apps_layout.sh against its fake Unraid server (AURORA_APPS, with
// Aurora's LAYOUT there): with Community Applications 2026.11+, which pins its parts to the
// window, Aurora's heading, the search row, the category menu and the app grid must not overlap
// and must stay inside the content area (clear of Aurora's sidebar). Checked in Community
// Applications' own view and in Modern App Store's, at two window widths.
import fs from 'node:fs';
import path from 'node:path';
import { loadPlaywright, repo } from './compat_lib.mjs';

const origin = process.env.AURORA_APPS;
const layout = process.env.LAYOUT || 'sidebar';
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
    return {
        marked: document.documentElement.classList.contains('tp-ca-fixed'),
        modern: document.body.classList.contains('asga-active'),
        contentLeft: area.left + parseFloat(style.paddingLeft),
        contentRight: area.right,
        heading: box(document.querySelector('#displaybox > .tp-heading')),
        search: box(visible('#caInlineSearchBox, #searchBox')),
        entry: box(visible('.menuItems .caMenuItem')),
        menu: box(document.querySelector('.menuItems')),
        grid: box(document.querySelector('.mainArea')),
        cards: document.querySelectorAll('#asga-view [class*="card"], .mainArea .ca_holder').length,
    };
}

const browser = await loadPlaywright(repo).chromium.launch();
const problems = [];
for (const modern of [true, false]) {
    for (const width of [1551, 1280]) {
        const label = `${layout} layout, ${modern ? 'Modern App Store view' : "Community Applications' view"}, ${width} px`;
        const context = await browser.newContext({ viewport: { width, height: 900 } });
        if (!modern) await context.addInitScript(() => { try { localStorage.setItem('asga_view_off', '1'); } catch (error) { /* storage blocked */ } });
        const tab = await context.newPage();
        const errors = [];
        tab.on('pageerror', error => errors.push(error.message));
        await tab.goto(origin + '/Apps', { waitUntil: 'load' });
        // Community Applications' disclaimer on first use.
        await tab.locator('button', { hasText: /^I Understand$/ }).first().click({ timeout: 8000 }).catch(() => {});
        const ready = await tab.waitForFunction(() => document.querySelector('#asga-view') || document.querySelectorAll('.mainArea .ca_holder').length > 3, null, { timeout: 90000 }).then(() => true, () => false);
        await tab.waitForTimeout(3000);
        const now = await tab.evaluate(parts);
        const fail = message => problems.push(`${label}: ${message}`);
        if (!ready) fail('no apps appeared within 90 s (feed not loaded?)');
        if (!now.marked) fail('Aurora did not recognise the pinned layout (tp-ca-fixed missing)');
        if (now.modern !== modern) fail(`the Modern App Store view is ${now.modern ? 'on' : 'off'}`);
        for (const name of ['heading', 'search', 'entry', 'menu', 'grid']) if (!now[name]) fail(`${name} is not shown`);
        if (now.heading && now.search && now.search.top < now.heading.bottom - 1) fail(`the search field (top ${Math.round(now.search.top)}) covers the heading (bottom ${Math.round(now.heading.bottom)})`);
        if (now.heading && now.entry && now.entry.top < now.heading.bottom - 1) fail('the menu covers the heading');
        if (now.search && now.entry && now.entry.top < now.search.bottom - 1 && now.entry.left < now.search.right && now.entry.right > now.search.left) fail('the menu\'s first entry is under the search field');
        if (now.entry && now.grid && now.entry.right > now.grid.left + 1) fail(`the menu (right ${Math.round(now.entry.right)}) covers the app grid (left ${Math.round(now.grid.left)})`);
        for (const name of ['search', 'entry', 'grid']) {
            if (now[name] && now[name].left < now.contentLeft - 1) fail(`${name} starts at ${Math.round(now[name].left)} px, left of the content (${Math.round(now.contentLeft)} px), under the sidebar or off the page`);
            if (now[name] && now[name].right > now.contentRight + 1) fail(`${name} runs past the content's right edge`);
        }
        if (errors.length) fail('script errors: ' + [...new Set(errors)].join('; '));
        if (shots) {
            fs.mkdirSync(shots, { recursive: true });
            await tab.screenshot({ path: path.join(shots, `apps-${layout}-${modern ? 'modern' : 'ca'}-${width}.png`) });
        }
        await context.close();
    }
}
await browser.close();
if (problems.length) {
    console.log(`FAIL apps layout, ${layout}:\n  ` + problems.join('\n  '));
    process.exit(1);
}
console.log(`ok   apps layout, ${layout}`);
