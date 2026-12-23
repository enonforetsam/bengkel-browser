#!/usr/bin/env node
'use strict';
// All fixtures use local modules. No storage, DOM or configured AI required.
const test = require('node:test');
const assert = require('node:assert/strict');
global.window = {};
require('../src/bench-edit');
require('../src/bench-crm');
require('../src/business-local');
require('../src/memory-rules');
const {codes,suggest} = window.BKMemoryRules;
const note = 'We now sell wholesale to cafes through Shopee. Minimum order is 12 units.';
const crm = (records=[],fields=[]) => ({id:'crm1',type:'crm',title:'Bakery orders',data:{records,fields}});
const sheet = (title,columns,rows=[]) => ({type:'sheet',title,data:{rows:[columns,...rows]}});
const signal = code => ({code,at:'2026-12-20T11:00:00Z'});
const find = (proposals,id) => proposals.find(s=>s.key===id);

test('extracts stable topic codes from English and Malay, ignoring negation and uncertainty', () => {
  assert.deepEqual(codes(note),['wholesale','shopee']);
  assert.deepEqual(codes('We sell wholesale, not on Shopee. No delivery, but we take deposits.'),['wholesale','deposits']);
  assert.deepEqual(codes('Belum jual borong. Mungkin Shopee nanti. Penghantaran, stok dan sebut harga.'),['delivery','inventory','quote']);
  assert.deepEqual(codes('Jual borong di Instagram kepada pelanggan tetap. Pembekal ambil bayaran muka.'),['wholesale','instagram','recurring','deposits','supplier']);
  assert.deepEqual(codes('Recurring orders through TikTok, FB, Lazada, WhatsApp and Facebook.'),['whatsapp','lazada','tiktok','facebook','recurring']);
  for (const update of ['We might start selling wholesale.', 'Should we use Instagram?', 'No Shopee, delivery or deposits.',
    'Thinking of wholesale. We don’t use Shopee.', 'Kami tidak buat penghantaran. Tak perlu deposit.',
    'We stopped taking deposits.', 'One-off request for wholesale.', 'See https://shopee.example or wholesale@example.com']) {
    assert.deepEqual(codes(update),[],update);
  }
});

test('ordinary starter kits do not count as activity, including formulas and generated tasks', () => {
  for (const input of [
    'I run Roti Pagi, a home bakery. Track deposits, delivery dates and weekly costs.',
    'I run Studio Nuri, a design studio. I need quotes, feedback and invoices.',
    'I sell bouquets. I need supplier costs, stock and repeat customers.'
  ]) {
    const {profile,crm:base,sheets,docs,projects} = window.BKBusinessLocal.plan(input);
    const items = [crm([],base.fields.map(label=>({label}))),
      ...sheets.map(({title,columns})=>sheet(title,columns,Array.from({length:6},(_,i)=>window.BKBenchEdit.starterRow(columns,i+2)))),
      ...docs.map(({title,text})=>({type:'doc',title,data:{text}}))];
    const tasks = projects.flatMap(p=>p.tasks.map(title=>({title,status:'upcoming',events:[{text:'Created.'}]})));
    assert.deepEqual(suggest({profile,items,tasks}),[]);
  }
  assert.deepEqual(suggest({items:[{...crm(),data:window.BKBenchCRM.sample()}]}),[]);
  assert.deepEqual(suggest({profile:{channels:'Instagram',goal:'Track wholesale orders'}}),[]);
});

test('an approved fact adds profile values, practical tools and a grounded reply', () => {
  const source = {profile:{customers:'Families',channels:'WhatsApp'},items:[crm()],notes:[{text:note}]};
  const before = structuredClone(source);
  const proposals = suggest(source);
  assert.deepEqual(source,before);
  assert.deepEqual(suggest(source),proposals);
  assert.equal(find(proposals,'profile:customers:wholesale').value,'Families, Wholesale customers');
  assert.equal(find(proposals,'profile:channels:shopee').value,'WhatsApp, Shopee');
  const tracker = find(proposals,'sheet:wholesale');
  assert.equal(tracker.title,'Wholesale orders');
  assert.ok(tracker.columns.includes('Quantity'));
  assert.ok(window.BKBenchEdit.calculation(tracker.columns));
  assert.equal(find(proposals,'field:order-type:crm1').field,'Order type');
  assert.equal(find(proposals,'field:sales-channel:crm1').crmId,'crm1');
  assert.match(find(proposals,'doc:wholesale').text,/12 units/);
  assert.ok(proposals.every(p=>p.source.includes('note')));
  const conflict = suggest({...source,notes:[{text:note},{text:note.replace('12','16')}]});
  assert.doesNotMatch(find(conflict,'doc:wholesale').text,/\d/);
});

