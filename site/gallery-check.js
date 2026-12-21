'use strict';
// Exercise the built site, with real downloads and a disposable browser profile.
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const { once } = require('node:events');
const { chromium, webkit } = require(process.env.PLAYWRIGHT || 'playwright');
const server = require('./serve');

async function check(browser, origin, width) {
  const page = await browser.newPage({
    viewport: { width, height: width < 600 ? 844 : 940 },
    hasTouch: width < 600, reducedMotion: 'reduce'
  });
  const problems = [];
  page.setDefaultTimeout(8000);
  page.on('pageerror', e => problems.push(e.message));
  page.on('response', r => { if (r.status() >= 400) problems.push(r.status() + ' ' + r.url()); });
  page.on('request', r => {
    const url = new URL(r.url());
    if (/^https?:/.test(url.protocol) &&
        (url.origin !== origin || url.pathname.startsWith('/api/') || r.method() !== 'GET')) {
      problems.push(r.method() + ' ' + url.pathname);
    }
  });
  await page.goto(origin);
  await page.evaluate(() => document.fonts.ready);
  await page.waitForFunction(() => {
    const c = document.querySelector('#heroDither');
    return getComputedStyle(c).visibility === 'visible' &&
      c.getContext('2d').getImageData(12, 10, 1, 1).data[0] > 200;
  });
  if (process.env.SHOTS) await page.screenshot({ path: process.env.SHOTS + '/home-' + width + '.png' });
  await page.click('.hero .browse');
  await page.waitForSelector('#results .tile');
  assert.equal(await page.locator('#results .tile').count(), 6);
  await page.fill('input[type=search]', 'wedding');
  await page.click('#results [href="#kit/starter-wedding"]');
  await page.click('#remix');
  const title = 'Photo shoot ' + width;
  await page.fill('[data-field=name]', title);
  await page.fill('[data-field=author]', 'Draft author');
  await page.reload();
  assert.equal(await page.inputValue('[data-field=name]'), title);
  for (let i = 0; i < 3; i++) await page.click('#editor [type=submit]');
  await page.waitForSelector('#try-kit');
  const [saved] = await Promise.all([page.waitForEvent('download'), page.click('#export')]);
  const file = await saved.path();
  const kit = JSON.parse(await fs.readFile(file, 'utf8'));
  assert.equal(kit.name, title);
  assert.ok(kit.panels.flat().length && kit.actions.length);
  assert.equal(kit.author, undefined);
  await page.click('#editor [type=submit]');
  await page.waitForSelector('#drafts .tile');
  await page.click('#create');
  await page.setInputFiles('#kit-file', { name: 'kit.json', mimeType: 'application/json', buffer: await fs.readFile(file) });
  await page.waitForFunction(name => document.querySelector('[data-field=name]')?.value === name, title);
  await page.click('[data-step="3"]');
  await page.click('#try-kit');
  await page.waitForSelector('[data-market-install]');
  await page.click('[data-market-install]');
  await page.waitForSelector('#cc-body .widget');
  assert.ok((await page.innerText('#cc-body h1')).includes(title));
  await page.reload();
  await page.waitForSelector('#cc-body .widget');
  assert.ok((await page.innerText('#cc-body h1')).includes(title));
  assert.deepEqual(problems, []);
  console.log('PASS', width, 'starter kits, drafts, export, import and install without a backend');
  await page.close();
}
(async () => {
  const wk = process.env.WK === '1';
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const browser = await (wk ? webkit : chromium).launch({ executablePath: wk ? process.env.WEBKIT : process.env.CHROME });
  try {
    const origin = 'http://127.0.0.1:' + server.address().port;
    for (const width of [1440, 390]) await check(browser, origin, width);
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; }).finally(() => server.close());
