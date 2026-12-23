'use strict';
// node app/build.js && node app/test/canvas-tools-check.js [https://preview.example]
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs/promises');
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const remote = process.argv[2] && process.argv[2] !== 'local';
const origin = remote ? new URL(process.argv[2]).origin : 'https://workspace.test';
const errors = [];
const title = 'Front window display';
const text = Buffer.from('Open the bookshop at eight.\n');
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=', 'base64');

async function workshop(browser, mobile = false) {
  const page = await browser.newPage({
    viewport: mobile ? { width: 390, height: 844 } : { width: 1520, height: 960 },
    colorScheme: mobile ? 'light' : 'dark', hasTouch: mobile, reducedMotion: 'reduce'
  });
  page.setDefaultTimeout(8000);
  page.on('pageerror', e => errors.push(e.message));
  await page.route('**/*', route => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.origin !== origin || request.method() !== 'GET' || !url.pathname.startsWith('/app/')) {
      errors.push('Unexpected request: ' + request.method() + ' ' + url.origin + url.pathname);
      return route.abort();
    }
    if (remote) return route.continue();
    return route.fulfill({ path: path.join(__dirname, '../dist', url.pathname.slice(5) || 'index.html') });
  });
  await page.goto(origin + '/app/#/canvas', { timeout: 30000 });
  await page.locator('.bki-free [data-canvas-board]').waitFor();
  await page.evaluate(() => document.fonts.ready);
  assert.deepEqual(await page.evaluate(() => BengkelBrowser.benches()), [], 'Opening the canvas saved the sample');
  return page;
}
const tool = (page, name) => page.locator('[data-tool="' + name + '"]');
const shape = (page, name) => page.locator('[data-idea-id][data-shape="' + name + '"]');
const button = (page, name) => page.getByRole('button', { name, exact: true });
const drag = async (page, x, y, dx, dy) => {
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + dx, y + dy, { steps: 10 });
  await page.mouse.up();
};

// Find a vacant patch in the current camera. The mobile camera starts closer to the board.
async function emptySpot(page, w, h) {
  const point = await page.locator('.bki-free .bki-area').evaluate((area, [w, h]) => {
    const bounds = area.getBoundingClientRect();
    const obstacles = [...area.querySelectorAll('[data-canvas-board],[data-idea-id],.bki-hint')]
      .map(n => n.getBoundingClientRect());
    for (let top = bounds.top + 12; top < bounds.bottom - h - 12; top += 16) {
      for (let left = bounds.left + 12; left < bounds.right - w - 12; left += 16) {
        if (obstacles.some(o => o.width && left < o.right + 6 && left + w > o.left - 6 &&
            top < o.bottom + 6 && top + h > o.top - 6)) continue;
        const x = left + w / 2, y = top + h / 2;
        const target = document.elementFromPoint(x, y);
        if (area.contains(target) && !target.closest('button')) return { x, y };
      }
    }
  }, [w, h]);
  assert.ok(point, 'No vacant patch of canvas');
  return point;
}

async function desktop(page) {
  await tool(page, 'shapes').click();
  await page.locator('[data-shape-tool=rectangle]').click();
  const { x, y } = await emptySpot(page, 212, 170);
  await drag(page, x - 92, y - 66, 174, 118);
  const rect = shape(page, 'rectangle');
  await rect.waitFor();
  const width = () => rect.evaluate(el => el.offsetWidth);
  const before = await width();
  await rect.hover();
  const handle = rect.locator('.bki-resize');
  await handle.waitFor();
  const box = await handle.boundingBox();
  await drag(page, box.x + box.width / 2, box.y + box.height / 2, 32, 20);
  await page.waitForFunction(w => document.querySelector('[data-idea-id][data-shape=rectangle]')?.offsetWidth > w, before);
  // During pointer motion the preview has its new width before the IndexedDB commit.
  const saved = () => page.waitForFunction(() => document.querySelector('.ws-saved').textContent === 'Saved in this browser');
  await saved();
  const resized = await width();
  await page.locator('.ws-undo').click();
  await page.waitForFunction(w => document.querySelector('[data-idea-id][data-shape=rectangle]')?.offsetWidth === w, before);
  await saved();
  await page.keyboard.press('Control+Shift+z');
  await page.waitForFunction(w => document.querySelector('[data-idea-id][data-shape=rectangle]')?.offsetWidth === w, resized);

  await saved();
  const label = rect.locator('.bki-label');
  await label.click();
  const editor = page.locator('.ws-editor[open]');
  await editor.getByLabel('Title', { exact: true }).fill(title);
  await button(editor, 'Save').click();
  await editor.waitFor({ state: 'hidden' });
  assert.equal(await label.textContent(), title);
  await tool(page, 'fit').click();
  await tool(page, 'connect').click();
  await label.click();
  await page.locator('.bki-label').filter({ hasText: 'Pair kopi' }).click();
  await page.locator('.bki-link').first().waitFor({ state: 'attached' });

  for (const [key, name, mimeType, buffer] of [
    ['image', 'poster.png', 'image/png', png], ['file', 'bookshop.txt', 'text/plain', text]
  ]) {
    const [chooser] = await Promise.all([page.waitForEvent('filechooser'), tool(page, key).click()]);
    await chooser.setFiles({ name, mimeType, buffer });
    await page.locator('[data-idea-id]').filter({ hasText: name }).waitFor();
  }
  return resized;
}

