// Groups inside groups (#47) on the real Docker and VMs pages of the FolderView3 host
// (fv3_host.mjs) in Aurora's view: nested groups show under their parent, indented, with the
// containers of the groups inside them counted; closing a group hides the groups inside it; the
// header's "groups inside groups" menu nests a group, makes a new one inside it, offers only the
// groups that keep three levels at most, and deleting a group moves the groups inside it up one
// level. Also at phone width, and on the VMs tab.
//
//   FV3=/tmp/fv3 node plugin/test/nested_groups.mjs   (FV3 as for fv3_compat.mjs; UNRAID_WEBGUI,
//   THEME=white and SCREENSHOTS=dir work as there)
//
// Needs Playwright with Chromium and Node 22 or newer. Exits with 1 on any failure.
import fs from 'node:fs';
import path from 'node:path';
import { createFv3Host } from './fv3_host.mjs';
import { loadPlaywright, openWithAurora, repo, requireCheckout } from './compat_lib.mjs';

const fv3 = requireCheckout('FV3', 'src/folder.view3/usr/local/emhttp/plugins/folder.view3/scripts/docker.js', 'Set FV3 to a FolderView3 checkout (see fv3_compat.mjs).');
const theme = process.env.THEME === 'white' ? 'white' : 'black';
const shots = process.env.SCREENSHOTS || '';
const token = 'fixture-csrf-token';

const auroraPage = fs.readFileSync(path.join(repo, 'plugin/src/AuroraTheme.page'), 'utf8');
const auroraViewScript = auroraPage.match(/<\?php if \(\$auroraDockerView === 'aurora'\): \?>\s*([\s\S]*?)<\?php endif; \?>/)[1];

// Media holds Films, which holds Old films (three levels); Tools is on its own. The list is
// stored out of display order on purpose: a group may come before its parent.
const dockerGroups = [
    { name: 'Films', containers: ['fixture-app-2', 'fixture-app-3'], parent: 'Media' },
    { name: 'Media', containers: ['fixture-app-1'], icon: 'fa-film' },
    { name: 'Old films', containers: ['fixture-app-4'], parent: 'Films' },
    { name: 'Tools', containers: ['fixture-app-5'] },
];
const vmGroups = [
    { name: 'Desktops', containers: ['fixture-vm-0'] },
    { name: 'Test desktops', containers: ['fixture-vm-1', 'fixture-vm-2'], parent: 'Desktops' },
];

/** The page head Aurora would write: the groups, the token and the Aurora view switch. */
const aurora = (docker, vm) => ({
    dockerView: { folderView: true, plus: false, mode: 'aurora' },
    head: '<script>window.csrf_token = ' + JSON.stringify(token) + '; window.auroraDockerGroups = ' + JSON.stringify(docker)
        + '; window.auroraVmGroups = ' + JSON.stringify(vm) + "; window.auroraDecimalMark = '.';</script>" + auroraViewScript,
});

const pages = {
    docker: { ready: () => document.getElementById('docker_list')?.classList.contains('tp-ready') && document.querySelectorAll('#docker_list > tr.tp-group').length >= 4 },
    vms: { ready: () => document.querySelectorAll('#kvm_list > tr.tp-group').length >= 2 },
};

/** Stand-in for docker-groups.php: records each save in saves and answers with what was sent. */
function endpoints(saves) {
    return [['**/plugins/Aurora-Theme/include/docker-groups.php**', route => {
        const request = route.request();
        const groups = request.method() === 'POST' ? JSON.parse(new URLSearchParams(request.postData() || '').get('groups') || '[]') : dockerGroups;
        if (request.method() === 'POST') saves.push({ type: request.url().includes('type=vm') ? 'vm' : 'docker', groups });
        return route.fulfill({ contentType: 'application/json', body: JSON.stringify({ groups }) });
    }]];
}

/**
 * In the page: the section headers of a list in order, each with its name, depth, count text,
 * whether it shows, and where its open / close button starts (the indent); and the members
 * under it with whether each shows.
 */
