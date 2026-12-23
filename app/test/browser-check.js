#!/usr/bin/env node
'use strict';
// Headless-browser check of the browser edition at 1440 and 390 px. Serves app/dist at /app/ (as on bengkel.io),
// records every network request, and mocks the AI providers (never a real key, never a real provider).
//   PLAYWRIGHT=/path/to/playwright-core CHROMIUM=/path/to/chrome node app/test/browser-check.js [screenshots-dir]
const http = require('node:http');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const Z = require('../src/lib/zip');

const DIST = path.join(__dirname, '..', 'dist');
const shots = process.argv[2] || null;
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml' };
const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'bengkel-check-'));
const FAKE_KEY = 'sk-ant-' + 'FAKEKEYFORTESTS' + '0'.repeat(16);

const server = http.createServer((req, res) => {
  const u = new URL(req.url, 'http://x');
  let rel = u.pathname;
  if (rel === '/') { res.writeHead(200, { 'content-type': 'text/html' }); return res.end('<h1>landing</h1>'); }
  if (!rel.startsWith('/app/')) { res.writeHead(404); return res.end(); }
  rel = rel.slice(5) || 'index.html'; if (rel === '') rel = 'index.html';
  const f = path.join(DIST, path.normalize(rel).replace(/^(\.\.[/\\])+/, ''));
  if (!f.startsWith(DIST) || !fs.existsSync(f)) { res.writeHead(404); return res.end('nope'); }
  res.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' }); res.end(fs.readFileSync(f));
});

