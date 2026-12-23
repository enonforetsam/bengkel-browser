#!/usr/bin/env node
'use strict';
// Run with node app/test/workbench-data.js. Uses a fresh, offline Chromium
// profile and the browser's own private filesystem for linked-folder tests.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const zip = require('../src/lib/zip');
const read = f => fs.readFileSync(path.join(__dirname, f), 'utf8');
const scripts = ['brain', 'zip', 'store', 'chat'].map(f => read('../src/lib/' + f + '.js'));
scripts.push('window.BKSecrets=(()=>{const module={exports:{}};\n' + read('../../src/core/secrets.js') +
  '\nreturn module.exports;})();', read('../src/shell.js'));

async function open(ctx) {
  const p = await ctx.newPage();
  await p.route('**/*', r => r.fulfill({ contentType: 'text/html', body: '<!doctype html><body></body>' }));
  await p.goto('https://workspace.test/');
  for (const content of scripts) await p.addScriptTag({ content });
  await p.evaluate(() => BKWorkspace.ready);
  return p;
}

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || undefined });
  try {
    const ctx = await browser.newContext({ acceptDownloads: true });
    const page = await open(ctx);
    const original = [
      { id: 'drink-prices', type: 'sheet', title: 'Prices', revision: 1, data: { rows: [['Kopi', 4]] } },
      { id: 'window-sign', type: 'design', title: 'Proof', revision: 1,
        data: { source: { name: 'Window.lukis', base64: 'e30=', mime: 'application/json' } } },
      { id: 'contact', type: 'crm', title: 'Contacts', data: { stages:['Lead'], fields:[], records:[] } },
      { id: 'image', type: 'file', title: 'Logo', data: { name: 'Logo.bin', base64: 'AAEC/w==', mime: 'application/octet-stream' } },
      { id: 'custom', type: 'other', title: 'Future format', data: { version: 6 } }
    ];
    const {id, brief} = await page.evaluate(async items => {
      window.BKWorkbench = { sampleItems: () => [...items, { id:'brief', title:'Brief', type:'doc', data:{path:'context.md'} }] };
      const s = await BKWorkspace.previewSample();
      if (s.files.has(s.project.id + '/' + BKZip.ITEMS) || BKStore.io.list().length) throw Error('Sample leaked');
      if (s.cards.find(c => c.title === 'Set drink prices')?.benchItemId !== 'drink-prices' ||
          s.cards.find(c => c.title === 'Draw the window sign')?.benchItemId !== 'window-sign') throw Error('Missing sample links');
      if (s.items.at(-1).data.text !== s.files.get(s.project.id + '/context.md')) throw Error('Sample page lost');
      await BKWorkspace.sample(s);
      return { id:s.project.id, brief:s.items.at(-1) };
    }, original);
    original.push(brief);
    const other = await open(ctx);
    assert.deepEqual(await other.evaluate(id => BKWorkspace.items(id), id), original);

    // Complete a task and edit the sheet in one operation. Preserve both when
    // a later competing write or failing transaction attempts to overwrite it.
    await page.evaluate(async id => {
      const w = BKWorkspace;
      const expected = w.items(id);
      const draft = w.read(id);
      const sheet = structuredClone(expected);
      sheet[0].revision++;
      sheet[0].data.rows[0][1] = 5;
      sheet.push({ type:'doc', id:'brief-2', title:'Launch', data:{ text:'Initial', path:'launch.md' } });
      draft.cards[0].title = 'New card title';
      await w.save(id, { ...draft, items: sheet, expectedItems: expected }, draft.cards);
      const fail = async (fn, pattern) => {
        try { await fn(); } catch (e) { if (pattern.test(e.message)) return; throw e; }
        throw Error('Unexpected save');
      };
      const stale = { ...w.read(id), items: [], expectedItems: expected };
      stale.cards[0].title = 'Stale';
      await fail(() => w.save(id, stale), /newer changes/);
      await fail(() => w.saveItems(id, [], expected), /newer changes/);
      const before = w.items(id);
      const orig = BKStore.idbBackend.putMany;
      const bad = w.read(id);
      bad.cards[0].title = 'Bad';
      try {
        BKStore.idbBackend.putMany = async () => { throw Error('no quota'); };
        await fail(() => w.save(id, { ...bad, items: [], expectedItems: before }), /no quota/);
      } finally { BKStore.idbBackend.putMany = orig; }
      if (w.read(id).cards[0].title !== 'New card title' || w.items(id)[0].data.rows[0][1] !== 5) throw Error('Stale write escaped');
      await fail(() => w.saveItems(id, [before[0], before[0]], before), /unique ID/);
      await fail(() => w.saveItems(id, [{ id:'f', type:'file', title:'Invalid', data:{} }], before), /unreadable source/);
      await fail(() => w.saveItems(id, [{ id:'f', type:'file', title:'Large',
        data:{name:'large',base64:'A'.repeat(Math.ceil(BKZip.LIMITS.source / 3) * 4)} }], before), /10 MiB/);
      const body = () => BengkelBrowser.brain.readNote({id}, id + '/launch.md').text;
      if (body() !== 'Initial') throw Error('New document is missing from Wiki');
      const changed = structuredClone(before);
      changed.at(-1).data.text = 'New body';
      await w.saveItems(id, changed, before);
      if (body() !== 'New body') throw Error('Wiki did not pick up the new body');
      const opened = w.items(id);
      await BengkelBrowser.brain.writeNote({id}, id + '/launch.md', 'Wiki edit');
      const outdated = structuredClone(opened);
      outdated.at(-1).data.text = 'Stale body';
      await fail(() => w.saveItems(id, outdated, opened), /Wiki changes/);
      const retained = await w.saveItems(id, opened, opened);
      if (retained.at(-1).data.text !== 'Wiki edit') throw Error('Wiki edit was overwritten');
      const invalid = structuredClone(retained);
      invalid.at(-1).data.path = '../escape.md';
      await fail(() => w.saveItems(id, invalid, retained), /Markdown path/);
      invalid.at(-1).data.path = 'renamed.md';
      await fail(() => w.saveItems(id, invalid, retained), /original path/);
      await w.save(id, w.read(id));
      await BengkelBrowser.brain.writeNote({ id }, id + '/extra.md', 'New note');
    }, id);
    await assert.rejects(other.evaluate(id => BKWorkspace.saveItems(id, [], BKWorkspace.items(id)), id), /changed elsewhere/);
    await other.close();

    const download = page.waitForEvent('download');
    await page.evaluate(id => BKWorkspace.exportProject(id), id);
    const bytes = fs.readFileSync(await (await download).path());
    const entries = await zip.readZip(bytes);
    const sidecar = entries.find(e => e.path.endsWith('/' + zip.ITEMS));
    assert(sidecar);
    const updated = structuredClone(original);
    updated[0].data.rows[0][1] = 5;
    updated[0].revision++;
    const launch = { type:'doc', id:'brief-2', title:'Launch', data:{path:'launch.md', text:'Wiki edit'} };
    updated.push(launch);
    assert.deepEqual(JSON.parse(sidecar.text).items, updated.map(item => item.type === 'doc'
      ? {...item, data:{path:item.data.path}} : item));
    assert.equal(entries.find(e => e.path.endsWith('/launch.md')).text, 'Wiki edit');
    assert(!sidecar.text.includes('Wiki edit'));
    assert.equal(entries.find(e => e.path.endsWith('/extra.md')).text, 'New note');

    // Reject partial and ambiguous restores before creating any project.
    const restore = list => page.evaluate(files => BengkelBrowser.importEntries(files), list);
    const without = entries.filter(e => e !== sidecar);
    for (const [type, data, reason] of [['crm', {stages:[]}, /CRM/], ['sheet', {rows:[null]}, /sheet/]]) {
      const doc = JSON.parse(sidecar.text);
      doc.items.find(i => i.type===type).data = data;
      await assert.rejects(restore([...without, { ...sidecar, text:JSON.stringify(doc) }]), reason);
    }
    await assert.rejects(restore(without), /Missing/);
    await assert.rejects(restore(entries.filter(e => !e.path.endsWith('/launch.md'))), /Missing document/);
    await assert.rejects(restore([...entries, sidecar]), /duplicate item/);
    await assert.rejects(restore([...without, { ...sidecar, text:'{}' }]), /version/);
    await assert.rejects(restore([...without, { ...sidecar, text:'{' }]), /could not be read/);
    assert.equal(await page.evaluate(() => BengkelBrowser.benches().length), 1);
    await restore(entries);
    const copy = await page.evaluate(id => {
      const w = BKWorkspace;
      const copied = BengkelBrowser.benches().find(p => p.id !== id);
      const linked = pid => w.read(pid).cards.find(c => c.benchItemId === 'window-sign');
      if (!linked(copied.id) || linked(copied.id).id === linked(id).id) throw Error('Restored task lost its item or task ID collided');
      return w.items(copied.id);
    }, id);
    assert.deepEqual(copy, updated);
    await page.evaluate(async id => {
      const w = BKWorkspace;
      if (w.backupStatus(id).includes('items changed')) throw Error('Unexpected dirty status');
      const previous = w.items(id);
      const saved = await w.saveItems(id, previous.slice(0, 2), previous);
      saved.pop();
      if (!w.backupStatus(id).includes('items changed') || w.items(id).length !== 2 ||
          w.items(id + '-2').length !== 7) throw Error('Copy changed with original or backup status lost');

      // First write on a legacy folder, folder reload, external edits, missing
      // files and attempted mixed updates against an externally edited board.
      if (BKStore.io.get(id + '/launch.md') !== 'Wiki edit') throw Error('Unlink deleted Wiki page');
      const root = await navigator.storage.getDirectory();
      const store = BKStore.folderBackend(root);
      await BKStore.use(store);
      const local = (await w.createProject('Local')).id;
      if (w.items(local).length) throw Error('Blank items expected');
      const docs = previous.filter(i => i.id !== 'brief');
      await w.saveItems(local, docs, []);
      await BKStore.use(store);
      if (JSON.stringify(w.items(local)) !== JSON.stringify(docs)) throw Error('Folder round trip failed');
      const dir = await root.getDirectoryHandle(local);
      const file = await dir.getFileHandle(BKZip.ITEMS);
      const meta = await dir.getFileHandle(BKBrain.META);
      const text = async f => (await f.getFile()).text();
      const write = async (f, s) => { const out = await f.createWritable(); await out.write(s); await out.close(); };
      const before = await text(file);
      await write(meta, await text(meta) + '\n');
      try {
        await w.save(local, { ...w.read(local), items:[], expectedItems:w.items(local) });
        throw Error('External board overwritten');
      } catch (e) { if (!e.message.includes('changed elsewhere')) throw e; }
      if (await text(file) !== before) throw Error('Known conflict wrote partial item state');
      await BKStore.use(store);
      await write(file, before + '\n');
      try { await w.saveItems(local, [], w.items(local)); throw Error('External item overwritten'); }
      catch (e) { if (!e.message.includes('changed elsewhere')) throw e; }
      await dir.removeEntry(BKZip.ITEMS);
      await BKStore.use(store);
      try { w.items(local); throw Error('Lost item file ignored'); }
      catch (e) { if (!e.message.includes('Missing')) throw e; }
    }, id);
    console.log('PASS project items, Wiki documents, sample, batch, stale writes, source limits, backup status, ZIP, independent restore and folder recovery');
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
