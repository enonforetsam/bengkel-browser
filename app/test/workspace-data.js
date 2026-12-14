#!/usr/bin/env node
'use strict';
// Isolated browser data checks. No network, account, live AI or system folder access.
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const fs = require('node:fs'), path = require('node:path');
const assert = require('node:assert/strict');
const Z = require('../src/lib/zip');
const read = (file) => fs.readFileSync(path.join(__dirname, file), 'utf8');

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || undefined });
  try {
    const context = await browser.newContext({ acceptDownloads: true });
    const scripts = ['brain', 'zip', 'store', 'chat'].map((name) => read('../src/lib/' + name + '.js'));
    scripts.push("window.BKSecrets = (() => { const module = {exports:{}};\n" + read('../../src/core/secrets.js') + "\nreturn module.exports; })();", read('../src/shell.js'));
    async function open() {
      const p = await context.newPage();
      await p.route('**/*', (r) => r.fulfill({ contentType: 'text/html', body: '<!doctype html><body></body>' }));
      await p.goto('https://workspace.test/');
      for (const content of scripts) await p.addScriptTag({ content });
      await p.evaluate(() => BKWorkspace.ready);
      return p;
    }
    const page = await open();
    const sample = await page.evaluate(async () => {
      const s = await BKWorkspace.previewSample();
      if (BKStore.io.list().length || BengkelBrowser.benches().length) throw new Error('Preview wrote to disk');
      s.cards[0].tag = 'Preview label';
      await BKWorkspace.sample(s);
      return s;
    });
    const id = sample.project.id;
    assert.equal(sample.cards.filter((t) => t.status === 'idea').length, 3);
    assert.deepEqual(sample.cards.filter((t) => t.art).map((t) => [t.tag, t.art]), [
      ['Design', true], ['Venue', 'bookshop']
    ]);
    assert.deepEqual(await page.evaluate((id) => BKWorkspace.read(id), id), { cards: sample.cards, canvas: sample.canvas });
    await assert.rejects(page.evaluate(() => BKWorkspace.sample()), /empty browser/);
    const other = await open();
    const changed = await page.evaluate(async (id) => {
      const s = BKWorkspace.read(id), [a, b] = s.cards;
      a.x = 5; a.y = 17; a.extra = { retained: true }; a.image = 'data:image/webp;base64,AAAA';
      a.checklist = [{ text: 'One', done: true }];
      s.canvas.links.push({ from: a.id, to: b.id });
      s.canvas.strokes.push([[1, 2], [50, 70]]);
      await BKWorkspace.save(id, s);
      return s;
    }, id);
    assert.deepEqual(await page.evaluate((id) => BKWorkspace.read(id), id), changed);
    await assert.rejects(other.evaluate((id) => BKWorkspace.save(id, BKWorkspace.read(id)), id), /changed elsewhere/);
    await assert.rejects(other.evaluate((id) => BKWorkspace.removeProject(id), id), /changed elsewhere/);
    await other.close();
    await page.evaluate(async (id) => {
      const log = () => BKStore.io.get(id + '/log.md');
      const s = BKWorkspace.read(id), earlier = BKWorkspace.read(id), before = log();
      s.cards[0].x++; s.canvas.strokes = [];
      await BKWorkspace.save(id, s);
      if (log() !== before) throw new Error('Drag logged twice');
      try { await BKWorkspace.save(id, earlier); throw new Error('Overwrote stale snapshot'); }
      catch (e) { if (!e.message.includes('newer changes')) throw e; }
      await BKWorkspace.save(id, earlier, BKWorkspace.read(id).cards); // deliberate undo
      const bad = BKWorkspace.read(id);
      const oldPut = BKStore.idbBackend.put;
      try {
        BKStore.idbBackend.put = async () => { throw new Error('fake quota'); };
        bad.cards[0].title = 'Unsaved';
        await BKWorkspace.save(id, bad);
        throw new Error('Failed write reported success');
      } catch (e) { if (!e.message.includes('fake quota')) throw e; }
      finally { BKStore.idbBackend.put = oldPut; }
      if (BKWorkspace.read(id).cards[0].title === 'Unsaved') throw new Error('Failed edit leaked into cache');
      await BKWorkspace.rename(id, 'Weekend');
    }, id);
    const fresh = await open();
    assert.deepEqual(await fresh.evaluate((id) => BKWorkspace.read(id), id), changed);
    assert.equal(await fresh.evaluate(() => BengkelBrowser.benches()[0].name), 'Weekend');
    const download = fresh.waitForEvent('download');
    await fresh.evaluate((id) => BKWorkspace.exportProject(id), id);
    const entries = await Z.readZip(fs.readFileSync(await (await download).path()));
    const imported = await fresh.evaluate(async (entries) => {
      await BengkelBrowser.importEntries(entries);
      return BKWorkspace.read('weekend');
    }, entries);
    assert.notEqual(imported.cards[0].id, changed.cards[0].id);
    assert.deepEqual(imported.canvas.links, [{ from: imported.cards[0].id, to: imported.cards[1].id }]);
    assert.deepEqual(imported.canvas.strokes, changed.canvas.strokes);
    assert.equal(imported.cards[0].image, changed.cards[0].image);
    await fresh.evaluate(async () => {
      const w = BKWorkspace;
      const old = { id: 'old', name: 'Legacy', version: 1, extra: true, tasks: [
        { id: 'hidden', title: 'Archived', status: 'upcoming', archived: true },
        { id: 'active', title: 'Test', status: 'running', project: 'old', events: [{ text: 'Previous' }] },
      ] };
      const path = 'old/.bengkel-bench.json';
      await BKStore.io.put(path, JSON.stringify(old));
      const s = w.read('old');
      if (s.cards.length !== 1 || s.canvas.links.length) throw new Error('Legacy data missing');
      s.cards[0].title = 'New title';
      await w.save('old', s);
      const m = JSON.parse(BKStore.io.get(path));
      if (!m.extra || !m.tasks.find((t) => t.archived) || m.tasks[0].events[0].text !== 'Previous') throw new Error('Lost archived metadata');
      await w.removeProject('old');
      if (BKStore.io.get(path) != null) throw new Error('Removal failed');
      const root = await navigator.storage.getDirectory();
      const folder = BKStore.folderBackend(root);
      await BKStore.use(folder);
      const p = await w.createProject('Local');
      await w.save(p.id, { cards: [old.tasks[1]], canvas: { links: [], strokes: [[[1, 2]]] } });
      await BKStore.use(folder);
      if (w.read(p.id).canvas.strokes[0][0][1] !== 2) throw new Error('Folder failed to persist');
      const dir = await root.getDirectoryHandle(p.id);
      const file = await dir.getFileHandle('.bengkel-bench.json');
      const writable = await file.createWritable();
      await writable.write(JSON.stringify({ id: p.id, name: 'External', tasks: [] })); await writable.close();
      try { await w.rename(p.id, 'Conflict'); throw new Error('Overwrote external edit'); }
      catch (e) { if (!e.message.includes('changed elsewhere')) throw e; }
      await BKStore.use(folder);
      const { kept } = await w.removeProject(p.id);
      if (!kept || !(await dir.getFileHandle('context.md'))) throw new Error('Folder deletion removed data');
      if (document.querySelector('.bk-host')) throw new Error('Idle banner visible');
      const dlg = w.settings('export');
      if (!document.activeElement.textContent.startsWith('Export all projects')) throw new Error('Settings focus failed');
      if (dlg.innerText.includes('bench') || dlg.innerText.includes('brain')) throw new Error('Old terminology in Settings');
      dlg.close();
    });
    console.log('PASS preview / IDB / tab and snapshot conflicts / failing saves / undo / ZIP / old projects / local folders / settings');
  } finally { await browser.close(); }
})().catch((e) => { console.error(e); process.exitCode = 1; });