test('CRM evidence counts distinct contacts without showing names, notes or personal fields', () => {
  const contacts = [
    {id:'1',name:'Nadia',notes:'Wholesale. Wholesale. Call Nadia at 012345678.'},
    {id:'2',name:'Omar',custom:{order:'Wholesale'}},
    {id:'3',company:'Private bakery',notes:'Asked about wholesale prices.'}
  ];
  const input={items:[crm(contacts)]};
  const proposals=suggest(input);
  assert.equal(find(proposals,'sheet:wholesale').source,'3 contacts in Bakery orders mention wholesale.');
  assert.doesNotMatch(JSON.stringify(proposals),/Nadia|012345678|Omar|Private bakery|Asked about/);
  assert.deepEqual(suggest({items:[crm([contacts[0],contacts[0],{id:'2',name:'Wholesale',company:'Shopee'}])]}),[]);
  const privateContacts = [{id:'a',custom:{addr:'Wholesale'}},{id:'b',custom:{addr:'Wholesale'}}];
  assert.deepEqual(suggest({items:[crm(privateContacts,[{id:'addr',label:'Home address'}])]}),[]);
  assert.deepEqual(suggest({notes:[{text:'One customer asked about wholesale.'}]}),[]);
});

test('applied updates have independent dismissal keys and do not overwrite long profile values', () => {
  const input = {items:[crm()],profile:{channels:'Email'},signals:[signal('shopee'),signal('instagram'),signal('unknown')]};
  const all = suggest(input);
  assert.equal(find(all,'profile:channels:instagram').value,'Email, Instagram');
  assert.equal(find(all,'profile:channels:shopee').value,'Email, Shopee');
  assert.equal(all.filter(s=>s.kind==='field' && s.field==='Sales channel').length,1);
  input.profile.channels='Email, Shopee';
  assert.equal(find(suggest(input),'profile:channels:instagram').value,'Email, Shopee, Instagram');
  assert.equal(find(suggest(input),'profile:channels:shopee'),undefined);
  input.profile.channels='x'.repeat(239);
  assert.ok(!suggest(input).some(s=>s.kind==='profile'));
  assert.deepEqual(suggest({signals:[signal('not_a_topic')]}),[]);
});

test('existing equivalent tools and fields suppress new suggestions, including spelling variants', () => {
  const items=[crm([], [{label:'Order-type'},{label:'Lead source'}]), sheet('Wholesale Orders', ['Date','Customer']),
    {type:'doc',title:'WHOLESALE price enquiry',data:{text:''}}];
  const profile={channels:'Shopee, WhatsApp',customers:'Pemborong'};
  assert.deepEqual(suggest({profile,items,notes:[{text:note}]}),[]);
  const noCRM=suggest({notes:[{text:note}]});
  assert.ok(!noCRM.some(s=>s.kind==='field'));
  const noSheet=suggest({items:[sheet('Order list',['Item','Deposit paid','Balance'])],signals:[signal('deposits')]});
  assert.ok(!noSheet.some(s=>s.kind==='sheet'));
});

test('only repeated activity supports tools, and task activity alone cannot redefine the profile', () => {
  const item=sheet('Current sales',['Customer','Channel'],[['Wholesale','Shopee'],['Wholesale','Shopee']]);
  const proposals=suggest({items:[item]});
  assert.equal(find(proposals,'profile:channels:shopee').source,'2 sheet rows mention Shopee.');
  assert.ok(!proposals.some(s=>s.key.includes('wholesale')));
  const a={title:'Send quote for room hire',status:'running'};
  const b={title:'Confirm quote for catering',status:'built'};
  assert.deepEqual(suggest({tasks:[a,a,{...b,archived:true}]}),[]);
  const fromTasks=suggest({tasks:[a,b]});
  assert.ok(find(fromTasks,'doc:quote'));
  assert.ok(!fromTasks.some(s=>s.kind==='profile'));
});

test('many signals stay prioritised, bounded and safe to apply', () => {
  const signals=codes('Wholesale, Shopee, Instagram, Facebook, TikTok, WhatsApp, Lazada, recurring, delivery, deposits, inventory, supplier and quote.').map(signal);
  const proposals=suggest({items:[crm()],signals});
  assert.equal(proposals.length,8);
  assert.equal(new Set(proposals.map(s=>s.key)).size,8);
  assert.ok(proposals.some(s=>s.kind==='profile'));
  assert.ok(proposals.some(s=>s.kind==='sheet'));
  for(const s of proposals){
    assert.match(s.key,/^[a-zA-Z0-9:_-]{1,99}$/);
    assert.ok(s.title.length<70 && s.source.length<180);
    if(s.kind==='profile') assert.ok(s.value.length<=240);
    if(s.kind==='sheet') assert.ok(s.columns.length<=10 && new Set(s.columns).size===s.columns.length);
  }
});
