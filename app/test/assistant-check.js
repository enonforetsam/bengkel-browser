#!/usr/bin/env node
'use strict';
// Source-level browser test. Every request is intercepted, including both providers.
// PLAYWRIGHT=/path/to/playwright CHROMIUM=/path/to/chrome node app/test/assistant-check.js [screenshots-folder]
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const read = file => fs.readFileSync(path.join(__dirname, '../..', file), 'utf8');
const pageSource = read('app/src/index.html').replace(/<script[^>]*><\/script>/g, '')
  .replace(/<link[^>]*(?:workspace|ideas|notes|planner|share|extras|research|studio|live|finish|submission|board|connected|passages|impact|frames|workbench|bench-edit|bench-crm|bench-ai|business|interview|memory|connect)\.css[^>]*>/g, '')
  .replace('</body>', '<script src="secrets.js"></script><script src="chat.js"></script><script src="icons.js"></script><script src="assistant.js"></script></body>');
const files = {
  '/': pageSource,
  '/typography.css': read('web/typography.css'),
  '/appearance.css': read('web/appearance.css'),
  '/panes.css': read('app/src/panes.css'),
  '/home.css': read('app/src/home.css'),
  '/app.css': read('web/app.css'),
  '/browser.css': read('app/src/browser.css'),
  '/assistant.css': read('app/src/assistant.css'),
  '/assistant.js': read('app/src/assistant.js'),
  '/icons.js': read('app/src/icons.js'),
  '/chat.js': read('app/src/lib/chat.js'),
  '/secrets.js': 'window.BKSecrets = (()=>{ const module={};\n' + read('src/core/secrets.js') + '\nreturn module.exports;})();'
};

