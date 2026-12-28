// File manager editor (Browse, open a text file): Ace assumes every character is as wide as
// the one it measured, and puts the cursor there. When a rule of the theme gave its text another
// font, letter spacing or ligatures, the cursor drifted to the right of the clicked letter, more
// the further along the line (#53). This check opens Unraid's editor as Templates.php writes it,
// with Ace from a checkout of unraid/webgui and Aurora's stylesheets from this working tree, in
// Chromium and Firefox, and compares where Ace puts each column with where the letters are.
//
// Usage: UNRAID_WEBGUI=/path/to/webgui node plugin/test/file_editor.mjs
//        (THEME=white for the light palette, SCREENSHOTS=dir to save the editor)
import fs from 'node:fs';
import path from 'node:path';
import { repo, loadPlaywright, requireCheckout } from './compat_lib.mjs';

const playwright = loadPlaywright(repo);
const theme = process.env.THEME === 'white' ? 'white' : 'black';
const shots = process.env.SCREENSHOTS || '';
const webgui = path.join(requireCheckout('UNRAID_WEBGUI', 'emhttp/plugins/dynamix/javascript/ace/ace.js',
    'Set UNRAID_WEBGUI to a checkout of https://github.com/unraid/webgui'), 'emhttp/plugins/dynamix');

// A YAML file like the one in the report, with a long line to click into.
const text = [
    'services:',
    '  fixture-app-1:',
    '    image: example.invalid/fixture-app-1:latest',
    '    environment:',
    '      - FIXTURE_SETTING_WITH_A_LONG_NAME=some value that runs far along the line ---> end',
    '      - "fi" "fl" "ff" -> => != === <= >= www iiiiiiiiii mmmmmmmmmm',
].join('\n');

/** Unraid's page with the editor in the file manager's dialog, in the given layout. */
function pageHtml(layout) {
    const sheets = ['styles/default-base.css', 'styles/default-dynamix.css', `styles/themes/${theme}.css`, 'sheets/Browse.css']
        .map(name => `<link rel="stylesheet" href="/webGui/${name}">`).join('');
    return `<!doctype html><html class="Theme--${theme} Theme--nav-top tp-enhance tp-on-browse${layout === 'sidebar' ? ' tp-sidebar' : ''}"><head><meta charset="utf-8">
<style>html { font-size: 62.5%; } body { margin: 0; }</style>
${sheets}
<link rel="stylesheet" href="/plugins/Aurora-Theme/styles/theme.css">
<link rel="stylesheet" href="/plugins/Aurora-Theme/styles/enhance.css">
${layout === 'sidebar' ? '<link rel="stylesheet" href="/plugins/Aurora-Theme/styles/layout-sidebar.css">' : ''}
</head><body><div id="displaybox"><div class="content"><div class="title"><span class="left">Browse</span></div></div></div>
<div class="ui-dialog ui-widget ui-widget-content ui-front" style="position:fixed;top:40px;left:40px;width:900px;height:420px">
<div class="ui-dialog-titlebar ui-widget-header"><span class="ui-dialog-title">fixture.yaml</span></div>
<div id="dfm_dialogWindow" class="ui-dialog-content ui-widget-content" style="position:relative;height:340px">
<style>div#dfm_editor{position:absolute;top:0;bottom:0;left:0;right:0}</style><div id="dfm_editor"></div></div></div>
<script src="/webGui/javascript/ace/ace.js"></script>
<script>var editor = ace.edit('dfm_editor'); editor.setOptions({ showPrintMargin: false, fontSize: 13, fontFamily: 'bitstream', theme: 'ace/theme/${theme === 'black' ? 'tomorrow_night' : 'tomorrow'}' });
editor.session.setValue(${JSON.stringify(text)}); window.aceReady = true;</script></body></html>`;
}

/**
 * In the page: for every line, how far the letters drift from the columns Ace places the
 * cursor at (the widest gap, in pixels), and the font the text gets.
 */
function drift() {
    editor.renderer.updateFull(true);
    const renderer = editor.renderer;
    const content = document.querySelector('#dfm_editor .ace_content');
    const lines = [...document.querySelectorAll('#dfm_editor .ace_text-layer .ace_line')];
    const result = { font: getComputedStyle(content).fontFamily, width: renderer.characterWidth, lines: [] };
    for (const [row, line] of lines.entries()) {
        const left = line.getBoundingClientRect().left;
        const walker = document.createTreeWalker(line, NodeFilter.SHOW_TEXT);
        let column = 0;
        let worst = 0;
        for (let node = walker.nextNode(); node; node = walker.nextNode()) {
            for (let offset = 0; offset < node.length; offset += 1) {
                const range = document.createRange();
                range.setStart(node, offset);
                range.setEnd(node, offset + 1);
                const box = range.getBoundingClientRect();
                const expected = left + column * renderer.characterWidth;
                worst = Math.max(worst, Math.abs(box.left - expected));
                column += 1;
            }
        }
        result.lines.push({ row, columns: column, drift: Math.round(worst * 10) / 10 });
    }
    return result;
}

const problems = [];
for (const engine of ['chromium', 'firefox']) {
    const browser = await playwright[engine].launch();
    for (const layout of ['top', 'sidebar']) {
        const tab = await browser.newPage({ viewport: { width: 1280, height: 600 } });
        await tab.route('http://aurora.test/**', route => {
            const url = new URL(route.request().url());
            if (url.pathname === '/Browse') {
                return route.fulfill({ contentType: 'text/html', body: pageHtml(layout) });
            }
            const file = url.pathname.startsWith('/webGui/') ? path.join(webgui, url.pathname.replace('/webGui/', ''))
                : url.pathname === '/plugins/Aurora-Theme/styles/theme.css' ? path.join(repo, 'unraid-tapeory.css')
                    : path.join(repo, 'plugin/src', url.pathname.replace('/plugins/Aurora-Theme/', ''));
            if (!fs.existsSync(file) || !fs.statSync(file).isFile()) {
                return route.fulfill({ status: 404, body: '' });
            }
            const type = file.endsWith('.css') ? 'text/css' : file.endsWith('.js') ? 'text/javascript' : 'font/woff2';
            return route.fulfill({ contentType: type, body: fs.readFileSync(file) });
        });
        await tab.goto('http://aurora.test/Browse');
        await tab.waitForFunction(() => window.aceReady);
        await tab.evaluate(() => document.fonts.ready);
        // Ace measures again when a font arrives late; give it the moment it takes.
        await tab.waitForTimeout(400);
        const found = await tab.evaluate(drift);
        for (const line of found.lines) {
            if (line.drift > 1) {
                problems.push(`${engine}, ${layout}: line ${line.row + 1} (${line.columns} letters) drifts up to ${line.drift} px from Ace's columns (font ${found.font})`);
            }
        }
        if (shots) {
            fs.mkdirSync(shots, { recursive: true });
            await tab.screenshot({ path: path.join(shots, `file-editor-${theme}-${engine}-${layout}.png`) });
        }
        await tab.close();
    }
    await browser.close();
}
if (problems.length) {
    console.log(`FAIL file editor, ${theme}:\n  ` + problems.join('\n  '));
    process.exit(1);
}
console.log(`ok   file editor, ${theme} (Chromium and Firefox, top bar and sidebar)`);
