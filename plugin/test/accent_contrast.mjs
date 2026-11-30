// Buttons on the accent gradient (Install on the Apps tab, Check / Start on Main): the text must
// be readable along the whole gradient, not only at its start. This check loads Aurora's
// theme.css and enhance.css from this working tree, draws both buttons, and fails when the text
// has less contrast than 4.5 : 1 against either end of the gradient with the theme's own accent
// in Black and White. With custom accents (include/accent.php, which needs PHP) the text must
// not be harder to read at the gradient's end than on the accent itself.
//
// Usage: node plugin/test/accent_contrast.mjs
//        (PHP="docker run --rm -i -v $PWD:/repo:ro php:8.3-cli php" where PHP is not installed;
//        without PHP the custom accents are left out with a note)
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { repo, loadPlaywright } from './compat_lib.mjs';

const { chromium } = loadPlaywright(repo);
// Made-up accents: dark and light ones, and mid-tones where white and near-black text are close.
const accents = ['#e11d48', '#1e40af', '#facc15', '#34d399', '#7c3aed', '#f97316', '#0f766e', '#ec4899', '#6b7280'];

/**
 * What AuroraTheme.page prints for each custom accent: the text colour and the gradient's end,
 * asked from include/accent.php. Null when PHP cannot be run.
 */
function customAccents() {
    const command = (process.env.PHP || 'php').split(' ');
    const library = command[0] === 'docker' ? '/repo/plugin/src/include/accent.php' : path.join(repo, 'plugin/src/include/accent.php');
    const script = `<?php require ${JSON.stringify(library)}; $out = []; foreach (${JSON.stringify(accents)} as $hex) { $out[$hex] = ['text' => aurora_accent_text($hex), 'end' => aurora_accent_gradient_end($hex)]; } echo json_encode($out);`;
    const run = spawnSync(command[0], command.slice(1), { input: script, encoding: 'utf8' });
    if (run.status !== 0 || !run.stdout.trim().startsWith('{')) return null;
    return JSON.parse(run.stdout);
}

/** The test page for one theme, with the accent's variables as AuroraTheme.page sets them. */
function pageHtml(theme, accentStyle) {
    return `<!doctype html><html class="Theme--${theme} tp-enhance"><head><meta charset="utf-8">
<link rel="stylesheet" href="/plugins/Aurora-Theme/styles/theme.css">
<link rel="stylesheet" href="/plugins/Aurora-Theme/styles/enhance.css">
<style>${accentStyle}</style></head><body>
<div class="tp-ops"><button class="tp-op-primary" id="start">Start</button></div>
<div class="ca_bottomLine"><div class="caButton actionsButton" id="install">Install</div></div>
</body></html>`;
}

/**
 * In the page: for each button the contrast of its text against the first and the last colour
 * of its background gradient (WCAG; colours read back through a canvas, so color-mix() works).
 */
function contrasts() {
    const canvas = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
    /** A CSS colour as its relative luminance. */
    const luminance = colour => {
        canvas.clearRect(0, 0, 1, 1);
        canvas.fillStyle = colour;
        canvas.fillRect(0, 0, 1, 1);
        const channels = [...canvas.getImageData(0, 0, 1, 1).data].slice(0, 3).map(value => {
            const part = value / 255;
            return part <= 0.03928 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4;
        });
        return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
    };
    /** The contrast ratio of two colours. */
    const ratio = (first, second) => {
        const pair = [luminance(first), luminance(second)].sort((a, b) => b - a);
        return (pair[0] + 0.05) / (pair[1] + 0.05);
    };
    const out = {};
    for (const id of ['start', 'install']) {
        const style = getComputedStyle(document.getElementById(id));
        const stops = style.backgroundImage.match(/(rgba?|color|oklab|oklch)\([^()]*\)/g) || [];
        out[id] = stops.length < 2 ? null : { start: ratio(style.color, stops[0]), end: ratio(style.color, stops[stops.length - 1]), text: style.color, stops };
    }
    return out;
}

const custom = customAccents();
if (!custom) console.log('note custom accents left out: PHP could not be run (set PHP)');
const browser = await chromium.launch();
const problems = [];
for (const theme of ['black', 'white']) {
    const cases = [{ name: "the theme's accent", style: '', least: 4.5 }];
    for (const [hex, colours] of Object.entries(custom || {})) {
        const style = `:root:root:root { --tp-primary: ${hex}; --tp-primary-ii: color-mix(in oklab, ${hex} 62%, white); --tp-primary-text: ${colours.text}; --tp-gradient-end: ${colours.end}; }`;
        cases.push({ name: `accent ${hex}`, style, least: 0 });
    }
    for (const scenario of cases) {
        const tab = await browser.newPage();
        await tab.route('http://aurora.test/**', route => {
            const url = new URL(route.request().url());
            if (url.pathname === '/') return route.fulfill({ contentType: 'text/html', body: pageHtml(theme, scenario.style) });
            const rel = url.pathname.replace('/plugins/Aurora-Theme/', '');
            const file = rel === 'styles/theme.css' ? path.join(repo, 'unraid-tapeory.css') : path.join(repo, 'plugin/src', rel);
            if (!file.startsWith(repo) || !fs.existsSync(file)) return route.fulfill({ status: 404, body: '' });
            return route.fulfill({ contentType: file.endsWith('.css') ? 'text/css' : 'font/woff2', body: fs.readFileSync(file) });
        });
        await tab.goto('http://aurora.test/');
        const found = await tab.evaluate(contrasts);
        for (const [id, contrast] of Object.entries(found)) {
            const label = `${theme}, ${scenario.name}, ${id}`;
            if (!contrast) {
                problems.push(`${label}: no gradient behind the button`);
            } else if (scenario.least && Math.min(contrast.start, contrast.end) < scenario.least) {
                problems.push(`${label}: text ${contrast.text} has ${contrast.start.toFixed(2)} : 1 at the start and ${contrast.end.toFixed(2)} : 1 at the end (${contrast.stops.join(' → ')})`);
            } else if (!scenario.least && contrast.end < contrast.start - 0.05) {
                problems.push(`${label}: text is harder to read at the end (${contrast.end.toFixed(2)} : 1) than at the start (${contrast.start.toFixed(2)} : 1)`);
            }
        }
        await tab.close();
    }
}
await browser.close();
if (problems.length) {
    console.log('FAIL accent button contrast:\n  ' + problems.join('\n  '));
    process.exit(1);
}
console.log(`ok   accent button contrast, Black and White${custom ? `, ${accents.length} custom accents` : ''}`);