async function check(browser, width, theme) {
  const page = await browser.newPage({ viewport: { width, height: width > 600 ? 900 : 844 } });
  page.setDefaultTimeout(4000);
  const errors = [], calls = [], shots = process.argv[2];
  const project = { id: 'coffee', name: 'Kopi Club' };
  const cards = [
    { id: 'one', title: 'Prepare the pop-up menu', detail: 'Print prices. password=example1234', tag: 'Launch', status: 'upcoming', checklist: [{ text: 'Set prices', done: true }] },
    { id: 'two', title: 'Keep this card private', detail: 'Do not send', status: 'idea' }
  ];
  const plan = { summary: 'Launch checklist', tasks: [
    { title: 'Print menu', detail: 'Test <img src=x onerror=alert(1)>', tag: 'Food', status: 'built', id: 'one' },
    { title: 'Set out cups', detail: 'Before opening', tag: 'Service' }
  ] };
  let answer = '```json\n' + JSON.stringify(plan) + '\n```';
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (/Content Security Policy/i.test(m.text())) errors.push(m.text()); });
  await page.route('**/*', async route => {
    const req = route.request(), { pathname, hostname } = new URL(req.url());
    if (hostname === 'assistant.test') {
      if (/^\/fonts\/[\w.-]+\.woff2$/.test(pathname) || pathname === '/icon.svg')
        return route.fulfill({ path: path.join(__dirname, '../../web', pathname) });
      if (/^\/fonts\/[\w.-]+\.woff2$/.test(pathname) || pathname === '/icon.svg') {
        return route.fulfill({ path: path.join(__dirname, '../../web', pathname) });
      }
      if (Object.hasOwn(files, pathname)) return route.fulfill({
        contentType: pathname === '/' ? 'text/html' : pathname.endsWith('.css') ? 'text/css' : 'application/javascript',
        body: files[pathname]
      });
    }
    if (!['api.openai.com','api.anthropic.com'].includes(hostname)) {
      errors.push(req.url());
      return route.abort();
    }
    calls.push({ hostname, payload: req.postDataJSON() });
    return route.fulfill({ json: { choices: [{ message: { content: answer } }], content: [{ type: 'text', text: answer }] } });
  });
  await page.goto('https://assistant.test/');
  await page.evaluate(({ project, cards, theme }) => {
    document.documentElement.dataset.theme = theme;
    document.body.replaceChildren();
    window.added = [];
    window.results = [];
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: text => { window.copied = text; } } });
    window.openTool = (selected, initial) => BKAssistant.open({
      initial,
      addResult: async (title, text) => { window.results.push({ title, text }); },
      project, cards, selected,
      icon(name) {
        const make = tag => document.createElementNS('http://www.w3.org/2000/svg', tag);
        const svg = make('svg');
        svg.setAttribute('class','bk-ic');
        svg.setAttribute('viewBox','0 0 24 24');
        for (const [tag, attrs] of BKIcons[name]) {
          const child = make(tag);
          for (const [k,v] of Object.entries(attrs)) child.setAttribute(k, v);
          svg.append(child);
        }
        return svg;
      },
      settings(focus) {
        if (focus !== 'chat') throw new Error('Wrong settings');
        const dlg = document.createElement('dialog');
        document.body.append(dlg);
        dlg.showModal();
        BKChat.setKey('openai', 'mock-provider-key', false);
        setTimeout(() => { dlg.close(); dlg.remove(); }, 0);
      },
      addTasks: async tasks => { window.added.push(...tasks); }
    });
    openTool(['one']);
  }, { project, cards, theme });
  const click = name => page.getByRole('button', { name, exact: true }).click();
  const shot = async name => {
    assert(await page.locator('.as-dialog').evaluate(el => el.scrollWidth <= el.clientWidth + 1), 'No horizontal scroll');
    if (shots) await page.screenshot({ path: path.join(shots, name + '-' + width + '.png'), animations: 'disabled' });
  };
  await shot('brief');
  await click('Copy brief');
  const copied = await page.evaluate(() => window.copied);
  assert.match(copied, /Prepare the pop-up menu/);
  assert.match(copied, /\[x\] Set prices/);
  assert.doesNotMatch(copied, /Keep this card private|example1234/);
  // Neither drafting nor summarisation should send or write anything without a key.
  for (const mode of ['Write a draft', 'Summarise']) {
    await click(mode);
    await page.getByLabel('Message').fill('Try without credentials');
    assert.equal(await page.getByRole('button', { name: 'Send', exact: true }).count(), 0);
    assert(await page.getByRole('button', { name: 'Add API key' }).isVisible());
    assert.equal(calls.length, 0);
    assert.deepEqual(await page.evaluate(() => results), []);
  }
  await click('Plan tasks');
  await click('Add API key');
  await page.getByRole('button',{name:'Send',exact:true}).waitFor();
  await page.getByLabel('Message').fill('Keep it small');
  await page.locator('.as-preview summary').click();
  const preview = await page.locator('.as-preview pre').innerText();
  assert.match(preview, /Keep it small/);
  assert.match(preview, /Prepare the pop-up menu/);
  assert.doesNotMatch(preview, /Keep this card private|example1234|mock-provider-key/);
  assert.equal(calls.length, 0);
  await page.locator('.as-preview summary').click();
  await shot('send');
  await click('Send');
  await page.getByText('Review suggested tasks').waitFor();
  assert.equal(calls.length, 1);
  assert.equal(calls[0].hostname, 'api.openai.com');
  assert.doesNotMatch(JSON.stringify(calls[0]), /Keep this card private|example1234|mock-provider-key/);
  for (const m of calls[0].payload.messages) assert(preview.includes(m.content));
  assert.deepEqual(await page.evaluate(() => added), []);
  assert.equal(await page.locator('.as-reply img').count(), 0);
  await page.getByRole('checkbox', { name: /Set out cups/ }).uncheck();
  await shot('review');
  await click('Add 1 task');
  assert.deepEqual(await page.evaluate(() => added), [{ title: 'Print menu', detail: plan.tasks[0].detail, tag: 'Food' }]);
  await page.locator('dialog').waitFor({ state: 'detached' });
  await page.evaluate(() => { BKChat.setKey('anthropic', 'another-mock-key', false); openTool([]); });
  answer = 'Plain answer';
  await page.getByLabel('Message').fill('What is a pop-up?');
  await click('Send');
  await page.getByLabel('Answer', { exact: true }).waitFor();
  assert.equal(calls[1].hostname, 'api.anthropic.com');
  assert.equal(calls[1].payload.messages[0].content, 'What is a pop-up?');
  await click('Group ideas');
  await page.locator('.as-picker summary').click();
  await page.getByRole('checkbox', { name: /Keep this card private/ }).check();
  await click('Send');
  await page.getByText(/Couldn’t read a task list/).waitFor();
  assert.match(JSON.stringify(calls[2]), /Keep this card private/);
  assert.doesNotMatch(JSON.stringify(calls[2]), /Prepare the pop-up menu|What is a pop-up/);
  assert.equal(await page.evaluate(() => added.length), 1);
  answer = 'Build the menu and test the prices.';
  await click('Agent brief');
  await click('Refine with AI');
  assert.equal(calls.length, 3);
  await click('Send');
  await page.getByLabel('Refined brief', { exact: true }).waitFor();
  await click('Copy brief');
  assert.equal(await page.evaluate(() => copied), answer);
  // Launch the selected-card actions directly, the same way the workspace menu does.
  await click('Close assistant');
  await page.locator('dialog').waitFor({ state: 'detached' });
  const edited = 'Final draft for review.\nCheck the posted prices.';
  for (const [action, mode, output] of [['summarize', 'Summarise', 'Summary'], ['draft', 'Write a draft', 'Draft']]) {
    const before = calls.length;
    await page.evaluate(action => openTool(['one'], action), action);
    assert.equal(await page.getByRole('button', { name: mode, exact: true }).getAttribute('aria-pressed'), 'true');
    const message = output + ' for the shop team';
    await page.getByLabel('Message').fill(message);
    await page.locator('.as-preview summary').click();
    const visible = await page.locator('.as-preview pre').innerText();
    assert.match(visible, /Prepare the pop-up menu/);
    assert(visible.includes(message));
    assert.doesNotMatch(visible, /Keep this card private|example1234|another-mock-key|Try without credentials/);
    assert.equal(calls.length, before);
    answer = output + ' from the provider';
    await click('Send');
    const result = page.getByLabel(output, { exact: true });
    await result.waitFor();
    assert.equal(await result.inputValue(), answer);
    assert.equal(calls.length, before + 1);
    const payload = calls.at(-1).payload;
    assert.equal(payload.messages.length, 1);
    assert.match(payload.system, action === 'draft' ? /editable text draft/i : /summari[sz]e/i);
    assert(visible.includes(payload.system) && visible.includes(payload.messages[0].content));
    assert.deepEqual(await page.evaluate(() => results), []);
    if (action === 'draft') {
      assert(await result.isEditable());
      await result.fill(edited);
      await shot('draft');
      assert.deepEqual(await page.evaluate(() => results), []);
      await click('Save as idea');
      assert.deepEqual(await page.evaluate(() => results), [{ title: 'Draft · Prepare the pop-up menu', text: edited }]);
    } else {
      await click('Close assistant');
    }
    await page.locator('dialog').waitFor({ state: 'detached' });
    assert.equal(calls.length, before + 1, 'Closing or editing a result never triggers an extra send');
    assert.equal(await page.evaluate(() => added.length), 1, 'Text results must not create task proposals');
  }
  await page.evaluate(() => openTool(['one']));
  await click('Break down tasks');
  await page.evaluate(() => {
    window.BKChat.ask = (system, messages, signal) => new Promise((_, reject) => {
      signal.addEventListener('abort', () => {
        window.cancelled = true;
        reject(new DOMException('Stopped', 'AbortError'));
      });
    });
  });
  await click('Send');
  await click('Stop');
  await page.getByText('Stopped.').waitFor();
  assert.equal(await page.evaluate(() => window.cancelled), true);
  assert.equal(await page.evaluate(() => added.length), 1);
  await page.keyboard.press('Escape');
  await page.locator('dialog').waitFor({ state: 'detached' });
  assert.deepEqual(errors, []);
  await page.close();
  console.log(width, theme, 'local brief, selection privacy, explicit AI request, proposal review, malformed reply, summary, edited draft, chat, CSP OK');
}

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM });
  try {
    await check(browser, 1440, 'dark');
    await check(browser, 390, 'light');
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
