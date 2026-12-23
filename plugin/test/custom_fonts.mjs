// Custom fonts (#50) end to end; run by custom_fonts.sh against the fake Unraid server. On the
// settings page: the "Custom fonts" row shows only with "Custom" chosen, and choosing it and each
// upload first show what custom fonts can and cannot do (Cancel there uploads nothing); a font
// file uploaded there (one of Aurora's own, under a made-up file name) appears in the list with
// the name suggested from its file name; with that name as the text and code font and Apply, the pages
// load it from the flash drive and use it for text, headings (none chosen) and code; deleting
// it empties the list. Also checks the row at phone width and that no script errors happen.
//
// Usage: AURORA_SERVER=http://127.0.0.1:18096 THEME=black node plugin/test/custom_fonts.mjs
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { repo, loadPlaywright } from './compat_lib.mjs';

const origin = process.env.AURORA_SERVER || '';
const theme = process.env.THEME === 'white' ? 'white' : 'black';
const shots = process.env.SCREENSHOTS || '';
if (!origin) {
    console.error('Run plugin/test/custom_fonts.sh; it starts the server and sets AURORA_SERVER.');
    process.exit(2);
}
const settingsUrl = origin + '/Settings/AuroraThemeSettings';

const problems = [];
/** Records a failed expectation. */
const expect = (passed, message) => { if (!passed) problems.push(message); };

// A real font under a file name like the ones font sites hand out.
const work = fs.mkdtempSync(path.join(os.tmpdir(), 'aurora-fonts-'));
const fontFile = path.join(work, 'Fixture_Sans-VariableFont_wght.woff2');
fs.copyFileSync(path.join(repo, 'plugin/src/fonts/space-grotesk-latin-wght-normal.woff2'), fontFile);

/**
 * In the page: the theme's font variables, the fonts the body, a heading and a code block are
 * drawn in, and whether the uploaded font has loaded.
 */
