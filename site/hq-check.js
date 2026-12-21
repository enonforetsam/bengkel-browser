'use strict';
// After node site/build.js, run PLAYWRIGHT=... CHROME=... node site/hq-check.js
const assert = require('node:assert/strict');
const path = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const origin = 'https://bengkel.test';
const titles = { student: 'Student HQ', startup: 'Startup HQ', sme: 'SME Mini' };

async function check(browser, width, height) {
  const mobile = width < 600;
  const page = await browser.newPage({ viewport: { width, height }, hasTouch: mobile, reducedMotion: 'reduce' });
  page.setDefaultTimeout(8000);
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) return route.abort();
    const name = url.pathname.slice(1) + (url.pathname.endsWith('/') ? 'index.html' : '');
    return route.fulfill({ path: path.join(__dirname, 'dist', name) });
  });
  // Keep the access log across reloads, even if the preview catches an error.
  await page.exposeFunction('recordAccess', key => errors.push('App storage access via ' + key));
  await page.addInitScript(() => {
    for (const [proto, methods] of [
      [IDBFactory.prototype, ['open', 'deleteDatabase', 'databases']],
      [Storage.prototype, ['getItem', 'setItem', 'removeItem', 'clear']]
    ]) for (const key of methods) {
      const original = proto[key];
      proto[key] = function (...args) {
        const appearance = key === 'getItem' && ['bengkel.theme','bengkel.appearance'].includes(args[0]);
        if (!appearance && (proto === IDBFactory.prototype || key === 'clear' || /^bengkel[.-]/.test(args[0]))) window.recordAccess(key);
        return original.apply(this, args);
      };
    }
  });
  const $ = sel => page.locator(sel);
  const click = sel => mobile ? $(sel).tap() : $(sel).click();
  const text = () => $('#hq-content').innerText();
  const fit = async state => {
    const overflow = await page.evaluate(() =>
      [...document.querySelectorAll('html,#bengkel-hq,.hq-nav,.hq-bar,#hq-prefs,#hq-content')]
        .filter(el => el.scrollWidth > el.clientWidth + 1).map(el => el.id || el.className || el.tagName));
    assert.deepEqual(overflow, [], width + 'px overflow in ' + state + ' ' + overflow);
  };
  async function active(group, key, select = true) {
    const attr = 'button[data-' + group + '="' + key + '"]';
    if (select) await click(attr);
    await $(attr + '[aria-pressed="true"]').waitFor();
    assert.equal(await $('button[data-' + group + '][aria-pressed="true"]').count(), 1);
    if (group === 'hq') assert.equal(await $('h1').innerText(), titles[key]);
    await fit(key);
  }
  const task = $('[data-task="1"]'), lead = $('[data-lead="0"]');
  try {
    await page.goto(origin + '/hq/#student');
    await page.evaluate(() => document.fonts.ready);
    await active('hq', 'student', false);
    await active('mode', 'page', false);
    assert.equal(await task.isChecked(), false);
    await click('[data-task="1"]');
    assert.ok(await task.isChecked());
    assert.doesNotMatch(await text(), /150\s*g\b/i);
    await click('[data-act="answer"]');
    assert.match(await text(), /150\s*g\b/i);
    await active('hq', 'startup');
    assert.equal(await lead.inputValue(), '1');
    await lead.selectOption('4');
    assert.equal(await $('.hq-metrics b').last().innerText(), '1');
    await $('[data-slot]').selectOption('4');
    await click('[data-file="2"]');
    assert.match(await $('#hq-source').innerText(), /Fri at 10 am/);
    await active('mode', 'page');
    await active('hq', 'sme');
    assert.match(await text(), /40\s*\/\s*60\s*boxes/i);
    for (const status of [/received/i, /packed/i, /dispatched/i]) {
      const before = await text();
      assert.match(before, /RM\s*240\b/);
      await click('[data-act="advance"]');
      assert.notEqual(await text(), before);
      assert.match(await text(), status);
    }
    assert.match(await text(), /RM\s*240\b/);
    await click('[data-file="2"]');
    assert.match(await $('#hq-source').innerText(), /Driver collected/);
    assert.doesNotMatch(await $('#hq-source').innerText(), /RM|payment|deposit/i);
    await active('mode', 'page');
    await click('[data-act="pay"]');
    assert.match(await text(), /RM\s*0\b/);
    await fit('paid');
    await active('hq', 'student');
    assert.ok(await task.isChecked());
    await active('mode', 'canvas');
    const nodes = $('button[data-node]');
    assert.equal(await nodes.count(), 4);
    const x = () => nodes.first().evaluate(node => node.offsetLeft);
    const before = await x();
    await nodes.first().press('ArrowRight');
    assert.ok(await x() > before, 'ArrowRight should move the canvas card');
    await active('mode', 'links');
    await click('[data-note="0"]');
    assert.match(await $('.hq-file h2').innerText(), /\.md\b/i);
    assert.match(await $('#hq-source').innerText(), /\[\[Crossing report\]\]/);
    await click('.hq-wiki [data-file="1"]');
    assert.match(await $('#hq-source').innerText(), /\[x\] Compare walking times/);
    await click('.hq-refs [data-file="0"]');
    assert.equal(await $('.hq-file h2').innerText(), 'Study week.md');
    await fit('source');
    await active('mode', 'page');
    assert.ok(await task.isChecked());
    await click('#hq-options');
    await fit('customise');
    const cover = $('#hq-cover'), initial = await cover.isChecked();
    await click('#hq-cover');
    assert.equal(await cover.isChecked(), !initial);
    await click('[data-act="reset"]');
    assert.equal(await task.isChecked(), false);
    assert.equal(await cover.isChecked(), initial);
    await active('hq', 'sme');
    assert.match(await text(), /RM\s*0\b/);
    await active('hq', 'startup');
    assert.equal(await lead.inputValue(), '4');
    await page.reload();
    await active('hq', 'startup', false);
    assert.equal(await lead.inputValue(), '1');
    await active('hq', 'sme');
    assert.match(await text(), /40\s*\/\s*60\s*boxes/i);
    assert.match(await text(), /RM\s*240\b/);
    assert.deepEqual(errors, []);
    console.log('PASS HQ', width, 'workspaces, views, reset, reload, no workspace storage access');
  } finally { await page.close(); }
}

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROME || process.env.CHROMIUM || undefined });
  try {
    for (const [w, h] of [[1440, 900], [390, 844], [320, 640]]) await check(browser, w, h);
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
