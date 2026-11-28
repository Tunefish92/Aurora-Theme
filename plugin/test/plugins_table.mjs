// Plugins page: the list must not grow wider than its frame when a plugin's description holds
// text that cannot wrap (a long web address) or a wide code block; the "Uninstall" column with
// the Remove button was pushed out of view. Unraid's table markup (Plugins.page,
// ShowPlugins.php) and its own rule for the columns, with Aurora's theme.css from this working
// tree; UNRAID_WEBGUI (a checkout of unraid/webgui) adds Unraid's real stylesheets.
//
// Usage: node plugin/test/plugins_table.mjs   (THEME=white for the light palette)
import fs from 'node:fs';
import path from 'node:path';
import { repo, loadPlaywright } from './compat_lib.mjs';

const { chromium } = loadPlaywright(repo);
const theme = process.env.THEME === 'white' ? 'white' : 'black';
const webgui = process.env.UNRAID_WEBGUI ? path.join(process.env.UNRAID_WEBGUI, 'emhttp/plugins/dynamix/styles') : '';
const unraidSheets = webgui ? ['default-base', 'default-dynamix'].map(name => `<link rel="stylesheet" href="/webGui/styles/${name}.css">`).join('') : '';

/** One row as ShowPlugins.php prints it. */
function row(id, description) {
    return `<tr id="${id}"><td><a class="list"><i class="fa fa-plug list"></i></a></td>`
        + `<td><span class="desc_readmore" style="display:block">${description}</span> <a href="#">Support Thread</a></td>`
        + `<td>Fixture Author</td><td id="vid-${id}">2026.11.28.1121-dev&nbsp;<span class="fa fa-info-circle fa-fw big blue-text"></span></td>`
        + `<td id="sid-${id}"><span><i class="fa fa-refresh fa-spin fa-fw"></i>&nbsp;checking...</span></td>`
        + `<td><input type="checkbox" class="remove"><input type="button" value="Remove"></td></tr>`;
}
const longAddress = 'https://example.invalid/' + 'a'.repeat(900);
const rows = [
    row('fixture-plain', '<p><strong>Fixture plain</strong></p><p>A short description.</p>'),
    row('fixture-address', `<p><strong>Fixture address</strong></p><p>See ${longAddress} for details.</p>`),
    row('fixture-code', `<p><strong>Fixture code</strong></p><pre><code>${'fixture-command --with-a-long-option '.repeat(30)}</code></pre>`),
];
// Unraid's rule for the columns (default-dynamix.css), in case no checkout is given.
const pageHtml = `<!doctype html><html class="Theme--${theme} Theme--nav-top tp-enhance tp-on-plugins"><head><meta charset="utf-8">
<style>html { font-size: 62.5%; } body { margin: 0; }
.TableContainer { overflow-x: auto; } .TableContainer table { min-width: 1000px; width: 100%; }
table.tablesorter.plugins td:first-child { width: 48px; } table.tablesorter.plugins tr > td + td + td { width: 9%; white-space: nowrap; }
table.tablesorter.plugins td:last-child { width: 9.6rem; padding: 0; }</style>
${unraidSheets}
<link rel="stylesheet" href="/plugins/Aurora-Theme/styles/theme.css">
</head><body><div id="displaybox"><div class="content"><div class="TableContainer">
<table class="unraid tablesorter plugins shift" id="plugin_table"><thead><tr><th></th><th>Plugin</th><th>Author</th><th>Version</th><th>Status</th><th>Uninstall</th></tr></thead>
<tbody id="plugin_list">${rows.join('')}</tbody></table></div></div></div></body></html>`;

const browser = await chromium.launch();
const problems = [];
for (const width of [1920, 1280]) {
    const tab = await browser.newPage({ viewport: { width, height: 900 } });
    await tab.route('http://aurora.test/**', route => {
        const url = new URL(route.request().url());
        if (url.pathname === '/Plugins') return route.fulfill({ contentType: 'text/html', body: pageHtml });
        const file = url.pathname.startsWith('/webGui/styles/') ? path.join(webgui, path.basename(url.pathname))
            : url.pathname === '/plugins/Aurora-Theme/styles/theme.css' ? path.join(repo, 'unraid-tapeory.css')
                : path.join(repo, 'plugin/src', url.pathname.replace('/plugins/Aurora-Theme/', ''));
        if (!fs.existsSync(file) || !fs.statSync(file).isFile()) return route.fulfill({ status: 404, body: '' });
        return route.fulfill({ contentType: file.endsWith('.css') ? 'text/css' : 'font/woff2', body: fs.readFileSync(file) });
    });
    await tab.goto('http://aurora.test/Plugins');
    await tab.evaluate(() => document.fonts.ready);
    const found = await tab.evaluate(() => {
        const frame = document.querySelector('.TableContainer').getBoundingClientRect();
        return [...document.querySelectorAll('#plugin_list tr')].map(line => {
            const button = line.querySelector('input[type="button"]').getBoundingClientRect();
            return { id: line.id, cut: Math.round(button.right - frame.right) };
        }).filter(item => item.cut > 1);
    });
    for (const item of found) problems.push(`${width} px: the Remove button of ${item.id} ends ${item.cut} px past the list's frame`);
    await tab.close();
}
await browser.close();
if (problems.length) {
    console.log(`FAIL plugins table, ${theme}:\n  ` + problems.join('\n  '));
    process.exit(1);
}
console.log(`ok   plugins table, ${theme}`);