function sections(listId) {
    const list = document.getElementById(listId);
    const result = [];
    for (const row of list.children) {
        if (row.classList.contains('tp-group')) {
            const name = row.querySelector('.tp-group-name');
            const toggle = row.querySelector('.tp-group-toggle');
            result.push({
                name: name.textContent,
                depth: Number(row.style.getPropertyValue('--tp-group-depth') || 0),
                count: row.querySelector('.tp-group-count').textContent,
                shown: row.offsetParent !== null,
                left: Math.round(toggle.getBoundingClientRect().left),
                overflows: row.querySelector('.tp-group-head').scrollWidth > row.querySelector('.tp-group-head').clientWidth + 1,
                members: [],
            });
            continue;
        }
        const link = row.querySelector('td.ct-name .appname, td.vm-name .inner > a');
        if (link && result.length) result[result.length - 1].members.push({ name: link.textContent.trim(), shown: row.offsetParent !== null });
    }
    return result;
}

/** The header row of the group named name. */
const header = (tab, name) => tab.locator('tr.tp-group', { has: tab.locator('.tp-group-name', { hasText: new RegExp('^' + name + '$') }) });

/** Opens a header's "groups inside groups" menu and returns its entries' texts and indents. */
async function nestMenu(tab, name) {
    await header(tab, name).locator('button.tp-group-nest-button').click();
    await tab.locator('.tp-group-menu').waitFor();
    return tab.evaluate(() => [...document.querySelectorAll('.tp-group-menu > li > a')].map(link => ({
        text: link.textContent.trim(),
        depth: Number(link.style.getPropertyValue('--tp-menu-depth') || 0),
        indent: parseFloat(getComputedStyle(link).paddingLeft),
    })));
}

/** The parents of the last save of a kind, by group name ('' for the top level). */
function savedParents(saves, type) {
    const last = saves.filter(save => save.type === type).pop();
    return last ? Object.fromEntries(last.groups.map(group => [group.name, group.parent || ''])) : null;
}

const problems = [];
/** Records a failed expectation. */
const expect = (passed, message) => { if (!passed) problems.push(message); };

const browser = await loadPlaywright(fv3).chromium.launch();
const host = await createFv3Host(fv3, { folders: 4, members: 12, vms: 6, vmFolders: 2 });
const count = { members: 12, vms: 6 };
if (shots) fs.mkdirSync(shots, { recursive: true });

