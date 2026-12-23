#!/usr/bin/env node
'use strict';
// After building the browser edition, run with the PLAYWRIGHT and CHROMIUM options from app/README.md.
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const assert = require('node:assert/strict');
const path = require('node:path');
const shots = process.argv[2];

async function check(browser, width) {
  const page = await browser.newPage({ viewport: { width, height: width > 600 ? 900 : 844 }, colorScheme: width > 600 ? 'dark' : 'light' });
  const errors = [];
  page.setDefaultTimeout(5000);
  page.on('pageerror', err => errors.push(err.message));
  page.on('console', m => { if (/Content Security Policy/i.test(m.text())) errors.push(m.text()); });
  await page.route('**/*', async r => {
    const { hostname, pathname } = new URL(r.request().url());
    if (hostname !== 'workspace.test' || !pathname.startsWith('/app/')) {
      errors.push(r.request().url());
      return r.abort();
    }
    await r.fulfill({ path: path.join(__dirname, '../dist', pathname.slice(5) || 'index.html') });
  });
  const click = name => (name === 'More options' ? page : page.locator('dialog[open]')).getByRole('button', { name, exact: true }).click();
  const notes = page.locator('.ws-notes[open]');
  const map = page.locator('.ws-map[open]');
  const area = notes.locator('textarea');
  const open = async () => {
    await click('More options');
    await click('Project notes');
    await area.waitFor();
  };
  const shot = async (d, name) => {
    assert(await d.evaluate(el => el.scrollWidth <= el.clientWidth + 1), 'No horizontal overflow in ' + name);
    if (shots) await page.screenshot({ path: path.join(shots, name + '-' + width + '.png'), animations: 'disabled' });
  };
  const get = file => page.evaluate(file => BKStore.io.get('kopi-club/' + file), file);
  await page.goto('https://workspace.test/app/#/board');
  await open();
  const original = await area.inputValue();
  assert.match(original, /\[\[menu\]\]/);
  await shot(notes,'context');
  await notes.locator('.nt-links').getByText('menu').click();
  assert.match(await area.inputValue(), /Saturday menu/);
  await click('Project map');
  await map.locator('.bk-map-svg').waitFor();
  assert.equal(await map.locator('.bk-node').count(), 6);
  assert.equal(await get('context.md'), undefined);
  await shot(map,'map');
  await click('Zoom in');
  await click('Fit');
  await map.locator('[data-id="n:kopi-club/menu.md"]').press('Enter');
  await click('Open note');
  assert.match(await area.inputValue(), /Saturday menu/);
  await click('Decisions');
  await area.fill('A decision');
  page.once('dialog', d => d.dismiss());
  await page.keyboard.press('Escape');
  assert.equal(await area.inputValue(), 'A decision');
  await click('Save note');
  await notes.getByText('Saved', { exact: true }).waitFor();
  assert.equal(await get('decisions.md'), 'A decision');
  assert.equal(await get('context.md'), original);
  await click('New note');
  await page.getByLabel('Note name').fill('Context');
  await area.fill('Name conflict');
  await click('Save note');
  await notes.getByText(/already exists/).waitFor();
  assert.equal(await get('context.md'), original);
  await page.getByLabel('Note name').fill('Launch plan');
  const long = '# Launch\n\n' + 'x'.repeat(74000) + '\n[[context]]\nOriginal end\n';
  await area.fill(long);
  await page.keyboard.press('Control+s');
  await notes.getByText('Saved', { exact: true }).waitFor();
  await click('Close');
  await page.reload();
  await open();
  await click('launch-plan');
  assert.equal(await area.inputValue(), long);
  await area.fill(long + 'Next line\n');
  await click('Save note');
  await notes.getByText('Saved', { exact: true }).waitFor();
  assert.equal(await get('launch-plan.md'), long + 'Next line\n');
  await click('Close');
  await page.evaluate(() => BKWorkspace.createProject('Tea House'));
  await open();
  await click('Project map');
  await map.locator('.bk-map-svg').waitFor();
  assert.equal(await map.locator('.bk-node.is-project').count(), 2);
  await click('List');
  await map.locator('section').filter({ hasText:'Tea House' }).getByText('Context').click();
  assert.match(await area.inputValue(), /Tea House/);
  await click('Close');
  await page.getByText('Tea House', { exact: true }).first().waitFor();
  assert.deepEqual(errors, []);
  await page.close();
  console.log(width, 'Notes and map OK. Sample preview, wiki links, duplicate name, discard protection, save, 74K note and cross-project navigation.');
}
(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM });
  try { await check(browser, 1440); await check(browser, 390); }
  finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