async function fontsInUse() {
    const face = [...document.fonts].find(font => font.family.replace(/"/g, '') === 'Fixture Sans');
    if (face) {
        await face.load().catch(() => {});
    }
    const root = getComputedStyle(document.documentElement);
    const code = document.createElement('pre');
    code.className = 'tp-fonts-probe';
    document.body.append(code);
    const mono = getComputedStyle(code).fontFamily;
    code.remove();
    const heading = document.querySelector('h1, h2, .title, .tp-heading h1, .tp-heading .tp-title');
    return {
        body: root.getPropertyValue('--tp-font-body').trim(),
        heading: root.getPropertyValue('--tp-font-heading').trim(),
        mono: root.getPropertyValue('--tp-font-mono').trim(),
        bodyFont: getComputedStyle(document.body).fontFamily,
        headingFont: heading ? getComputedStyle(heading).fontFamily : '',
        preFont: mono,
        loaded: face ? face.status : 'none',
        style: Boolean(document.getElementById('aurora-fonts')),
    };
}

const browser = await loadPlaywright(repo).chromium.launch();
const context = await browser.newContext({ viewport: { width: 1400, height: 1000 } });
const tab = await context.newPage();
const errors = [];
// Unraid's own Dashboard script leaves this when the page is left: the fake server has no Unraid
// API, so its power subscription is never set up. Not Aurora's.
const unraidErrors = [/^cpuPowerSubscription is not defined/];
tab.on('pageerror', error => { if (!unraidErrors.some(pattern => pattern.test(error.message))) errors.push(error.message); });

try {
    await tab.goto(settingsUrl, { waitUntil: 'networkidle' });
    const row = tab.locator('#tft-fonts');
    expect(!(await row.isVisible()), 'the Custom fonts row shows while "Aurora" is chosen');
    await tab.selectOption('#tft-font', 'custom');
    expect(await row.isVisible(), 'the Custom fonts row does not show after choosing "Custom"');
    // Choosing "Custom" explains the limits in Unraid's dialog, with an OK button only.
    const dialog = tab.locator('.sweet-alert.showSweetAlert, .sweet-alert.visible');
    await dialog.waitFor({ state: 'visible', timeout: 5000 }).catch(() => {});
    const limits = await tab.locator('.sweet-alert ul.tft-font-limits li').allTextContents();
    expect(limits.length === 5 && limits.some(line => line.includes('2 MB')) && limits.some(line => /variable font/i.test(line)), `choosing "Custom" shows the limits [${limits.join(' | ')}]`);
    expect(!(await tab.locator('.sweet-alert button.cancel').isVisible()), 'the limits dialog after choosing "Custom" has a Cancel button');
    if (shots) {
        fs.mkdirSync(shots, { recursive: true });
        await tab.screenshot({ path: path.join(shots, `custom-fonts-limits-${theme}.png`) });
    }
    await tab.click('.sweet-alert button.confirm');
    await dialog.waitFor({ state: 'hidden', timeout: 5000 }).catch(() => {});
    expect(await tab.locator('#tft-font-none').isVisible(), '"None yet" does not show without uploaded fonts');

    // Upload: the name is suggested from the file name.
    await tab.setInputFiles('#tft-font-file', fontFile);
    expect(await tab.inputValue('#tft-font-name') === 'Fixture Sans', `the suggested name is "${await tab.inputValue('#tft-font-name')}", not "Fixture Sans"`);
    // Upload asks first, with the same limits: Cancel uploads nothing, Upload goes ahead.
    await tab.click('#tft-font-send');
    await dialog.waitFor({ state: 'visible', timeout: 5000 }).catch(() => {});
    expect((await tab.locator('.sweet-alert ul.tft-font-limits li').count()) === 5, 'Upload does not show the limits first');
    await tab.click('.sweet-alert button.cancel');
    await dialog.waitFor({ state: 'hidden', timeout: 5000 }).catch(() => {});
    await tab.waitForTimeout(500);
    expect(!(await tab.locator('#tft-font-files li').count()), 'Cancel in the limits dialog still uploaded the font');
    await tab.click('#tft-font-send');
    await dialog.waitFor({ state: 'visible', timeout: 5000 }).catch(() => {});
    await tab.click('.sweet-alert button.confirm');
    await tab.locator('#tft-font-files li').first().waitFor({ timeout: 10000 }).catch(() => {});
    const listed = await tab.locator('#tft-font-files li span').allTextContents();
    expect(listed.join() === 'Fixture Sans', `after the upload the list shows [${listed}]`);
    expect(/Fixture Sans/.test(await tab.textContent('#tft-font-note')), `the note after the upload reads "${await tab.textContent('#tft-font-note')}"`);
    expect(await tab.locator('#tft-font-list option[value="Fixture Sans"]').count() === 1, 'the uploaded font is not offered in the name fields');

    // Choose it for text and code, leave headings empty, Apply.
    await tab.fill('input[name="font_text"]', 'Fixture Sans');
    await tab.fill('input[name="font_mono"]', 'fixture sans');
    if (shots) {
        await row.screenshot({ path: path.join(shots, `custom-fonts-settings-${theme}.png`) });
    }
    const apply = tab.locator('input[name="#apply"]');
    expect(await apply.isEnabled(), 'Apply stays disabled after the fonts were changed');
    await Promise.all([tab.waitForResponse(response => response.url().includes('/update.php'), { timeout: 15000 }).catch(() => null), apply.click()]);
    await tab.waitForTimeout(500);

    for (const page of ['/Settings/AuroraThemeSettings', '/Dashboard', '/Docker']) {
        await tab.goto(origin + page, { waitUntil: 'networkidle' });
        const fonts = await tab.evaluate(fontsInUse);
        expect(fonts.style, `${page}: no #aurora-fonts style after Apply`);
        expect(fonts.body.startsWith('"Fixture Sans"'), `${page}: --tp-font-body is ${fonts.body}`);
        expect(fonts.heading === 'var(--tp-font-body)' || fonts.heading.startsWith('"Fixture Sans"'), `${page}: --tp-font-heading is ${fonts.heading}`);
        expect(fonts.mono.startsWith('"fixture sans"'), `${page}: --tp-font-mono is ${fonts.mono}`);
        expect(/Fixture Sans/.test(fonts.bodyFont), `${page}: the body is drawn in ${fonts.bodyFont}`);
        expect(!fonts.headingFont || /Fixture Sans/i.test(fonts.headingFont), `${page}: the heading is drawn in ${fonts.headingFont}`);
        expect(fonts.loaded === 'loaded', `${page}: the uploaded font is ${fonts.loaded}, not loaded`);
    }
    await tab.goto(settingsUrl, { waitUntil: 'networkidle' });
    expect(await tab.locator('#tft-fonts').isVisible(), 'the Custom fonts row does not show with "Custom" saved');
    expect(await tab.inputValue('input[name="font_text"]') === 'Fixture Sans', 'the text font was not saved');

    // Phone width: the row fits.
    await tab.setViewportSize({ width: 390, height: 900 });
    await tab.waitForTimeout(200);
    const overflow = await tab.evaluate(() => {
        const box = document.getElementById('tft-fonts');
        return [box, ...box.querySelectorAll('*')].filter(node => node.getBoundingClientRect().right > document.documentElement.clientWidth + 1).map(node => node.tagName + '.' + node.className);
    });
    expect(!overflow.length, `at 390 px these stick out on the right: ${overflow.join(', ')}`);
    if (shots) {
        await tab.locator('#tft-fonts').screenshot({ path: path.join(shots, `custom-fonts-settings-${theme}-phone.png`) });
    }
    await tab.setViewportSize({ width: 1400, height: 1000 });

    // Delete.
    await tab.click('#tft-font-files .tft-font-delete');
    await tab.locator('#tft-font-none').waitFor({ state: 'visible', timeout: 10000 }).catch(() => {});
    expect(!(await tab.locator('#tft-font-files li').count()), 'the font is still listed after Delete');
    expect(await tab.locator('#tft-font-none').isVisible(), '"None yet" does not show after Delete');

    // Back to the theme's fonts, so the next run starts clean.
    await tab.fill('input[name="font_text"]', '');
    await tab.fill('input[name="font_mono"]', '');
    await tab.selectOption('#tft-font', 'aurora');
    await Promise.all([tab.waitForResponse(response => response.url().includes('/update.php'), { timeout: 15000 }).catch(() => null), tab.click('input[name="#apply"]')]);
    await tab.waitForTimeout(500);
    await tab.goto(origin + '/Dashboard', { waitUntil: 'networkidle' });
    const reset = await tab.evaluate(fontsInUse);
    expect(!reset.style && reset.body.startsWith('"Inter"'), `with "Aurora" again the text font is ${reset.body}`);
    expect(reset.mono.startsWith('ui-monospace'), `with "Aurora" again the code font is ${reset.mono}`);
} catch (error) {
    problems.push(String(error && error.stack || error));
}
expect(!errors.length, `script errors: ${errors.join(' | ')}`);
await browser.close();
fs.rmSync(work, { recursive: true, force: true });
console.log(problems.length ? `FAIL custom fonts, ${theme}:\n  ${problems.join('\n  ')}` : `ok   custom fonts, ${theme}`);
process.exit(problems.length ? 1 : 0);