// Docker tab.
{
    const saves = [];
    const { context, tab, errors } = await openWithAurora(browser, { ...pages.docker, name: 'docker', url: `${host.origin}/docker` }, count, aurora(dockerGroups, vmGroups), endpoints(saves));
    let shown = await tab.evaluate(sections, 'docker_list');
    const order = shown.map(section => section.name + ':' + section.depth).join(', ');
    expect(order === 'Media:0, Films:1, Old films:2, Tools:0, Ungrouped:0', `Docker: sections are ${order}`);
    const byName = Object.fromEntries(shown.map(section => [section.name, section]));
    expect(byName.Media?.members.map(member => member.name).join() === 'fixture-app-1', `Docker: under Media's header: ${byName.Media?.members.map(member => member.name)}`);
    expect(byName.Films?.members.map(member => member.name).join() === 'fixture-app-2,fixture-app-3', `Docker: under Films' header: ${byName.Films?.members.map(member => member.name)}`);
    expect(/^4 containers/.test(byName.Media?.count || ''), `Docker: Media counts "${byName.Media?.count}", not its 4 containers with the groups inside`);
    expect(/^3 containers/.test(byName.Films?.count || ''), `Docker: Films counts "${byName.Films?.count}"`);
    expect(byName.Films?.left > byName.Media?.left && byName['Old films']?.left > byName.Films?.left, 'Docker: nested groups are not indented one step per level');
    expect(byName.Tools?.left === byName.Media?.left, 'Docker: Tools is not at the top level\'s indent');
    if (shots) await tab.locator('#docker_containers').screenshot({ path: path.join(shots, `nested-groups-docker-${theme}.png`) });

    // Every change in the list redraws it (a container's busy mark while it restarts, Unraid's
    // reload after an action). Open sections stay open through any number of redraws: "Ungrouped"
    // flipped between shown and hidden on each one.
    for (let pass = 1; pass <= 3; pass++) {
        await tab.evaluate(() => document.querySelector('#docker_list td.ct-name').append(document.createTextNode('')));
        await tab.waitForTimeout(150);
        const hiddenRows = (await tab.evaluate(sections, 'docker_list')).flatMap(section => section.members.filter(member => !member.shown).map(member => `${section.name}/${member.name}`));
        expect(!hiddenRows.length, `Docker: after redraw ${pass} these containers of open sections are hidden: ${hiddenRows.join(', ')}`);
    }

    // A group header's icon strip follows the rows' icons: Unraid swaps an icon that fails to load
    // for its "no image" icon, and the strip kept the first icon it saw until the next start or
    // stop. A container whose icon is a font icon shows that icon, not "no image".
    await tab.evaluate(() => {
        const cell = name => [...document.querySelectorAll('#docker_list td.ct-name')].find(td => td.querySelector('.appname')?.textContent.trim() === name);
        cell('fixture-app-2').querySelector('img.img').setAttribute('src', '/plugins/dynamix.docker.manager/images/fixture-app-2-icon.png');
        const glyph = document.createElement('i');
        glyph.className = 'fa fa-cube img';
        cell('fixture-app-3').querySelector('img.img').replaceWith(glyph);
    });
    await tab.waitForTimeout(200);
    const strip = await tab.evaluate(() => Object.fromEntries([...document.querySelectorAll('#docker_list .tp-app-icon')].map(icon => [icon.dataset.name, icon.querySelector('img')?.getAttribute('src') || icon.querySelector('i')?.className || ''])));
    expect(/fixture-app-2-icon\.png$/.test(strip['fixture-app-2'] || ''), `Docker: the strip keeps fixture-app-2's old icon after it changed: ${strip['fixture-app-2']}`);
    expect(strip['fixture-app-3'] === 'fa fa-cube', `Docker: the strip shows "${strip['fixture-app-3']}" for fixture-app-3's font icon`);

    // A server where Unraid's fallback picture is missing (question.png answers 404), with the
    // onerror older Unraid versions give each icon (no this.onerror=null): every failure set
    // question.png again, hundreds of requests a second, and the icons flickered. Aurora ends it
    // with its own placeholder after the first failure. A tab of its own, so question.png is
    // missing from the start (a loaded copy would come from the browser's cache).
    {
        let questionRequests = 0;
        const missing = ['**/dynamix.docker.manager/images/question.png*', route => { questionRequests++; return route.fulfill({ status: 404, body: '' }); }];
        const broken = await openWithAurora(browser, { ...pages.docker, name: 'docker', url: `${host.origin}/docker` }, count, aurora(dockerGroups, vmGroups), [...endpoints([]), missing]);
        await broken.tab.waitForTimeout(500);
        const before = questionRequests;
        await broken.tab.evaluate(() => {
            const image = [...document.querySelectorAll('#docker_list td.ct-name')].find(td => td.querySelector('.appname')?.textContent.trim() === 'fixture-app-1').querySelector('img.img');
            image.setAttribute('onerror', "this.src='/plugins/dynamix.docker.manager/images/question.png';");
            image.setAttribute('src', '/state/plugins/dynamix.docker.manager/images/fixture-app-1-missing-icon.png?1');
        });
        await broken.tab.waitForTimeout(1500);
        const icons = await broken.tab.evaluate(() => [...document.querySelectorAll('#docker_list td.ct-name img.img')].map(image => image.getAttribute('src')));
        expect(questionRequests - before <= 2, `Docker: with question.png missing, ${questionRequests - before} requests for it in 1.5 s (Unraid's fallback loops)`);
        const notPlaceholder = icons.filter(src => !/^data:image\/svg\+xml,/.test(src || ''));
        expect(!notPlaceholder.length, `Docker: with question.png missing these icons show no placeholder: ${notPlaceholder.join(', ')}`);
        if (shots) await broken.tab.locator('#docker_containers').screenshot({ path: path.join(shots, `missing-icons-docker-${theme}.png`) });
        await broken.context.close();
    }

    // Closing Media hides the groups inside it and their containers; Tools stays.
    await header(tab, 'Media').locator('button.tp-group-toggle').click();
    await tab.waitForTimeout(300);
    shown = Object.fromEntries((await tab.evaluate(sections, 'docker_list')).map(section => [section.name, section]));
    expect(shown.Media?.shown && !shown.Films?.shown && !shown['Old films']?.shown, 'Docker: closing Media does not hide Films and Old films');
    expect([...shown.Media.members, ...shown.Films.members, ...shown['Old films'].members].every(member => !member.shown), 'Docker: closing Media leaves containers of its groups shown');
    expect(shown.Tools?.shown && shown.Tools.members.every(member => member.shown), 'Docker: closing Media hides Tools');
    await header(tab, 'Media').locator('button.tp-group-toggle').click();
    await tab.waitForTimeout(300);
    shown = Object.fromEntries((await tab.evaluate(sections, 'docker_list')).map(section => [section.name, section]));
    expect(shown.Films?.shown && shown['Old films']?.members.every(member => member.shown), 'Docker: opening Media again does not show the groups inside');

    // Media holds three levels: it cannot move into another group, but being at the top it can
    // take a new group inside.
    let menu = await nestMenu(tab, 'Media');
    expect(menu.map(entry => entry.text).join('|') === 'New group inside "Media"…', `Docker: Media's menu offers ${menu.map(entry => entry.text).join(', ')}`);
    await tab.keyboard.press('Escape');

    // Old films is on the third level: no group inside it, back to the top level is offered.
    menu = await nestMenu(tab, 'Old films');
    expect(!menu.some(entry => /^New group inside/.test(entry.text)), 'Docker: a group on the third level offers a new group inside it');
    expect(menu.some(entry => entry.text === 'Move to the top level'), 'Docker: Old films does not offer the top level');
    expect(menu.some(entry => entry.text === 'Into "Films"'), 'Docker: Old films\' menu does not show its parent');
    await tab.keyboard.press('Escape');

    // Tools can go into Media or Films (it then sits on level 3), not into Old films (level 4).
    menu = await nestMenu(tab, 'Tools');
    const targets = menu.filter(entry => /^Into /.test(entry.text));
    expect(targets.map(entry => entry.text).join('|') === 'Into "Media"|Into "Films"', `Docker: Tools can move ${targets.map(entry => entry.text).join(', ')}`);
    expect(targets[1]?.indent > targets[0]?.indent, 'Docker: Films is not indented under Media in the menu');
    if (shots) await tab.screenshot({ path: path.join(shots, `nested-groups-menu-${theme}.png`) });
    await tab.locator('.tp-group-menu a', { hasText: 'Into "Films"' }).click();
    await tab.waitForTimeout(300);
    expect(savedParents(saves, 'docker')?.Tools === 'Films', `Docker: moving Tools into Films saved parent "${savedParents(saves, 'docker')?.Tools}"`);
    shown = await tab.evaluate(sections, 'docker_list');
    expect(shown.map(section => section.name + ':' + section.depth).join(', ') === 'Media:0, Films:1, Old films:2, Tools:2, Ungrouped:0', `Docker: after the move sections are ${shown.map(section => section.name + ':' + section.depth).join(', ')}`);

    // Back to the top level.
    await nestMenu(tab, 'Tools');
    await tab.locator('.tp-group-menu a', { hasText: 'Move to the top level' }).click();
    await tab.waitForTimeout(300);
    expect(savedParents(saves, 'docker')?.Tools === '', 'Docker: "Move to the top level" did not save Tools at the top');

    // A new group inside Tools.
    await nestMenu(tab, 'Tools');
    await tab.locator('.tp-group-menu a', { hasText: 'New group inside "Tools"' }).click();
    await tab.locator('.tp-modal input.tp-modal-input').fill('Scripts');
    await tab.locator('.tp-modal button.tp-modal-primary').click();
    await tab.waitForTimeout(300);
    expect(savedParents(saves, 'docker')?.Scripts === 'Tools', `Docker: the new group was saved with parent "${savedParents(saves, 'docker')?.Scripts}"`);

    // A container's folder menu lists the groups indented under their parent.
    await tab.locator('#docker_list tr', { has: tab.locator('.appname', { hasText: /^fixture-app-7$/ }) }).locator('button[aria-label^="Group for"]').click();
    const folderMenu = await tab.evaluate(() => [...document.querySelectorAll('.tp-group-menu > li > a')].map(link => [link.textContent.trim(), Number(link.style.getPropertyValue('--tp-menu-depth') || 0)]));
    const depths = Object.fromEntries(folderMenu);
    expect(depths.Media === 0 && depths.Films === 1 && depths['Old films'] === 2 && depths.Scripts === 1, `Docker: the folder menu's levels are ${JSON.stringify(depths)}`);
    await tab.locator('.tp-group-menu a', { hasText: /^\s*Old films$/ }).click();
    await tab.waitForTimeout(300);
    const joined = saves.filter(save => save.type === 'docker').pop().groups.find(group => group.name === 'Old films');
    expect(joined?.containers.includes('fixture-app-7'), 'Docker: choosing a nested group in the folder menu did not put the container in it');

    // Deleting Films: Old films moves up into Media, Films' containers become ungrouped.
    await header(tab, 'Films').locator('button[aria-label^="Delete group"]').click();
    const message = await tab.locator('.tp-modal .tp-modal-message').textContent();
    expect(/groups inside it move up one level/.test(message), `Docker: deleting Films says "${message}"`);
    await tab.locator('.tp-modal button.tp-modal-danger').click();
    await tab.waitForTimeout(300);
    const parents = savedParents(saves, 'docker');
    expect(parents && !('Films' in parents) && parents['Old films'] === 'Media', `Docker: after deleting Films the parents are ${JSON.stringify(parents)}`);
    shown = await tab.evaluate(sections, 'docker_list');
    const ungrouped = shown.find(section => section.name === 'Ungrouped');
    expect(['fixture-app-2', 'fixture-app-3'].every(name => ungrouped?.members.some(member => member.name === name)), 'Docker: Films\' containers are not ungrouped after deleting it');
    expect(!errors.length, 'Docker: script errors: ' + errors.join('; '));
    await context.close();
}