async function persisted(page, resized) {
  await page.reload();
  await page.locator('.ws-project-name').waitFor();
  if (!await page.locator('.bki-free').count()) await button(page, 'Canvas').click();
  const rect = shape(page, 'rectangle');
  await rect.waitFor();
  assert.equal(await rect.locator('.bki-label').textContent(), title);
  assert.equal(await rect.evaluate(el => el.offsetWidth), resized);
  const { linked, attachment, image } = await page.evaluate(title => {
    const { cards, canvas } = BKWorkspace.read(BengkelBrowser.benches()[0].id);
    const id = cards.find(c => c.title === title).id;
    return {
      linked: canvas.links.some(l => l.from === id && cards.some(c => c.id === l.to && c.title.includes('Pair kopi'))),
      attachment: cards.find(c => c.attachment?.name === 'bookshop.txt')?.attachment.data,
      image: cards.find(c => c.title === 'poster.png')?.image
    };
  }, title);
  assert.ok(linked, 'Connector endpoints were lost');
  assert.equal(attachment, text.toString('base64'));
  assert.match(image, /^data:image\/(jpeg|webp|png);base64,/);
  const pic = page.locator('[data-idea-id]').filter({ hasText: 'poster.png' }).locator('img').first();
  await pic.evaluate(img => img.decode());
  return image;
}

async function run(browser) {
  const source = await workshop(browser);
  const resized = await desktop(source);
  const expected = await persisted(source, resized);
  await source.locator('.ws-more').click();
  const [download] = await Promise.all([source.waitForEvent('download'), button(source, 'Download backup').click()]);
  const bytes = await fs.readFile(await download.path());
  await source.close();

  const restored = await workshop(browser);
  await restored.locator('.ws-more').click();
  await button(restored, 'Import backup').click();
  await restored.locator('dialog input[accept*=".zip"]').setInputFiles({
    name: 'kopi-club.zip', mimeType: 'application/zip', buffer: bytes
  });
  await restored.getByRole('button',{name:'Restore as new',exact:true}).click();
  await restored.locator('dialog .bk-status').filter({ hasText: 'Imported 1 project' }).waitFor();
  assert.equal(await persisted(restored, resized), expected, 'Restored image changed');
  await restored.close();

  const phone = await workshop(browser, true);
  await tool(phone, 'fit').tap();
  await tool(phone, 'shapes').tap();
  await phone.locator('[data-shape-tool=ellipse]').tap();
  const point = await emptySpot(phone, 88, 64);
  await phone.touchscreen.tap(point.x, point.y);
  await shape(phone, 'ellipse').waitFor();
  assert.equal(await shape(phone,'ellipse').evaluate(n => getComputedStyle(n,'::before').borderTopLeftRadius), '50%');
  await tool(phone,'shapes').tap();
  await phone.locator('[data-shape-tool=text]').tap();
  const textPoint = await emptySpot(phone, 54, 34);
  await phone.touchscreen.tap(textPoint.x,textPoint.y);
  const inline = phone.locator('.bki-rename');
  await inline.fill('Saturday morning');
  await inline.press('Enter');
  await phone.locator('.bki-label').filter({hasText:'Saturday morning'}).waitFor();
  await phone.reload();
  await phone.locator('.bki-free .bki-label').filter({hasText:'Saturday morning'}).waitFor();
  assert.ok(await phone.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'Mobile overflow');
  await phone.close();
  assert.deepEqual(errors, []);
  console.log('PASS', origin, 'canvas shapes, resize, undo/redo, edit, connector, local media, reload, ZIP restore, touch, request isolation');
}

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || process.env.CHROME || undefined });
  try { await run(browser); } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
