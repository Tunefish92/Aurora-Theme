// Translations (#44), end to end; run by translations.sh against the fake Unraid server set to
// a made-up language in which every text of the theme reads "⟦Text⟧". Opens the theme's pages
// and fails when
//   - a text of the theme (plugin/lang/template.json) still shows in English: as an element's
//     text, a tooltip, an accessible name, a placeholder or a label drawn by a stylesheet.
//     Unraid prints some of the same words itself ("Array", "Memory"); what the same page shows
//     with the theme switched off (?aurora=off) counts as Unraid's;
//   - a placeholder ("{0}") is left in a text, or a bracket is shown as "&#x27E6;" (escaped twice);
//   - a page shows next to nothing in the made-up language (the translations did not load).
//
// With LOCALE set to a real language (zh_CN) the server shows that language: the pages are
// then checked for script errors, leftover placeholders and texts of the theme that still
// read English, and the pictures (SCREENSHOTS) are for looking at the layout.
//
// Usage: AURORA_SERVER=http://127.0.0.1:18094 LAYOUT=sidebar node plugin/test/translations.mjs
import fs from 'node:fs';
import path from 'node:path';
import { repo, loadPlaywright } from './compat_lib.mjs';

const origin = process.env.AURORA_SERVER || '';
const layout = process.env.LAYOUT || 'sidebar';
const shots = process.env.SCREENSHOTS || '';
if (!origin) {
    console.error('Run plugin/test/translations.sh; it starts the server and sets AURORA_SERVER.');
    process.exit(2);
}
const locale = process.env.LOCALE && process.env.LOCALE !== 'xx_XX' ? process.env.LOCALE : '';
// Texts a real language leaves as they are (names such as "WebUI"): not "still English".
const sameInBoth = new Set(!locale ? [] : Object.entries(JSON.parse(fs.readFileSync(path.join(repo, 'plugin/src/lang', locale + '.json'), 'utf8')))
    .filter(([text, translation]) => text === translation).map(([text]) => text));
const template = Object.keys(JSON.parse(fs.readFileSync(path.join(repo, 'plugin/lang/template.json'), 'utf8')));

// The pages, how many bracketed texts each must show at least, and what the theme adds there
// when it knows which tab it is on. Unraid translates the menu ("设置" for Settings), so these
// go missing when the theme takes the tab's name from the menu's text. The Dashboard's fourth
// summary figure is the array's, read from a sentence Unraid translates.
const subtitle = '.tp-heading .tp-subtitle';
const pages = [
    ['/Dashboard', 10, [subtitle, '#tp-dashboard-summary .tp-summary-item:nth-child(4)']], ['/Main', 3, [subtitle]], ['/Docker', 10, [subtitle]], ['/Plugins', 2, [subtitle]],
    ['/Settings/AuroraThemeSettings', 40, ['.tp-heading .tp-eyebrow']], ['/Stats', 10, [subtitle]], ['/Tools', 2, [subtitle, '.tp-panel-search']],
];

/**
 * In the page: every text a person can meet: text nodes, tooltips, accessible names,
 * placeholders, button values and the labels stylesheets draw before and after elements.
 */
function shownTexts() {
    const found = new Set();
    const add = text => { const clean = String(text || '').replace(/\s+/g, ' ').trim(); if (clean) found.add(clean); };
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
        const parent = walker.currentNode.parentElement;
        if (parent && !['SCRIPT', 'STYLE', 'NOSCRIPT', 'TEMPLATE'].includes(parent.tagName)) add(walker.currentNode.nodeValue);
    }
    for (const node of document.body.querySelectorAll('*')) {
        for (const name of ['title', 'aria-label', 'placeholder', 'data-tip']) if (node.hasAttribute(name)) add(node.getAttribute(name));
        if (node.tagName === 'INPUT' && ['button', 'submit'].includes(node.type)) add(node.value);
        for (const pseudo of ['::before', '::after']) {
            const content = getComputedStyle(node, pseudo).content;
            if (content && content.startsWith('"') && /[A-Za-z]{3}/.test(content)) add(content.slice(1, -1).replace(/"\s*"/g, ''));
        }
    }
    return [...found];
}

const browser = await loadPlaywright(repo).chromium.launch();
const problems = [];
for (const [address, least, parts] of pages) {
    const texts = {};
    let absent = [];
    const errors = [];
    for (const mode of ['off', 'on']) {
        const context = await browser.newContext({ viewport: { width: 1551, height: 900 } });
        const tab = await context.newPage();
        if (mode === 'on') tab.on('pageerror', error => errors.push(error.message));
        await tab.goto(origin + address + '?aurora=' + mode, { waitUntil: 'load' });
        await tab.waitForTimeout(mode === 'on' ? 4000 : 1500);
        texts[mode] = await tab.evaluate(shownTexts);
        if (mode === 'on') absent = await tab.evaluate(selectors => selectors.filter(selector => !document.querySelector(selector)), parts);
        if (mode === 'on' && shots) {
            fs.mkdirSync(shots, { recursive: true });
            await tab.screenshot({ path: path.join(shots, `lang-${locale ? locale + '-' : ''}${layout}${address.replace(/\//g, '-')}.png`), fullPage: true });
        }
        await context.close();
    }
    const unraid = new Set(texts.off);
    const label = `${layout} layout, ${address}`;
    const english = texts.on.filter(text => template.includes(text) && !unraid.has(text) && !sameInBoth.has(text));
    for (const text of english) problems.push(`${label}: still English: "${text}"`);
    for (const selector of absent) problems.push(`${label}: ${selector} is missing (the theme did not recognise the tab, or could not read Unraid's translated text)`);
    if (errors.length) problems.push(`${label}: script errors: ${[...new Set(errors)].join('; ')}`);
    if (locale) {
        // A real language: Unraid's own texts hold no "{0}", so any on the page is the theme's.
        for (const text of texts.on.filter(entry => /\{\d\}/.test(entry) && !unraid.has(entry))) problems.push(`${label}: a placeholder is left in "${text.slice(0, 90)}"`);
        continue;
    }
    for (const text of texts.on.filter(entry => /\{\d\}/.test(entry) && entry.includes('⟦'))) problems.push(`${label}: a placeholder is left in "${text.slice(0, 90)}"`);
    for (const text of texts.on.filter(entry => /&(#x27E6|#10214|amp|lt|quot|apos);/i.test(entry) && entry.includes('⟦'))) problems.push(`${label}: escaped twice: "${text.slice(0, 90)}"`);
    const translated = texts.on.filter(text => text.includes('⟦')).length;
    if (translated < least) problems.push(`${label}: only ${translated} texts in the made-up language, at least ${least} expected`);
}
await browser.close();
if (problems.length) {
    console.log(`FAIL translations${locale ? ' (' + locale + ')' : ''}, ${layout}:\n  ` + problems.join('\n  '));
    process.exit(1);
}
console.log(`ok   translations${locale ? ' (' + locale + ')' : ''}, ${layout}: ${pages.length} pages`);
