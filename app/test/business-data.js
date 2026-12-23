#!/usr/bin/env node
'use strict';
// Run with node app/test/business-data.js. Uses a fresh, offline Chromium
// profile and the browser's own private filesystem for linked-folder tests.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const zip = require('../src/lib/zip');
const read = f => fs.readFileSync(path.join(__dirname, f), 'utf8');
const scripts = ['brain', 'zip', 'store', 'chat'].map(f => read('../src/lib/' + f + '.js'));
scripts.push('window.BKSecrets=(()=>{const module={exports:{}};\n' + read('../../src/core/secrets.js') +
  '\nreturn module.exports;})();', read('../src/shell.js'), read('../src/bench-crm.js'), read('../src/workbench.js'));

async function open(ctx) {
  const p = await ctx.newPage();
  await p.route('**/*', r => r.fulfill({ contentType: 'text/html', body: '<!doctype html><body></body>' }));
  await p.goto('https://workspace.test/');
  for (const content of scripts) await p.addScriptTag({ content });
  await p.evaluate(() => BKWorkspace.ready);
  return p;
}

async function backup(page, id) {
  const downloaded = page.waitForEvent('download');
  await page.evaluate(id => BKWorkspace.exportProject(id), id);
  return zip.readZip(fs.readFileSync(await (await downloaded).path()));
}

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || undefined });
  try {
    const ctx = await browser.newContext({ acceptDownloads: true });
    const page = await open(ctx);
    const profile = {
      description:'Private business description', offer:'Mail order cakes', customers:'Neighbours',
      channels:'Online', goal:'Win one repeat customer'
    };
    const items = await page.evaluate(() => [
      BKWorkbench.make('doc', 'Proposal', {text:'# Proposal\n'}),
      BKWorkbench.make('sheet', 'Prices', {rows:[['Price'],[4]]}),
      BKWorkbench.make('crm', 'Customers', {stages:['Lead'], fields:[], records:[]}),
      BKWorkbench.make('design', 'Flyer', {headline:'Open day', subtitle:'Today', theme:'blue'})
    ]);
    const projects = [
      {name:'Launch', tasks:['Print flyers', 'Book a table']},
      {name:'Orders', tasks:['Count orders']}
    ];
    const draft = {name:'Cake Club', profile, items, projects};
    const create = draft => page.evaluate(data => BKWorkspace.createBusiness(data), draft);
    const business = id => page.evaluate(id => BKWorkspace.business(id), id);
    const all = () => page.evaluate(() => BengkelBrowser.benches());
    const getItems = id => page.evaluate(id => BKWorkspace.items(id), id);
    const sample = await page.evaluate(async () => {
      const draft = await BKWorkspace.previewSample();
      await BKWorkspace.sample(draft);
      return BKStore.io.list().map(path => [path, BKStore.io.get(path)]);
    });
    assert.equal(await business('kopi-club'), null);
    await assert.rejects(create({...draft, projects:[...projects, {name:'ORDERS'}]}), /already has/);
    await assert.rejects(create({...draft, projects:[...projects, {name:'Empty', tasks:['  ']}]}), /needs a title/);
    await assert.rejects(create({...draft, items:[...items, items[0]]}), /unique ID/);
    await assert.rejects(page.evaluate(async draft => {
      const db = BKStore.idbBackend, write = db.putMany;
      try {
        db.putMany = async () => { throw Error('no quota'); };
        await BKWorkspace.createBusiness(draft);
      } finally { db.putMany = write; }
    }, draft), /no quota/);
    assert.deepEqual(await page.evaluate(() => BKStore.io.list().map(p => [p, BKStore.io.get(p)])), sample);

    // All boards and Workbench files arrive in a single durable operation.
    const {id} = await page.evaluate(async draft => {
      const db = BKStore.idbBackend, write = db.putMany;
      let calls = 0;
      try {
        db.putMany = (...args) => { calls++; return write(...args); };
        const result = await BKWorkspace.createBusiness(draft);
        if (calls !== 1) throw Error('Split transaction');
        return result;
      } finally { db.putMany = write; }
    }, draft);
    assert.deepEqual(await getItems(id), items);
    const root = await business(id), [launch, orders] = root.projects;
    assert.deepEqual(root, {id, name:draft.name, profile, projects:[
      {id:'launch', name:'Launch', total:2, done:0}, {id:'orders', name:'Orders', total:1, done:0}
    ]});
    assert.deepEqual(await business(orders.id), root);
    const publicData = await page.evaluate(async ids => {
      const api = BengkelBrowser;
      return [await api.route('GET', '/api/state'), api.benches(), ...ids.map(id => api.brain.readContext({id}))];
    }, [id, launch.id, orders.id]);
    assert(!JSON.stringify(publicData).includes(profile.description));
    const cards = (await all()).find(p => p.id === launch.id).tasks;
    assert.deepEqual(cards.map(c => c.title), projects[0].tasks);
    assert(cards.every(c => c.project === launch.id && c.status === 'upcoming'));

    const other = await open(ctx);
    await page.evaluate(async child => {
      const w = BKWorkspace, board = w.read(child);
      board.cards[0].status = 'built';
      board.cards[1].status = 'idea';
      await w.save(child, board);
    }, launch.id);
    const current = await business(id);
    assert.deepEqual(current.projects[0], {...launch, total:1, done:1});
    const next = {name:'Cake Makers', profile:{...profile, goal:'Expand the menu'}};
    const changed = await page.evaluate(({id, next}) => BKWorkspace.updateBusiness(id, next, BKWorkspace.business(id)), {id, next});
    assert.deepEqual(changed, {...current, ...next});
    assert.deepEqual(await getItems(id), items);
    await assert.rejects(page.evaluate(b => BKWorkspace.updateBusiness(b.id, b, b), root), /newer changes/);
    await assert.rejects(page.evaluate(b => BKWorkspace.updateBusiness(b.projects[0].id, b, b), changed), /Open the business/);
    await assert.rejects(other.evaluate(id => {
      const saved = BKWorkspace.business(id);
      return BKWorkspace.updateBusiness(id, {...saved, name:'Stale tab'}, saved);
    }, id), /changed elsewhere/);
    await other.close();

    await assert.rejects(page.evaluate(async id => {
      const w = BKWorkspace, first = w.business(id);
      await w.updateBusiness(id, first, first);
      await w.updateBusiness(id, first, first);
    }, id), /newer changes/);
    const second = await create({...draft, name:'Another shop'});
    const again = await business(second.id);
    assert.deepEqual(again.projects.map(p => p.name), projects.map(p => p.name));
    assert.notEqual(again.projects[0].id, launch.id);
    const add = name => page.evaluate(([id, name]) => BKWorkspace.addBusinessProject(id, name), [id, name]);
    await assert.rejects(add('launch'), /already has/);
    const extra = await add('Market');
    assert.deepEqual((await business(id)).projects.at(-1), {...extra, total:0, done:0});
    await page.evaluate(id => BKWorkspace.rename(id, 'June market'), extra.id);
    const saved = await business(id);
    assert.equal(saved.projects.at(-1).name, 'June market');

    // Project exports stay standalone. Business exports contain exactly the
    // current business and its projects. Missing boards abort the whole import.
    const single = await backup(page, launch.id);
    assert(single.every(e => e.path.startsWith(launch.id + '/')));
    assert(!JSON.stringify(single).includes('businessParent'));
    assert(!JSON.stringify(single).includes(profile.description));
    const entries = await backup(page, id);
    assert.deepEqual(new Set(entries.map(e => e.path.split('/')[0])), new Set([id, launch.id, orders.id, extra.id]));
    assert.equal(entries.find(e => e.path === id + '/' + items[0].data.path).text, items[0].data.text);
    const restore = entries => page.evaluate(list => BengkelBrowser.importEntries(list, '', true), entries);
    const before = await all();
    await assert.rejects(restore(entries.filter(e => !e.path.startsWith(orders.id + '/'))), /missing or duplicated/);
    assert.deepEqual(await all(), before);
    await restore(entries);
    const copy = (await all()).find(p => p.id !== id && p.name === saved.name);
    const after = await business(copy.id);
    assert.deepEqual(after.profile, saved.profile);
    assert.deepEqual(await getItems(copy.id), items);
    assert.deepEqual(after.projects.map(({id, ...p}) => p), saved.projects.map(({id, ...p}) => p));
    for (const child of after.projects) {
      assert(!saved.projects.some(p => p.id === child.id));
      assert.deepEqual(await business(child.id), after);
    }
    const copied = after.projects[0].id;
    assert.notEqual((await all()).find(p => p.id === copied).tasks[0].id, cards[0].id);
    const status = () => page.evaluate(id => BKWorkspace.backupStatus(id), id);
    assert.doesNotMatch(await status(), /changed since/);
    await page.evaluate(child => BKWorkspace.removeProject(child), copied);
    assert.equal((await business(copy.id)).projects.length, 2);
    assert.deepEqual(await business(id), saved);
    await page.evaluate(child => BKWorkspace.removeProject(child), orders.id);
    assert.match(await status(), /linked project changed/);
    assert.equal((await business(id)).projects.length, 2);
    const replacement = await add('Orders');
    assert.deepEqual((await business(replacement.id)).projects.at(-1), {...replacement, total:0, done:0});

    // An old link must stay detached even after a deleted parent ID is reused.
    await page.evaluate(id => BKWorkspace.removeProject(id), second.id);
    assert.equal(await business(again.projects[0].id), null);
    const reused = await create({...draft, name:second.name});
    assert.equal(reused.id, second.id);
    assert.equal(await business(again.projects[0].id), null);
    assert.equal((await business(reused.id)).projects.length, projects.length);

    // A second interview updates only the reviewed profile and additions.
    // Keep the original CRM, documents, project IDs, tasks and business memory.
    const refined = await create({...draft, name:'Refined shop', profile:{
      ...profile, website:'https://shop.example/', interview:'Previous conversation'
    }});
    const result = await page.evaluate(async id => {
      const w = BKWorkspace, old = w.business(id), db = BKStore.idbBackend;
      const state = w.memory(id), originalScope = w.memoryScope(state);
      await w.saveMemory(id, {...state, enabled:false}, state);
      const owner = w.business(id), before = w.items(id);
      if (w.businessVersion(old) === w.businessVersion(owner)) throw Error('Stale interview version');
      const addition = BKWorkbench.make('doc','Packing list',{text:'Box, sticker, receipt'});
      const changes = {name:owner.name, profile:{...owner.profile, goal:'Start delivery', interview:'New answers'},
        items:[addition], projects:[{name:'Delivery',tasks:['Find a courier']}]};
      const snapshot = () => JSON.stringify(BKStore.io.list().map(p => [p,BKStore.io.get(p)]));
      async function reject(draft, base, match){
        const saved = snapshot();
        try{await w.refineBusiness(draft,base,before);throw Error('Unexpected write')}
        catch(e){if(!match.test(e.message)||snapshot()!==saved)throw e}
      }
      await reject(changes,old,/newer changes/);
      await reject({...changes,items:[BKWorkbench.make('doc','PROPOSAL',{text:'Overwrite'})]},owner,/Already on/);
      await reject({...changes,projects:[{name:'OrDers',tasks:['Duplicate']}]},owner,/Already on/);
      await reject({...changes,projects:[{name:'Another',tasks:['']}]},owner,/needs a title/);
      const write=db.putMany;
      let calls=0,updated;
      try{
        db.putMany=async()=>{throw Error('Storage failed')};
        await reject(changes,owner,/Storage failed/);
        db.putMany=(...args)=>{calls++;return write(...args)};
        updated=await w.refineBusiness(changes,owner,before);
      }finally{db.putMany=write}
      if(calls!==1)throw Error('Split transaction');
      await reject(changes,owner,/newer changes/);
      const profileOnly = await w.refineBusiness({name:updated.name,profile:{...updated.profile,goal:'Pickup too'}},updated,w.items(id));
      const prior = w.items(id);
      await w.saveItems(id,[...prior,BKWorkbench.make('doc','Direct edit',{text:'Safe'})],prior);
      try{await w.refineBusiness({...changes,items:[BKWorkbench.make('doc','Conflict',{text:'Stale'})]},profileOnly,prior);throw Error('Ignored item edit')}
      catch(e){if(!e.message.includes('newer changes'))throw e}
      return {old,updated,after:w.business(id),items:w.items(id),scope:w.memoryScope(w.memory(id))===originalScope,
        enabled:w.memory(id).enabled};
    },refined.id);
    assert.deepEqual(result.items.slice(0,items.length),items);
    assert.deepEqual(result.items.slice(items.length).map(i=>i.title),['Packing list','Direct edit']);
    assert.equal(result.updated.id,refined.id);
    assert.equal(result.updated.profile.interview,'New answers');
    assert.equal(result.updated.previousInterview.interview,'Previous conversation');
    assert.equal(result.after.profile.goal,'Pickup too');
    assert.equal(result.after.profile.website,'https://shop.example/');
    assert(result.scope&&!result.enabled);
    assert.deepEqual(result.after.projects.slice(0,projects.length),result.old.projects);
    assert.equal(result.after.projects.at(-1).name,'Delivery');
    assert.equal(result.after.projects.at(-1).total,1);
    const reload = await open(ctx);
    assert.deepEqual(await reload.evaluate(id=>BKWorkspace.business(id),refined.id),result.after);
    assert.deepEqual(await reload.evaluate(id => BKWorkspace.business(id), id), await business(id));
    assert.deepEqual(await reload.evaluate(() => BKStore.io.list().filter(p => p.startsWith('kopi-club/'))
      .map(p => [p, BKStore.io.get(p)]).sort()), sample.sort());

    // A connected folder must survive a complete rescan. A concurrent change
    // to the parent prevents creating a new board even before its first write.
    const folderItems = await reload.evaluate(async draft => {
      const folder = await navigator.storage.getDirectory();
      const store = BKStore.folderBackend(folder), w = BKWorkspace;
      await BKStore.use(store);
      const {id} = await w.createBusiness(draft);
      const saved = w.business(id);
      await BKStore.use(store);
      if (JSON.stringify(saved) !== JSON.stringify(w.business(saved.projects[0].id))) throw Error('Folder round trip failed');
      const dir = await folder.getDirectoryHandle(id);
      const meta = await dir.getFileHandle(BKBrain.META);
      const content = await (await meta.getFile()).text();
      const output = await meta.createWritable();
      await output.write(content + '\n');
      await output.close();
      try { await w.addBusinessProject(id, 'Overwritten'); throw Error('Conflict ignored'); }
      catch (e) { if (!e.message.includes('changed elsewhere')) throw e; }
      await BKStore.use(store);
      if (BengkelBrowser.benches().some(p => p.id === 'overwritten')) throw Error('Partial project saved');
      return w.items(id);
    }, draft);
    assert.deepEqual(folderItems, items);
    console.log('PASS business creation, private profile, scoped project names, stale updates, linked backup, isolated restore, folder preflight');
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