// Phone width: nested headers fit and keep their indent.
{
    const { context, tab, errors } = await openWithAurora(browser, { ...pages.docker, name: 'docker', url: `${host.origin}/docker` }, count, aurora(dockerGroups, vmGroups), endpoints([]), { width: 390, height: 800 });
    const shown = Object.fromEntries((await tab.evaluate(sections, 'docker_list')).map(section => [section.name, section]));
    expect(shown['Old films']?.left > shown.Films?.left && shown.Films?.left > shown.Media?.left, 'Phone: nested groups are not indented');
    expect(Object.values(shown).every(section => !section.overflows), 'Phone: a group header is wider than the list');
    expect(await tab.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), 'Phone: the page scrolls sideways');
    if (shots) await tab.locator('#docker_containers').screenshot({ path: path.join(shots, `nested-groups-phone-${theme}.png`) });
    expect(!errors.length, 'Phone: script errors: ' + errors.join('; '));
    await context.close();
}

// VMs tab.
{
    const saves = [];
    const { context, tab, errors } = await openWithAurora(browser, { ...pages.vms, name: 'vms', url: `${host.origin}/vms` }, count, aurora(dockerGroups, vmGroups), endpoints(saves));
    let shown = await tab.evaluate(sections, 'kvm_list');
    const order = shown.map(section => section.name + ':' + section.depth).join(', ');
    expect(order === 'Desktops:0, Test desktops:1, Ungrouped:0', `VMs: sections are ${order}`);
    expect(/^3 VMs/.test(shown[0]?.count || ''), `VMs: Desktops counts "${shown[0]?.count}"`);
    expect(shown[1]?.left > shown[0]?.left, 'VMs: Test desktops is not indented');
    await header(tab, 'Desktops').locator('button.tp-group-toggle').click();
    await tab.waitForTimeout(300);
    shown = await tab.evaluate(sections, 'kvm_list');
    expect(!shown[1]?.shown && shown[1]?.members.every(member => !member.shown), 'VMs: closing Desktops does not hide Test desktops and its VMs');
    await header(tab, 'Desktops').locator('button.tp-group-toggle').click();
    await tab.waitForTimeout(300);
    await nestMenu(tab, 'Test desktops');
    await tab.locator('.tp-group-menu a', { hasText: 'Move to the top level' }).click();
    await tab.waitForTimeout(300);
    expect(savedParents(saves, 'vm')?.['Test desktops'] === '', 'VMs: "Move to the top level" was not saved as a VM group');
    if (shots) await tab.locator('#kvm_table').screenshot({ path: path.join(shots, `nested-groups-vms-${theme}.png`) });
    expect(!errors.length, 'VMs: script errors: ' + errors.join('; '));
    await context.close();
}

host.server.close();
await browser.close();
if (problems.length) {
    console.log(`FAIL nested groups, ${theme}:\n  ` + problems.join('\n  '));
    process.exit(1);
}
console.log(`ok   nested groups, ${theme}`);
