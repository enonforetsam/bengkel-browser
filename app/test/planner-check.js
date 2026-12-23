#!/usr/bin/env node
'use strict';
// Standalone browser exercise. No project storage or provider requests reach a live service.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const read = file => fs.readFileSync(path.join(__dirname, '../..', file), 'utf8');
const resources = {
  '/': '<!doctype html><meta charset="utf-8"><link rel="stylesheet" href="/appearance.css"><link rel="stylesheet" href="/app.css"><link rel="stylesheet" href="/workspace.css"><link rel="stylesheet" href="/planner.css"><script src="/secrets.js"></script><script src="/chat.js"></script><script src="/icons.js"></script><script src="/planner.js"></script><body></body>',
  '/appearance.css': read('web/appearance.css'),
  '/app.css': read('web/app.css'),
  '/workspace.css': read('app/src/workspace.css'),
  '/planner.css': read('app/src/planner.css'),
  '/planner.js': read('app/src/planner.js'),
  '/icons.js': read('app/src/icons.js'),
  '/chat.js': read('app/src/lib/chat.js'),
  '/secrets.js': 'window.BKSecrets = (() => {const module={};\n' + read('src/core/secrets.js') + '\nreturn module.exports;})();'
};

async function run(browser, width) {
  const page = await browser.newPage({ viewport: { width, height: 845 } });
  page.setDefaultTimeout(5000);
  const errors = [], sent = [];
  let answer = 'Not JSON';
  page.on('pageerror', err => errors.push(err.message));
  await page.route('**/*', route => {
    const r = route.request();
    const { hostname, pathname } = new URL(r.url());
    if (hostname === 'api.openai.com') {
      sent.push(r.postDataJSON());
      return route.fulfill({ json: { choices: [{ message: { content: answer } }] } });
    }
    if (hostname === 'planner.test' && Object.hasOwn(resources, pathname)) {
      return route.fulfill({ contentType: pathname === '/' ? 'text/html' : pathname.endsWith('.css') ? 'text/css' : 'application/javascript',
        headers: { 'Content-Security-Policy': "default-src 'self'; connect-src https://api.openai.com" }, body: resources[pathname] });
    }
    if (hostname === 'planner.test' && /^\/fonts\/[\w.-]+\.woff2$/.test(pathname)) return route.fulfill({ path: path.join(__dirname, '../../web', pathname) });
    errors.push(r.url());
    return route.abort();
  });
  await page.goto('https://planner.test/');
  await page.evaluate(width => {
    document.documentElement.dataset.theme = width > 600 ? 'dark' : 'light';
    window.plans = [];
    function h(tag, cls, ...kids) {
      const node = document.createElement(tag);
      if (cls) node.className = cls;
      node.append(...kids.flat(Infinity).filter(Boolean));
      return node;
    }
    function icon(name) {
      const make = tag => document.createElementNS('http://www.w3.org/2000/svg', tag);
      const svg = make('svg');
      svg.setAttribute('class', 'bk-ic');
      svg.setAttribute('viewBox', '0 0 24 24');
      for (const [tag, attribs] of BKIcons[name]) {
        const node = make(tag);
        for (const [key, val] of Object.entries(attribs)) node.setAttribute(key, val);
        svg.append(node);
      }
      return svg;
    }
    const input = (value = '', placeholder, maxLength) => Object.assign(h('input', 'ws-input'), { value, placeholder, maxLength });
    const field = (label, element) => h('label', 'ws-label', label, element);
    const button = (label, glyph, action, cls = 'ws-btn') => {
      const b = h('button', cls, glyph && icon(glyph), label);
      b.onclick = async () => {
        try { await action(); }
        catch (err) { document.querySelector('.ws-error').textContent = err.message; }
      };
      return b;
    };
    const tool = (name, glyph, fn) => Object.assign(button('', glyph, fn, 'ws-btn ws-tool'), { ariaLabel:name });
    const modal = (name, cls) => {
      const body = h('div','ws-body'), error = h('div','ws-error'), footer = h('div','ws-actions');
      const close = () => d.close();
      const d = h('dialog','ws-modal ' + cls,h('div','ws-modal-title',h('h2','',name),tool('Close','x',close)),body,error,footer);
      d.onclose = () => d.remove();
      document.body.append(d);
      return { d, body, error, footer, close, show: () => d.showModal() };
    };
    window.start = prompt => BKPlanner.open({ prompt, modal, h, icon, input, field, button, tool,
      settings: () => BKChat.setKey('openai','fictitious-test-key',false), create: async p => plans.push(p) });
    start('');
  }, width);
  const click = name => page.getByRole('button', { name, exact: true }).click();
  const start = prompt => page.evaluate(prompt => window.start(prompt), prompt);
  const shot = async name => {
    assert(await page.locator('.ws-planner[open] .ws-body').evaluate(el => el.scrollWidth <= el.clientWidth + 1));
    if (process.argv[2]) await page.screenshot({ path:path.join(process.argv[2], name + '-' + width + '.png'), animations: 'disabled' });
  };
  // A closed dialog is removed on the next close event. Count only the
  // current draft when switching examples in quick succession.
  const cards = page.locator('.ws-planner[open] .pl-card');
  await shot('prompt');
  await click('WhatsApp');
  await click('Preview plan');
  await shot('chat');
  await click('Create project');
  const first = await page.evaluate(() => plans[0]);
  assert(first.cards.some(c => c.status === 'idea'));
  assert(first.cards.some(c => c.assignee === 'Jon'));
  assert.doesNotMatch(JSON.stringify(first), /9:14 am|Aina:/);
  await start('I’m opening a coffee shop next month…');
  await shot('coffee');
  assert.equal(await cards.count(), 5);
  await click('Edit details 1');
  await page.getByLabel('Owner 1').fill('Kim');
  await page.getByLabel('Due date 1').fill('2027-02-27');
  await click('Remove card 2');
  await click('Add card');
  await page.getByLabel('Card title 5').fill('Check the queue');
  await page.getByLabel('Project name').fill('Kedai');
  assert.equal(await page.evaluate(() => plans.length), 1);
  await click('Create project');
  const second = await page.evaluate(() => plans[1]);
  assert.equal(second.name, 'Kedai');
  assert.equal(second.cards[0].assignee, 'Kim');
  assert.equal(second.cards[0].due, '2027-02-27');
  assert.equal(second.cards.at(-1).title, 'Check the queue');
  await start('Project: August\n- [ ] Pack the car\n- [x] Done\nIdea: Bring board games\n@Zara send tickets 2027-08-08');
  assert.equal(await cards.count(), 3);
  await click('Back');
  await page.locator('.pl-prompt').fill('Launch a site. password=private7777');
  await click('Plan with AI');
  await click('Add API key');
  assert.equal(sent.length, 0);
  await click('Send to OpenAI');
  await page.getByText(/readable plan/).waitFor();
  assert.doesNotMatch(JSON.stringify(sent), /private7777|Aina:|Kedai|fictitious-test-key/);
  answer = JSON.stringify({ name:'Website', cards:[{ title:'<img src=x>', detail:'Draft', status:'upcoming', assignee:'invented', due:'2026-01-01' }] });
  await click('Send to OpenAI');
  await cards.first().waitFor();
  assert.equal(await page.locator('img').count(), 0);
  assert.equal(await page.evaluate(() => plans.length), 2);
  await click('Create project');
  assert.equal(await page.evaluate(() => plans[2].cards[0].assignee), undefined);
  assert.deepEqual(errors, []);
  assert.equal(sent.length, 2);
  console.log(width, 'planner OK. Local examples, chat, pasted list, editable draft, review, secret scrub, explicit provider request, invalid and valid responses.');
  await page.close();
}
(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM });
  try { await run(browser,1440); await run(browser,390); }
  finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