const results = [];
const check = (name, ok, extra = '') => { results.push({ name, ok: !!ok }); console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${extra ? ' — ' + extra : ''}`); };

async function run(browser, base, w, hgt) {
  const tag = `${w}`;
  const ctx = await browser.newContext({ viewport: { width: w, height: hgt }, deviceScaleFactor: 1, acceptDownloads: true, colorScheme: 'light' });
  const page = await ctx.newPage();
  const errors = [], requests = [], providerCalls = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error' || /Content Security Policy/i.test(m.text())) { if (!/status of 401/.test(m.text())) errors.push(m.text()); } }); // the 401 is the mocked rejected key
  page.on('request', (r) => requests.push(r.url()));
  // Mock providers. Record what was sent so we can check the key and the brain text go only there.
  await page.route('https://api.anthropic.com/**', async (route) => {
    const req = route.request();
    providerCalls.push({ url: req.url(), headers: req.headers(), body: JSON.parse(req.postData() || '{}') });
    await route.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' },
      body: JSON.stringify({ model: 'claude-mock', content: [{ type: 'text', text: 'Mock answer about Alpha.' }], usage: { input_tokens: 1200, output_tokens: 300 } }) });
  });
  await page.route('https://api.openai.com/**', (route) => route.abort());
  const shot = async (name) => { if (shots) await page.screenshot({ path: path.join(shots, `${tag}-${name}.png`), fullPage: false }); };
  page.setDefaultTimeout(6500);
  page.on('dialog', (d) => d.accept());
  const click = (name) => page.getByRole('button', { name, exact: true }).click();
  const loaded = async (p = page) => p.waitForSelector('.ws-project-name');
  const dismiss = async () => {
    await page.keyboard.press('Escape');
    await page.locator('dialog[open]').waitFor({ state: 'detached' });
  };
  const settings = async (p = page, focus) => {
    await p.evaluate((section) => { BKWorkspace.settings(section); }, focus);
    await p.waitForSelector('dialog[open] #bk-dlg-h');
  };
  const project = page.locator('.ws-project-name');
  const assertFit = async (name) => {
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    check(`${tag}: ${name} fits the width`, overflow <= 0, `${overflow}px`);
  };
  await page.goto(`${base}/app/`);
  await loaded();
  check(`${tag}: a clean browser opens the editable sample`, await project.innerText() === 'Kopi Club' && await page.locator('.ws-project').isVisible());
  check(`${tag}: sample preview and status are unobtrusive`, await page.evaluate(() => !BKStore.io.list().length && !document.querySelector('.bk-host')));
  await assertFit('sample');
  await shot('sample');

  // The UI covers creating a project and card, advancing it, and viewing the map.
  // Use the host hooks for Markdown and legacy task interoperability.
  if (await page.locator('.ws-start').isVisible()) await page.locator('.ws-start').click();
  else { await page.locator('.ws-project').click(); await click('New project'); }
  await page.getByLabel('Project name', { exact: true }).fill('Alpha');
  await click('Create project');
  await page.waitForSelector('.ws-project-name:has-text("Alpha")');
  check(`${tag}: project creation leaves the sample out of storage`, await page.evaluate(() => BengkelBrowser.benches().length === 1 && !BKStore.io.get('kopi-club/menu.md')));
  const result = await page.evaluate(async () => {
    const { brain, benches, store, route } = BengkelBrowser;
    const a = benches()[0];
    const files = Object.keys(brain.files(a));
    const found = await brain.appendDecisions(a, { at: new Date().toISOString(), source: 'you', items: [
      'Ship on Fridays', 'use token: ghp_' + 'x'.repeat(36) + ' for CI',
    ] });
    const decision = store.io.get('alpha/decisions.md');
    const b = await BKWorkspace.createProject('Beta');
    await brain.writeNote(b, 'beta/launch-plan.md', '# Draft');
    await brain.writeNote(b, 'beta/launch-plan.md', '# Launch\n\nSee [[context]], [[alpha/decisions]] and [[Some outside page]].\n');
    const g = await route('GET', '/api/brains/graph');
    const t = await route('POST', '/api/tasks', { project: a.id, title: 'Write the pitch', detail: 'Two pages, no jargon.' });
    return { files, found, decision, g, t, edited: brain.readNote(b, 'beta/launch-plan.md').text };
  });
  check(`${tag}: context, decisions and log are created`, result.files.join('/') === 'context/decisions/log');
  check(`${tag}: token redaction is reported`, result.found.length === 1);
  check(`${tag}: decision saved, no token`, result.decision.includes('Ship on Fridays') && !result.decision.includes('ghp_') && result.decision.includes('[redacted'));
  check(`${tag}: note created and edited`, result.edited.includes('alpha/decisions') && !result.edited.includes('Draft'));
  const graphMatches = g => g.nodes.filter((n) => n.kind === 'project').length === 2 && g.nodes.filter((n) => n.kind === 'note').length === 7 && g.nodes.filter((n) => n.kind === 'outside').length === 1 && g.edges.filter((e) => e.kind === 'link').length >= 3;
  check(`${tag}: cross-project and external note links are preserved`, graphMatches(result.g));
  check(`${tag}: new task starts in To do`, result.t.status === 'upcoming');
  await page.reload(); await loaded();
  check(`${tag}: projects survive a reload (IndexedDB)`, await page.evaluate(() => BengkelBrowser.benches().length === 2));
  await page.waitForSelector('[data-lane="upcoming"] .ws-task');
  await page.locator('.ws-task .ws-title').click();
  await page.waitForSelector('.ws-editor');
  check(`${tag}: editor shows the task title and notes`, await page.locator('.ws-editor').evaluate(el => [...el.querySelectorAll('input,textarea')].some(e => e.value === 'Two pages, no jargon.')));
  await assertFit('task editor');
  await shot('task');
  await dismiss();
  await page.locator('[data-lane="upcoming"] .ws-advance').click();
  await page.locator('[data-lane="running"] .ws-advance').click();
  await page.waitForSelector('[data-lane="built"] .ws-task');
  check(`${tag}: completed task appears in Done`, await page.locator('[data-lane="built"] .ws-title').innerText() === 'Write the pitch');
  check(`${tag}: task history kept after moves`, await page.evaluate(() => BKWorkspace.read('alpha').cards[0].events.length >= 3));
  const log = await page.evaluate(() => BKStore.io.get('alpha/log.md'));
  check(`${tag}: log records created, in progress, built`, /\| created \|/.test(log) && /in progress/.test(log) && /built/.test(log));
  await shot('board');
  await page.locator('.ws-more').click();
  await click('Project map');
  await page.waitForSelector('.ws-map .bk-node');
  check(`${tag}: project map displays both projects and notes`, await page.locator('.ws-map .bk-node.is-project').count() === 2 && await page.locator('.ws-map .bk-node.is-note').count() === 7);
  await assertFit('project map');
  await shot('map');
  await click('List');
  check(`${tag}: map list view includes both projects`, await page.locator('.nt-directory section:visible').count() === 2);
  await dismiss();

  const openAssistant = async () => {
    if (await page.locator('.ws-ai').isVisible()) await page.locator('.ws-ai').click();
    else {
      await page.locator('.ws-more').click();
      await click('Ask AI or copy a brief');
    }
    await page.waitForSelector('dialog.as-dialog');
  };
  await openAssistant();
  check(`${tag}: starting the assistant without a key sends nothing`, providerCalls.length === 0 && await page.getByRole('button', { name: 'Add API key' }).isVisible());
  await click('Add API key');
  await page.waitForSelector('dialog #bk-dlg-h');
  check(`${tag}: chat settings focus API key and exclude all-project sharing`, await page.getByLabel('API key').evaluate(el => el === document.activeElement) && !(await page.locator('#bk-s-chat').locator('..').innerText()).includes('all benches'));
  await shot('settings');
  await page.getByLabel('API key').fill(FAKE_KEY);
  await page.getByLabel('Input price').fill('3'); await page.getByLabel('Output price').fill('15');
  await click('Save');
  await page.waitForSelector('dialog .bk-status:has-text("Chat is on")');
  const lsAfterSave = await page.evaluate(() => JSON.stringify(Object.entries(localStorage)));
  check(`${tag}: key kept in memory only by default`, !lsAfterSave.includes('FAKEKEY') && !lsAfterSave.includes('bengkel.key'));
  await page.keyboard.press('Escape');
  await page.locator('#bk-dlg-h').waitFor({ state: 'detached' });
  check(`${tag}: Escape returns to the assistant`, await page.locator('.as-dialog').isVisible());
  await click('Ask a question');
  const send = async (msg) => {
    await page.getByLabel('Message', { exact: true }).fill(msg);
    await click('Send');
  };
  await send('What should I do next?');
  await page.waitForSelector('.as-reply textarea');
  const meta = await page.locator('.as-status').innerText();
  check(`${tag}: reply shows tokens and spend`, /1,200 in \/ 300 out tokens/.test(meta) && /about \$0\.0081/.test(meta), meta);
  const call = providerCalls[0];
  check(`${tag}: provider receives the supplied key directly`, call?.headers['x-api-key'] === FAKE_KEY && call.url === 'https://api.anthropic.com/v1/messages' && providerCalls.length === 1);
  check(`${tag}: task titles, projects and notes stay local by default`, !/Alpha|Ship on Fridays|Write the pitch/.test(JSON.stringify(call?.body)));
  await page.locator('.as-picker > summary').click();
  await page.getByLabel('Write the pitch', { exact: true }).check();
  await send('What about this card?');
  await page.waitForSelector('.as-reply textarea');
  const shared = JSON.stringify(providerCalls[1]?.body);
  check(`${tag}: only the selected card was shared`, shared.includes('Write the pitch') && !/Ship on Fridays|ghp_|Beta/.test(shared));
  const hosts = [...new Set(requests.map((u) => new URL(u).host))].sort();
  check(`${tag}: only the page and chosen provider contacted`, hosts.every((x) => x === new URL(base).host || x === 'api.anthropic.com'), hosts.join(', '));
  await shot('chat');

  await page.unroute('https://api.anthropic.com/**');
  await page.route('https://api.anthropic.com/**', (route) => route.fulfill({ status: 401, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ error: { message: `invalid key ${FAKE_KEY}` } }) }));
  await send('again');
  await page.waitForSelector('.as-status:has-text("did not accept the key")');
  check(`${tag}: a rejected key shows a fixed message`, !(await page.locator('.as-status').innerText()).includes('FAKEKEY'));
  await click('AI settings');
  await page.getByLabel('Provider', { exact: true }).selectOption('openai');
  await page.getByLabel('API key').fill('sk-' + 'FAKEKEYFOROPENAITESTS' + '0'.repeat(16));
  await click('Save');
  await page.keyboard.press('Escape');
  await page.locator('#bk-dlg-h').waitFor({ state: 'detached' });
  const otherReq = page.waitForRequest('https://api.openai.com/v1/chat/completions');
  await page.route('https://api.openai.com/**', (route) => route.fulfill({ status: 200, json: { choices: [{ message: { content: 'Second provider reply' } }] } }));
  await send('New question');
  const otherBody = (await otherReq).postDataJSON();
  check(`${tag}: new provider gets no prior chat`, otherBody.messages.length === 2 && !/What about this card|Mock answer/.test(JSON.stringify(otherBody)));
  await page.waitForSelector('.as-reply textarea');
  await dismiss();
  await settings(page, 'chat');
  await page.getByLabel('Provider', { exact: true }).selectOption('anthropic');
  await page.getByLabel('API key').fill(FAKE_KEY); await page.getByLabel(/Remember the key/).check(); await click('Save');
  await page.waitForSelector('dialog .bk-status:has-text("Chat is on")');
  check(`${tag}: "remember" stores key only in localStorage`, (await page.evaluate(() => localStorage.getItem('bengkel.key') || '')).includes('FAKEKEY'));
  await page.reload(); await loaded();
  await openAssistant();
  check(`${tag}: the assistant recognizes the remembered key`, await page.locator('.as-send').isVisible());
  await dismiss();
  await settings(page, 'chat');
  check(`${tag}: settings recognizes the remembered key`, (await page.locator('dialog[open].bk-dialog').innerText()).includes('Chat is on'));
  await click('Forget key');
  check(`${tag}: Forget key clears memory and localStorage`, (await page.evaluate(() => localStorage.getItem('bengkel.key'))) === null && (await page.locator('dialog[open].bk-dialog').innerText()).includes('Chat is off'));
  await dismiss();

  // key must not be in the stored notes (IndexedDB) either
  const idbDump = await page.evaluate(async () => new Promise((res) => { const r = indexedDB.open('bengkel-browser'); r.onsuccess = () => { const t = r.result.transaction('files').objectStore('files').getAll(); t.onsuccess = () => res(JSON.stringify(t.result)); }; }));
  check(`${tag}: the key is not in the stored notes`, !idbDump.includes('FAKEKEY') && idbDump.includes('Ship on Fridays'));

  // ---- export, then import into a fresh browser profile ----
  await settings();
  const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Export all projects (zip)' }).click()]);
  const zipPath = path.join(temp, `bk-export-${w}.zip`); await dl.saveAs(zipPath);
  const entries = await Z.readZip(new Uint8Array(fs.readFileSync(zipPath)));
  const names = entries.map((e) => e.path).sort();
  check(`${tag}: export zip has one folder per bench with context, decisions, log, notes`, ['alpha/context.md', 'alpha/decisions.md', 'alpha/log.md', 'beta/context.md', 'beta/launch-plan.md'].every((n) => names.includes(n)), names.join(', '));
  check(`${tag}: export contains no key`, !entries.some((e) => e.text.includes('FAKEKEY')));
  const exported = new Map(entries.map(e => [e.path, e.text]));
  check(`${tag}: the archive contains the decision and task history`, /Ship on Fridays/.test(exported.get('alpha/decisions.md')) && /built/.test(exported.get('alpha/log.md')));
  check(`${tag}: the exported draft retains its project and external links`, exported.get('beta/launch-plan.md').includes('[[context]], [[alpha/decisions]] and [[Some outside page]]'));

  // a fresh browser profile imports it
  const ctx2 = await browser.newContext({ viewport: { width: w, height: hgt } });
  const page2 = await ctx2.newPage();
  page2.setDefaultTimeout(6500);
  await page2.goto(`${base}/app/`); await loaded(page2);
  await settings(page2, 'import');
  await page2.locator('input[type=file][accept*=zip]').setInputFiles(zipPath);
  await page2.getByRole('button',{name:'Restore as new',exact:true}).click();
  await page2.waitForSelector('dialog .bk-status:has-text("Imported 2 projects")');
  await page2.keyboard.press('Escape');
  check(`${tag}: a fresh browser imports the zip with notes and links`, graphMatches(await page2.evaluate(() => BengkelBrowser.route('GET', '/api/brains/graph'))));
  const tasks2 = await page2.evaluate(async () => (await (await window.BengkelHost.fetch('/api/state')).json()).tasks.map((t) => `${t.title}:${t.status}`));
  check(`${tag}: imported bench keeps its task board`, tasks2.join() === 'Write the pitch:built', tasks2.join());
  // importing the same zip again does not overwrite: benches are added next to the old ones
  await settings(page2, 'import');
  await page2.locator('input[type=file][accept*=zip]').setInputFiles(zipPath);
  await page2.getByRole('button',{name:'Restore as new',exact:true}).click();
  await page2.waitForSelector('dialog .bk-status:has-text("as alpha-2")');
  check(`${tag}: importing again keeps the existing benches (new ids, no overwrite)`, true);
  const independent = await page2.evaluate(async () => {
    const { route, benches, importEntries, store } = window.BengkelBrowser;
    const prev = benches().find((p) => p.id === 'alpha').tasks[0];
    const next = benches().find((p) => p.id === 'alpha-2').tasks[0];
    await route('POST', `/api/tasks/${next.id}/start`);
    const original = benches().find((p) => p.id === 'alpha').tasks[0];
    const id = 'a'.repeat(40);
    await store.io.put(`${id}/.bengkel-bench.json`, '{"removed":true}');
    await store.io.put(`${id}/context.md`, 'hidden');
    await importEntries([{ path: `${id}/context.md`, text: 'copy' }]);
    return prev.id !== next.id && original.status === 'built' && store.io.get(`${id}/context.md`) === 'hidden'
      && store.io.get(`${id.slice(0, 38)}-2/context.md`) === 'copy';
  });
  check(`${tag}: imported tasks are independent and maximum-length ids preserve hidden folders`, independent);
  // a hostile zip is refused
  const evil = path.join(temp, 'evil.zip'); fs.writeFileSync(evil, Z.makeZip([{ path: '../../escape/context.md', text: 'x' }]));
  await page2.locator('input[type=file][accept*=zip]').setInputFiles(evil);
  await page2.waitForSelector('dialog .bk-status:has-text("unsafe path")');
  check(`${tag}: a zip with a path-traversal entry is refused`, true);
  await page2.evaluate(() => { localStorage.setItem('other-project', 'untouched'); localStorage.setItem('bengkel.theme', 'dark'); });
  page2.once('dialog', (d) => d.accept());
  await Promise.all([page2.waitForEvent('load'), page2.getByRole('button', { name: 'Erase everything in this browser' }).click()]);
  await page2.locator('.bh').waitFor();
  check(`${tag}: erase clears only Bengkel data`, await page2.evaluate(() => localStorage.getItem('other-project') === 'untouched' && !localStorage.getItem('bengkel.theme') && !window.BengkelBrowser.benches().length));
  await ctx2.close();

  // ---- folder backend (File System Access API) against a real directory handle: OPFS stands in for the picker ----
  await page.keyboard.press('Escape').catch(() => {});
  const f = await page.evaluate(async () => {
    const root = await navigator.storage.getDirectory();
    const dir = await root.getDirectoryHandle('picked', { create: true });
    dir.queryPermission = async () => 'granted'; dir.requestPermission = async () => 'granted';
    window.showDirectoryPicker = async () => dir;
    return true;
  });
  void f;
  await settings();
  await page.getByRole('button', { name: 'Use a folder on this computer…' }).click();
  await page.waitForSelector('dialog .bk-status:has-text("copied in")');
  const disk = await page.evaluate(async () => {
    const root = await navigator.storage.getDirectory(), out = [];
    const walk = async (d, p) => { for await (const [n, h] of d.entries()) { if (h.kind === 'directory') await walk(h, `${p}${n}/`); else out.push(p + n); } };
    await walk(await root.getDirectoryHandle('picked'), ''); return out.sort();
  });
  check(`${tag}: folder backend writes plain Markdown in the bench layout`, ['alpha/context.md', 'alpha/decisions.md', 'alpha/log.md', 'beta/launch-plan.md'].every((n) => disk.includes(n)), disk.join(', '));
  await page.keyboard.press('Escape');
  await page.evaluate(async () => BengkelBrowser.brain.appendDecisions({id:'alpha'}, { at:new Date().toISOString(), items:['Written through to the folder'] }));
  const onDisk = await page.evaluate(async () => { const root = await navigator.storage.getDirectory(); const d = await (await root.getDirectoryHandle('picked')).getDirectoryHandle('alpha'); return (await (await d.getFileHandle('decisions.md')).getFile()).text(); });
  check(`${tag}: a new decision is written through to the folder`, onDisk.includes('Written through to the folder'));
  // edited outside the app, picked up when the tab is shown again
  await page.evaluate(async () => { const root = await navigator.storage.getDirectory(); const d = await (await root.getDirectoryHandle('picked')).getDirectoryHandle('beta'); const w = await (await d.getFileHandle('from-outside.md', { create: true })).createWritable(); await w.write('# outside\n\n[[context]]\n'); await w.close(); });
  // Headless Chromium crashes when an OPFS handle is read back from IndexedDB (a real picked folder is fine), so the
  // test hands the app the handle itself. Everything after that (permission check, load, write-through) is the app's code.
  await page.addInitScript(() => {
    for (const k of ['queryPermission', 'requestPermission']) if (!FileSystemDirectoryHandle.prototype[k]) FileSystemDirectoryHandle.prototype[k] = async () => 'granted';
    let store; Object.defineProperty(window, 'BKStore', { configurable: true, get: () => store, set: (v) => { v.loadHandle = async () => (await navigator.storage.getDirectory()).getDirectoryHandle('picked'); store = v; } });
  });
  await page.reload(); await loaded();
  const fromFolder = await page.evaluate(async () => (await (await window.BengkelHost.fetch('/api/brains/graph')).json()).nodes.filter((n) => n.kind === 'note').map((n) => n.path));
  check(`${tag}: after a reload the folder is reopened and a file added outside the app shows up`, fromFolder.includes('beta/from-outside.md') && fromFolder.includes('alpha/decisions.md'), fromFolder.join(','));
  const tasksFolder = await page.evaluate(async () => (await (await window.BengkelHost.fetch('/api/state')).json()).tasks.map((t) => t.title));
  check(`${tag}: the task board came back from the folder too`, tasksFolder.join() === 'Write the pitch', tasksFolder.join());

  // ---- layout, a11y basics ----
  await assertFit('restored project');
  const unlabelled = await page.evaluate(() => [...document.querySelectorAll('input,textarea,select')].filter((e) => e.type !== 'file' && !e.labels?.length && !e.getAttribute('aria-label')).map((e) => e.id || e.outerHTML.slice(0, 60)));
  check(`${tag}: every field has a label`, unlabelled.length === 0, unlabelled.join(' '));
  await settings();
  const unlabelled2 = await page.evaluate(() => [...document.querySelectorAll('dialog input,dialog textarea,dialog select')].filter((e) => e.type !== 'file' && !e.labels?.length && !e.getAttribute('aria-label')).map((e) => e.outerHTML.slice(0, 60)));
  check(`${tag}: every field in Settings has a label`, unlabelled2.length === 0, unlabelled2.join(' '));
  const small = await page.evaluate(() => [...document.querySelectorAll('dialog button, dialog input:not([type=file]):not([type=checkbox]), dialog select')].filter((e) => e.getBoundingClientRect().height < 40).map((e) => e.textContent || e.id));
  check(`${tag}: Settings controls are at least 40px tall`, small.length === 0, small.join(','));
  const dw = await page.evaluate(() => { const d = document.querySelector('dialog'); return d.scrollWidth - d.clientWidth; });
  check(`${tag}: Settings fits the width`, dw <= 0, `${dw}px`);
  await shot('settings-bottom');
  await page.keyboard.press('Escape');
  check(`${tag}: no console errors or CSP violations`, errors.length === 0, errors.slice(0, 3).join(' | '));
  await ctx.close();
}

(async () => {
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}`;
  if (shots) fs.mkdirSync(shots, { recursive: true });
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || undefined, args: ['--no-sandbox'] });
  try {
    for (const [w, h] of [[1440, 900], [390, 844]]) await run(browser, base, w, h);
    // reduced motion
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
    const page = await ctx.newPage(); await page.goto(`${base}/app/#/board`); await page.waitForSelector('.ws-project-name'); await page.waitForTimeout(300);
    check('reduced motion: no running animations or transitions', (await page.evaluate(() => document.getAnimations().length)) === 0);
    await ctx.close();
  } finally { await browser.close(); server.close(); }
  const bad = results.filter((r) => !r.ok);
  console.log(`\n${results.length - bad.length}/${results.length} checks passed`);
  process.exit(bad.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
