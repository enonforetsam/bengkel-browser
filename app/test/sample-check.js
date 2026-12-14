#!/usr/bin/env node
'use strict';
// Run with the same PLAYWRIGHT and CHROMIUM variables as browser-check.js after node app/build.js.
const assert = require('node:assert/strict');
const path = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const home = 'https://bengkel.test/app/';
const dist = path.join(__dirname, '..', 'dist');

async function check(browser, width) {
  const ctx = await browser.newContext({ viewport: { width, height: 844 } });
  ctx.setDefaultTimeout(5000);
  const errors = [];
  ctx.on('page', (p) => p.on('pageerror', (e) => errors.push(e.message)));
  await ctx.route('**/*', (r) => {
    const url = r.request().url();
    if (!url.startsWith(home)) { errors.push(url); return r.abort(); }
    return r.fulfill({ path: path.join(dist, url.slice(home.length) || 'index.html') });
  });
  const page = await ctx.newPage(), other = await ctx.newPage();
  await Promise.all([page.goto(home), other.goto(home)]);
  const sample = page.locator('.ws-project-name');
  await Promise.all([sample.waitFor(), other.locator('.ws-project-name').waitFor()]);
  assert.equal(await sample.innerText(), 'Kopi Club');
  assert.equal(await page.locator('[data-idea-id]').count(), 3);
  assert.equal(await page.locator('.ws-task').count(), 5);
  assert.equal(await page.locator('.bk-host').count(), 0);
  const preview = await page.evaluate(async () => {
    const preview = await BKWorkspace.previewSample();
    return [preview.files.size, preview.files.get('kopi-club/menu.md'), BKStore.io.list().length];
  });
  assert(preview[0] >= 5 && preview[1].includes('RM4') && preview[2] === 0);
  // Switching to an empty folder must never seed real files, even via a stale button.
  const folderSafe = await other.evaluate(async () => {
    const writes = [], store = window.BKStore;
    await store.use({ kind: 'folder', root: { name: 'Blank' }, load: async () => new Map(), put: (p) => writes.push(p) });
    try { await window.BengkelHost.createSample(); return false; }
    catch { return !window.BengkelHost.canSample() && !writes.length && !store.io.list().length; }
    finally { await store.use(store.idbBackend); }
  });
  assert(folderSafe);
  assert.equal(await page.evaluate(() => window.BKStore.io.list().length), 0);
  // The first real edit promotes this card and commits exactly this preview's ids.
  const id = await page.locator('[data-idea-id]').first().getAttribute('data-idea-id');
  const promote = page.locator('.bki-promote').first();
  await promote.focus();
  await promote.press('Enter');
  await page.waitForFunction((id) => window.BengkelBrowser.benches()[0]?.tasks.some((t) => t.id === id && t.status === 'upcoming'), id);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width);
  assert.deepEqual(await page.evaluate(() => window.BengkelBrowser.benches().map((p) => p.tasks.map((t) => t.status).sort())),
    [['built', 'built', 'idea', 'idea', 'running', 'upcoming', 'upcoming', 'upcoming']]);
  // A stale tab shouldn't overwrite a sample, even after someone changes it.
  const notes = await page.evaluate(async () => {
    const { benches, brain } = window.BengkelBrowser;
    const p = benches()[0], g = brain.graph(p);
    await brain.writeNote(p, p.id + '/menu.md', 'My own menu');
    return { notes: g.nodes.length, links: g.edges.length, decisions: brain.readContext(p).decisions, log: brain.readContext(p).log };
  });
  assert(notes.notes >= 5 && notes.links >= 3 && notes.decisions.includes('iced drinks') && notes.log.includes('bookshop'));
  await assert.rejects(other.evaluate(async () => BKWorkspace.sample(await BKWorkspace.previewSample())), /Reload/);
  await page.reload();
  await page.waitForFunction(() => window.BengkelBrowser.benches().length === 1 && document.querySelector('.ws-project-name'));
  assert.equal(await sample.innerText(), 'Kopi Club');
  assert.equal(await page.evaluate(() => window.BKStore.io.get('kopi-club/menu.md')), 'My own menu');
  assert.equal(await page.locator('.ws-task').count(), 6);
  assert.equal(await page.locator('[data-idea-id]').count(), 2);
  assert.equal(await page.locator('.ws-start:visible').count(), 0);
  assert.deepEqual(errors, []);
  console.log(width + 'px sample creation, local persistence, folder guard and cross-tab protection passed');
  await ctx.close();
}

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || undefined });
  try { for (const width of [390, 1440]) await check(browser, width); }
  finally { await browser.close(); }
})().catch((err) => { console.error(err); process.exitCode = 1; });
