'use strict';
// After node site/build.js: PLAYWRIGHT=... node site/landing-check.js [local|https://…]
const assert = require('node:assert/strict');
const path = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const local = !process.argv[2] || process.argv[2] === 'local';
const origin = local ? 'https://bengkel.test' : new URL(process.argv[2]).origin;

async function check(browser, width, height) {
  const mobile = width < 600;
  const page = await browser.newPage({
    viewport: { width, height }, hasTouch: mobile, reducedMotion: mobile ? 'reduce' : 'no-preference'
  });
  page.setDefaultTimeout(8000);
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  if (local) await page.route(origin + '/**', route => {
    const pathName = new URL(route.request().url()).pathname;
    const name = pathName.slice(1) + (pathName.endsWith('/') ? 'index.html' : '');
    return route.fulfill({ path: path.join(__dirname, 'dist', name) });
  });
  // Only the two appearance keys may be read. Keep workspace records and secrets out of the demo.
  await page.addInitScript(() => {
    window.appAccess = [];
    for (const [proto, methods] of [
      [IDBFactory.prototype, ['open', 'deleteDatabase']],
      [Storage.prototype, ['getItem', 'setItem', 'removeItem', 'clear']]
    ]) for (const key of methods) {
      const original = proto[key];
      proto[key] = function (...args) {
        const appearance = key === 'getItem' && ['bengkel.theme','bengkel.appearance'].includes(args[0]);
        if (!appearance && (proto === IDBFactory.prototype || key === 'clear' || /^bengkel[.-]/.test(args[0]))) window.appAccess.push(key);
        return original.apply(this, args);
      };
    }
  });

  const demo = page.locator('#demo');
  const click = el => mobile ? el.tap() : el.click();
  const view = key => demo.locator('button[data-view="' + key + '"]');
  const sample = demo.locator('#sample');
  const visible = sel => sample.locator(sel + ':visible');
  const fit = async state => {
    const clipped = await page.evaluate(() => {
      const nodes = document.querySelectorAll('nav .actions a,nav .links>*,.hero .btn,.hero h1>span,.hero li,.kit-tour a,.kit-tour h3,#demo a,#demo .sample-switch button,#planner-examples a,#demo [data-view],#demo [data-reset],#hack .btn,#examples a,#faq summary');
      return document.documentElement.scrollWidth > innerWidth || [...nodes].some(node => {
        const r = node.getBoundingClientRect();
        return r.width && (r.left < -1 || r.right > innerWidth + 1);
      });
    });
    assert.ok(!clipped, width + ' overflow in ' + state);
  };
  try {
    await page.goto(origin, { timeout: 30000 });
    await page.evaluate(() => document.fonts.ready);
    for (const link of ['.hero .primary','.nav-open','.closing .primary']) {
      assert.equal(await page.locator(link).getAttribute('href'), '/workshop/');
    }
    assert.equal(await page.locator('#classic-planner').getAttribute('href'), '/app/');
    const starters = [
      { slug:'student', name:'Student HQ', centre:'student' },
      { slug:'startup', name:'Startup HQ', centre:'entrepreneur' },
      { slug:'sme', name:'SME Mini', centre:'small' }
    ];
    const featured = page.locator('#workshop-examples a');
    assert.equal(await featured.count(), starters.length);
    for (const [i, {slug, name, centre}] of starters.entries()) {
      const starter = featured.nth(i);
      assert.equal(await starter.getAttribute('href'), '/hq/#' + slug);
      assert.equal(await starter.locator('strong').innerText(), name);
      const image = starter.locator('img');
      assert.equal(await image.getAttribute('src'), '/art/' + centre + '.svg');
      assert.ok(await image.evaluate(async img => {await img.decode();return img.naturalWidth>0}));
    }
    assert.equal(await page.locator('footer a[href="/emojis/"]').innerText(),'Emoji packs');
    const logo = page.locator('.logo img');
    const iconURL = await logo.getAttribute('src');
    assert.equal(new URL(iconURL, origin).pathname,'/icon.svg');
    const tabIcon = await page.locator('link[rel=icon]').getAttribute('href');
    assert.match(tabIcon, /^data:image\/svg\+xml,/);
    assert.ok((await logo.evaluate(el=>getComputedStyle(el).content)).includes(tabIcon));
    assert.ok(await logo.evaluate(async i=>{await i.decode();return i.naturalWidth>0}));
    assert.equal(await page.locator('.hero img').count(),0,'The café belongs in the landscape');
    assert.equal(await page.locator('h1').textContent(), 'Build your workspace.');
    assert.deepEqual(await page.locator('.hero .meta li').allTextContents(), ['Create a kit','Try live demo']);
    assert.equal(await page.locator('.hero .meta a').first().getAttribute('href'), '/marketplace/#create');
    for (const link of ['.hero .browse', '.market-nav', '.kit-intro .more']) {
      assert.equal(await page.locator(link).getAttribute('href'), '/marketplace/');
    }
    const wedding = require('./marketplace/starters.json').find(k=>k.id==='starter-wedding');
    assert.equal(await page.locator('.kit-feature').getAttribute('href'), '/marketplace/#kit/'+wedding.id);
    assert.equal(await page.locator('.kit-feature h3').textContent(), wedding.kit.name);
    for(const label of await page.locator('.kit-feature li').allTextContents()) assert.ok(wedding.kit.actions.some(a=>a.label===label));
    assert.equal(await page.locator('.hero .try').getAttribute('href'), '#demo');
    assert.equal(await page.locator('#examples .more').getAttribute('href'), '/workshop/#packs');
    assert.ok(await page.locator('.hero .primary').evaluate(a=>a.getBoundingClientRect().bottom<=innerHeight),
      'Examples pushed the primary action below the first screen');
    const examples = { assignment:'Assignment', hackathon:'Hackathon', startup:'Startup launch' };
    assert.equal(await page.locator('#planner-examples a').count(), 3);
    for (const [path, title] of Object.entries(examples)) {
      const link = page.locator('#planner-examples a[href="/app/#/plan/' + path + '"]');
      assert.ok(await link.isVisible(), 'Missing ' + title + ' example');
      assert.equal(await link.locator('strong').innerText(), title);
    }
    for (const selector of ['nav .repo', '.open-source a', 'footer a[href^="https:"]']) {
      const source = page.locator(selector);
      assert.equal(await source.getAttribute('href'), 'https://github.com/enonforetsam/bengkel-browser');
      assert.ok(await source.isVisible(), 'Public source link is hidden');
    }
    assert.match(await page.locator('.open-source').innerText(), /Bengkel.*open source/i);
    for (const id of ['demo', 'examples', 'how', 'faq']) {
      assert.ok(await page.locator('nav a[href="#' + id + '"]').count(), 'Missing link to ' + id);
      assert.equal(await page.locator('#' + id).count(), 1);
    }
    const dither = page.locator('#heroDither');
    assert.ok(await dither.isVisible(), 'Missing hero artwork');
    const art = await dither.evaluate(c => {
      const rect = c.getBoundingClientRect();
      const hero = document.querySelector('.hero').getBoundingClientRect();
      const copy = document.querySelector('.hero-copy').getBoundingClientRect();
      const frame = document.querySelector('#demo').getBoundingClientRect();
      const placement = innerWidth > 760
        ? Math.abs(hero.bottom-frame.top)<1 && rect.bottom>frame.top+200
        : Math.abs(rect.bottom-hero.bottom)<1 && frame.top>document.querySelector('#how').getBoundingClientRect().bottom;
      const bytes = c.getContext('2d').getImageData(0,0,c.width,c.height).data;
      // The café awning alternates five light and blue stripes. Check the
      // actual pixels inside the artwork slot, independent of its layout.
      const scene=document.querySelector('.hero .scenery').getBoundingClientRect();
      const x0=Math.round((scene.left-rect.left)*c.width/rect.width);
      const y0=Math.round((scene.top-rect.top)*c.height/rect.height);
      let awning=false;
      for(let y=y0;y<y0+scene.height*c.height/rect.height&&!awning;y++){
        let row='';
        for(let x=x0;x<x0+scene.width*c.width/rect.width;x++){
          const i=4*(y*c.width+x);
          row+=bytes[i]>240?'W':bytes[i]<75&&bytes[i+2]>160?'B':'.';
        }
        awning=/(W{8}B{8}){5}/.test(row);
      }
      // On phones the storefront, sun and palms must all start below the copy.
      const copyEnd = Math.floor((copy.bottom-rect.top)*c.height/rect.height);
      let blue=0, mint=0, overlap=false;
      for (let i=0;i<bytes.length;i+=4) {
        const r=bytes[i],g=bytes[i+1],b=bytes[i+2];
        if(innerWidth<=760 && i<copyEnd*c.width*4 && r<200)overlap=true;
        if(b-r>70 && b-g>35)blue++;
        if(g-r>70 && g>b)mint++;
      }
      return {awning,fullWidth:rect.width>=document.documentElement.clientWidth-1,
        placement,overlap,opacity:getComputedStyle(c).opacity,
        blue:blue/(c.width*c.height),mint:mint/(c.width*c.height)};
    });
    assert.ok(art.awning,'Missing café from the dithered scenery');
    assert.ok(art.fullWidth && art.placement && !art.overlap && art.opacity==='1','The desktop demo belongs in the landscape and the phone demo in the planner section');
    assert.ok(art.blue>.05 && art.mint>.005,'Expected visible blue and mint ridges '+JSON.stringify(art));
    if (mobile) {
      const pixels = () => dither.evaluate(c => c.toDataURL());
      const still = await pixels();
      await page.waitForTimeout(350);
      assert.ok(still === await pixels(), 'Dither moved under reduced motion');
    }
    if (mobile) {
      const toggle = page.locator('.menu-toggle');
      await click(toggle);
      assert.equal(await toggle.getAttribute('aria-expanded'), 'true');
      assert.ok(await page.locator('nav a[href="#demo"]').isVisible());
      await page.keyboard.press('Escape');
      assert.equal(await toggle.getAttribute('aria-expanded'), 'false');
    }
    if (mobile) await click(page.locator('.menu-toggle'));
    await click(page.locator('.site-themes'));
    const themeDialog=page.locator('#bt-dialog[open]');
    await themeDialog.waitFor();
    await click(themeDialog.locator('.bt-save'));
    assert.ok(await page.locator(mobile?'.menu-toggle':'.site-themes').evaluate(el=>document.activeElement===el),
      'Themes should restore focus to a visible navigation control');
    const centres = {student:'Study Hub', entrepreneur:'Founder HQ', small:'Kopi Club'};
    const choose = key => demo.locator('[data-centre="'+key+'"]');
    if (!mobile) {
      assert.deepEqual(await demo.locator('[data-centre]').allTextContents(), ['Student','Startup founder','Small business owner']);
      assert.equal(await choose('student').getAttribute('aria-pressed'),'true');
      await click(page.locator('.hero .try'));
      await page.waitForURL(origin+'/#demo');
      for (const [key, title] of Object.entries(centres)) {
        await choose(key).press('Enter');
        assert.equal(page.url(), origin+'/?demo='+key+'#demo');
        assert.equal(await demo.locator('.centres [aria-pressed=true]').count(),1);
        assert.equal(await choose(key).getAttribute('aria-pressed'),'true');
        const [role,picture,pack] = {
          student:['graduate','bookworm','student'],
          entrepreneur:['liftoff','prototype','startup'],
          small:['kedai','kopi','shop']
        }[key];
        const badge = demo.locator('.print-mark');
        assert.equal(await badge.getAttribute('href'),'/emojis/#'+pack);
        for (const [sprite,slug] of [[choose(key),role],[badge,picture]]) {
          const img=sprite.locator('img');
          assert.equal((await img.getAttribute('src')).split('?')[0],'/emojis/'+slug+'.png');
          assert.equal(await img.evaluate(async i=>{await i.decode();return i.naturalWidth}),192);
        }
        assert.ok((await demo.locator('.bar h2').textContent()).startsWith(title));
        assert.equal(await demo.locator('#open-centre').getAttribute('href'),'/workshop/#centre-'+key);
        assert.equal(await visible('[data-promote]').count(),3);
        const firstTitle = await visible('[data-card="0"] b').innerText();
        assert.match(firstTitle, {student:/walk home/,entrepreneur:/referral/,small:/kopi/}[key]);
        for (const cover of await sample.locator('img').all()) {
          await cover.evaluate(img=>img.decode());
          assert.match(await cover.getAttribute('src'), /[?]v=[a-f0-9]{12}$/);
        }
        assert.equal(await sample.locator('img').count(),2);
        await click(view('wiki'));
        assert.ok((await sample.innerText()).includes(firstTitle));
        await click(view('graph'));
        assert.equal(await sample.locator('.demo-graph h3').innerText(),title);
        await click(view('canvas'));
        assert.equal(await sample.locator('.hub').innerText(),title);
        await click(view('timeline'));
        assert.equal(await visible('.dates [data-card]').count(),5);
        await click(view('board'));
        await fit(key);
      }
      // A reset or a layout change must leave the other two projects intact.
      await click(choose('student'));
      await visible('[data-promote]').first().press('Enter');
      await click(view('wiki'));
      await click(choose('entrepreneur'));
      assert.equal(await visible('[data-promote]').count(),3);
      await click(demo.locator('[data-reset]'));
      await click(choose('student'));
      assert.equal(await view('wiki').getAttribute('aria-pressed'),'true');
      await click(view('board'));
      assert.equal(await visible('[data-promote]').count(),2);
      await click(demo.locator('[data-reset]'));
      await click(choose('small'));
    } else {
      assert.equal(await demo.locator('.centres:visible').count(),0);
      assert.ok(await demo.locator('.compact').isVisible());
    }
    for (const id of [5, 6]) {
      const cover = sample.locator('[data-card="' + id + '"] img').first();
      await cover.scrollIntoViewIfNeeded();
      assert.ok(await cover.evaluate(async img => {
        await img.decode();
        return img.naturalWidth > 0 && img.naturalHeight > 0;
      }), 'Missing cover for card ' + id);
    }
    const cards = () => visible('[data-card]').allTextContents();
    const initial = await cards();
    assert.equal(initial.length, 8);
    assert.equal(await visible('[data-promote]').count(), 3);
    await fit('board');
    if (!mobile) {
      await demo.scrollIntoViewIfNeeded();
      const first = sample.locator('[data-card="0"]');
      await first.locator('b').dragTo(demo.locator('[data-lane="2"] h3'));
      assert.equal(await sample.locator('[data-lane="2"] [data-card="0"]').count(), 1);
      await click(demo.locator('[data-reset]'));
    }
    if (mobile) {
      await click(view('timeline'));
      assert.equal(await view('timeline').getAttribute('aria-pressed'), 'true');
      await click(view('board'));
    }
    await visible('[data-promote]').first().press('Enter');
    assert.ok(await sample.locator('[data-advance]:focus').count(), 'Keyboard focus lost on promotion');
    assert.equal(await visible('[data-promote]').count(), 2);
    const board = demo.locator('#demo-board'), hack = page.locator('#hack');
    assert.match(await board.getAttribute('data-first-ms'), /^\d+$/);
    if (mobile) await click(demo.locator('[aria-controls="hack"]'));
    assert.ok(await hack.isVisible());
    assert.equal(await board.isHidden(), mobile);
    await fit('hackathon');
    const fix = key => hack.locator('[data-fix="' + key + '"]');
    await click(fix('slides'));
    assert.match(await hack.locator('[role=status]').innerText(), /source code/);
    assert.equal(await hack.getAttribute('data-first-ms'), null);
    await click(fix('cutoff'));
    assert.match(await hack.locator('.fixed p').innerText(), /16:00 MYT/);
    const first = await hack.getAttribute('data-first-ms');
    assert.match(first, /^\d+$/);
    assert.match(await hack.innerText(), /15 seconds over/);
    await fix('video').press('Enter');
    await click(fix('code'));
    assert.match(await hack.innerText(), /Nothing was submitted/);
    assert.equal(await hack.getAttribute('data-first-ms'), first);
    const omission = await hack.getAttribute('data-omission-ms');
    assert.match(omission, /^\d+$/);
    assert.ok(Number(omission) >= Number(first));
    assert.equal(await hack.locator('a').getAttribute('href'), '/app/#/plan/hackathon');
    await fit('checks complete');
    await click(hack.locator('[data-retry]'));
    assert.equal(await hack.getAttribute('data-first-ms'), null);
    assert.equal(await hack.getAttribute('data-omission-ms'), null);
    assert.equal(await hack.locator('.fixed').count(), 0);
    if (mobile) await click(demo.locator('.compact [aria-controls="demo-board"]'));
    assert.ok(await board.isVisible());
    assert.equal(await visible('[data-promote]').count(), 2);
    const promoted = await cards();
    await click(visible('[data-advance]').first());
    assert.notDeepEqual(await cards(), promoted, 'Advancing a card did nothing');
    const updated = await cards();
    for (const key of ['canvas', 'timeline', 'board']) {
      // Chromium can swallow an immediate tap after a synthetic touch drag.
      if (mobile && key === 'timeline') await view(key).press('Enter');
      else await click(view(key));
      assert.equal(await view(key).getAttribute('aria-pressed'), 'true');
      assert.equal(await demo.locator('[data-view][aria-pressed="true"]').count(), 1);
      await fit(key);
      if (key === 'canvas') {
        assert.equal(await sample.getByRole('link', { name: 'Open full canvas' }).getAttribute('href'), '/app/#/canvas');
        const paper = visible('[data-promote]').first();
        const x = () => paper.evaluate(el => el.closest('[data-card]').offsetLeft);
        const before = await x();
        await paper.press('ArrowRight');
        assert.ok(await x() > before, 'Canvas keyboard move failed');
        if (mobile) {
          // Touchscreen.tap cannot exercise pointer capture or the browser's pan gesture.
          const sticky = sample.locator('.plane [data-card]').first();
          await sticky.scrollIntoViewIfNeeded();
          const box = await sticky.locator('b').boundingBox();
          const top = () => sticky.evaluate(el => el.offsetTop);
          const start = await top();
          const cdp = await page.context().newCDPSession(page);
          const point = dy => [{ x: box.x + box.width / 2, y: box.y + box.height / 2 + dy }];
          for (const [type, touchPoints] of [['touchStart', point(0)], ['touchMove', point(14)], ['touchMove', point(40)], ['touchEnd', []]]) {
            await cdp.send('Input.dispatchTouchEvent', { type, touchPoints });
          }
          await cdp.detach();
          assert.ok(await top() > start + 20, width + ' canvas touch drag failed');
        }
      }
    }
    assert.deepEqual(await cards(), updated, 'Changing views discarded edits');
    await click(demo.locator('[data-reset]'));
    assert.deepEqual(await cards(), initial, 'Reset did not restore the sample');
    // Changes belong to the same card across views, until the demo is reset.
    const openCard = sample.locator('[data-card="5"] button[data-open]');
    const detail = page.locator('dialog#card-detail[open]');
    const checkbox = detail.getByRole('checkbox', { name: /\S/ }).first();
    const closeCard = async () => {
      await click(detail.locator('[data-close]'));
      await detail.waitFor({ state: 'hidden' });
    };
    await openCard.press('Enter');
    await detail.waitFor();
    assert.equal(await page.getByRole('dialog', { name: /\S/ }).count(), 1, 'Card dialog needs a name');
    assert.ok(await detail.evaluate(el => el.matches(':modal') && el.contains(document.activeElement)),
      'Card detail did not take modal focus');
    const checked = await checkbox.isChecked();
    await checkbox.press('Space');
    assert.equal(await checkbox.isChecked(), !checked, 'Checklist did not toggle');
    await page.keyboard.press('Escape');
    await detail.waitFor({ state: 'hidden' });
    await sample.locator('[data-card="5"] button[data-open]:focus').waitFor();
    for(const key of ['wiki','graph']){
      await click(view(key));
      await fit(key);
      assert.equal(await visible('[data-card]').count(),8);
      assert.equal(await demo.locator('[data-view][aria-pressed="true"]').count(),1);
      await click(openCard);
      assert.equal(await checkbox.isChecked(), !checked);
      if (key==='wiki') {
        await click(detail.locator('[data-move]'));
        assert.ok(await sample.locator('[data-card="5"] [data-open]:focus').count());
      } else await closeCard();
      assert.match(await openCard.innerText(), /Done/);
    }
    for(const key of ['canvas','timeline','board']){
      await click(view(key));
      assert.equal(await sample.locator('[data-card="5"].state-3').count(),1);
    }
    await click(openCard);
    assert.equal(await checkbox.isChecked(), !checked, 'View change lost the checklist edit');
    await closeCard();
    await click(demo.locator('[data-reset]'));
    await click(openCard);
    assert.equal(await checkbox.isChecked(), checked, 'Reset did not restore the checklist');
    await closeCard();

    // Promotion keeps the checklist and planning notes intact.
    const idea = sample.locator('[data-card="0"]');
    await click(idea.locator('[data-open]'));
    const firstDone = await checkbox.isChecked();
    await checkbox.press('Space');
    await click(detail.locator('[data-move]'));
    assert.equal(await idea.evaluate(el => el.closest('[data-lane]').dataset.lane), '1');
    assert.match(await idea.locator('.excerpt').innerText(), /kuih lapis/);
    await click(idea.locator('[data-open]'));
    assert.equal(await checkbox.isChecked(), !firstDone);
    await closeCard();
    await click(demo.locator('[data-reset]'));
    assert.deepEqual(await cards(), initial);

    for (const key of [1, 2, 0]) {
      const step = page.locator('#how [data-step="' + key + '"]');
      await click(step);
      assert.equal(await step.getAttribute('aria-pressed'), 'true');
      assert.equal(await page.locator('#how [data-scene]:visible').getAttribute('data-scene'), String(key));
      await fit('step ' + key);
    }
    const faq = page.locator('#faq details').first();
    const open = () => faq.evaluate(el => el.open);
    const before = await open();
    await faq.locator('summary').press('Space');
    assert.notEqual(await open(), before);
    await fit('FAQ');
    assert.deepEqual(await page.evaluate(() => window.appAccess), []);
    // Check that each explicit launch opens just the matching planner preview.
    // Do this after checking that the demo never accessed workspace storage.
    if (local) {
      await click(page.locator('.hero .primary'));
      await page.waitForURL(origin + '/workshop/');
      await page.locator('#welcome[open]').waitFor();
      await page.goto(origin);
      await click(page.locator('#examples .more'));
      await page.locator('#pk-grid .pk-card').first().waitFor();
      assert.equal(await page.locator('#pk-grid .pk-card').count(), 8);
      await page.goto(origin);
      for (const [key, title] of Object.entries(centres)) {
        await page.goto(origin + '/?demo=' + key + '#demo');
        assert.ok((await demo.locator('.bar h2').innerText()).startsWith(title));
        if (mobile) {
          assert.equal(await demo.locator('.compact [aria-controls="demo-board"]').innerText(), title+' board');
        } else {
          await click(demo.locator('#open-centre'));
          await page.locator('#cc-body .widget').first().waitFor();
          assert.equal(await page.locator('#cc-person').inputValue(),key);
        }
      }
      await page.goto(origin);
      for (const [i, {slug, name, centre}] of starters.entries()) {
        await click(featured.nth(i));
        await page.waitForURL(origin + '/hq/#' + slug);
        await page.locator('button[data-hq="' + slug + '"][aria-pressed="true"]').waitFor();
        assert.equal(await page.locator('button[data-hq][aria-pressed="true"]').count(), 1);
        assert.equal(await page.locator('h1').innerText(), name);
        const openWorkshop = page.locator('#hq-open');
        const href = '/workshop/#centre-' + centre;
        assert.equal(await openWorkshop.getAttribute('href'), href);
        await click(openWorkshop);
        await page.waitForURL(origin + href);
        await page.locator('#cc-body .widget').first().waitFor();
        assert.equal(await page.locator('#cc-person').inputValue(), centre);
        await page.goto(origin);
      }
      for (const [key, title] of Object.entries(examples)) {
        const href = '/app/#/plan/' + key;
        await click(page.locator('#planner-examples a[href="' + href + '"]'));
        await page.waitForURL(origin + href);
        const planner = page.locator('.ws-planner[open]');
        await planner.waitFor();
        const enter = planner.getByRole('button', { name: 'I’m entering' });
        if (key === 'hackathon' && await enter.isVisible()) await click(enter);
        const text = await planner.locator('.pl-brief textarea').inputValue();
        assert.equal(text, await page.evaluate(t => BKPlanner.examples[t], title));
        await page.goto(origin);
      }
    }
    assert.deepEqual(errors, []);
    console.log('PASS', origin, width, 'art, links, examples, sample interactions, card details, checklist, FAQ, no workspace access');
  } finally { await page.close(); }
}

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROME || process.env.CHROMIUM || undefined });
  try {
    for (const [w, h] of [[1440, 900], [390, 844], [320, 640]]) await check(browser, w, h);
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
