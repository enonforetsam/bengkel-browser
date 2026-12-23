'use strict';
// Standalone interaction test. Run with PLAYWRIGHT and CHROMIUM as for browser-check.js.
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const assert = require('node:assert/strict');
const path = require('node:path');
const src = path.resolve(__dirname, '../src');

async function run(browser, shots) {
  const page = await browser.newPage({ viewport: {width: 1320, height: 840}, colorScheme: 'light' });
  page.setDefaultTimeout(4000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.setContent(`<html data-theme="light"><body><div class="bk" id="app"><header class="ws-top">Project</header>
    <main class="ws-work"><div class="ws-ideas" id="test"></div><div class="ws-board">
      <section class="ws-lane" data-lane="upcoming">To do</section>
      <section class="ws-lane" data-lane="running">Doing<button class="ws-title">Task</button></section>
      <section class="ws-lane" data-lane="built">Done</section>
    </div></main></div></body></html>`);
  await page.addStyleTag({path: path.resolve(src, '../../web/appearance.css')});
  await page.addStyleTag({path: path.resolve(src, '../../web/app.css')});
  await page.addStyleTag({path: path.join(src, 'workspace.css')});
  await page.addStyleTag({path: path.join(src, 'ideas.css')});
  await page.addStyleTag({content: '.ws-work{padding:24px}.ws-work section[data-lane]{padding:48px;background:var(--surface)}'});
  await page.addScriptTag({path: path.join(src, 'icons.js')});
  await page.addScriptTag({path: path.join(src, 'ideas.js')});
  await page.evaluate(() => {
    function icon(name) {
      const make = tag => document.createElementNS('http://www.w3.org/2000/svg', tag);
      const n = make('svg');
      n.setAttribute('class','bk-ic'); n.setAttribute('viewBox','0 0 24 24');
      if (!window.BKIcons[name]) throw new Error('Missing ' + name);
      for (const [tag, attrs] of window.BKIcons[name]) {
        const glyph = make(tag);
        Object.entries(attrs).forEach(([k,v]) => glyph.setAttribute(k,v));
        n.append(glyph);
      }
      return n;
    }
    window.board = document.querySelector('.ws-board');
    board.querySelector('.ws-title').onclick = () => {window.taskEdited = true};
    window.state = {
      cards: ['Pair kopi with kuih', 'Make a stamp card', 'Share a playlist by QR'].map((title,i)=>({id:String(i), title, status:'idea'})),
      canvas: { links:[], strokes:[] }, selected: [],
    };
    window.view = window.BKIdeas.mount(document.querySelector('#test'), {
      icon, edit(id){window.edited=id}, create(coords){window.created=coords},
      async commit(next){view.update(window.state=next)},
      async move(id,status){view.update(window.state={...state, cards:state.cards.map(c=>c.id===id?{...c,status}:c)})},
      select(ids){window.state.selected=ids},
    });
    view.update(state);
  });
  const tool = (name) => page.locator('[data-tool="' + name + '"]').click();
  const note = (id) => page.locator('[data-idea-id="' + id + '"]');
  const get = () => page.evaluate(() => window.state);
  const drag = async (x1,y1,x2,y2) => {
    await page.mouse.move(x1,y1); await page.mouse.down();
    await page.mouse.move(x2,y2,{steps:10}); await page.mouse.up();
  };
  const area = page.locator('[data-ideas-drop]');
  const rect = await area.boundingBox();
  if (shots) await page.screenshot({path:path.join(shots,'ideas.png')});
  await note(0).locator('.bki-label').click();
  assert.equal(await page.evaluate(() => window.edited),'0');
  await tool('multi');
  await note(0).locator('.bki-label').click();
  await note(1).locator('.bki-label').click();
  assert.deepEqual((await get()).selected,['0','1']);
  const first = await note(0).boundingBox();
  await drag(first.x+35,first.y+35,first.x+55,first.y+30);
  assert.equal((await get()).cards[0].x,61);
  assert.equal((await get()).cards[1].x,369);
  await tool('select');
  await note(0).locator('.bki-label').click({modifiers:['Shift']});
  assert.deepEqual((await get()).selected,['1']);
  await tool('connect');
  await note(0).locator('.bki-label').click();
  await note(1).locator('.bki-label').click();
  assert.equal((await get()).canvas.links.length,1);
  await tool('pen');
  await drag(rect.x+10,rect.y+60,rect.x+100,rect.y+110);
  assert.equal((await get()).canvas.strokes.length,1);
  await tool('erase');
  await drag(rect.x+35,rect.y+60,rect.x+35,rect.y+100);
  assert.equal((await get()).canvas.strokes.length,0);
  await tool('pan');
  const start = await note(0).boundingBox();
  await drag(rect.x+10,rect.y+20,rect.x+110,rect.y+40);
  assert.equal(Math.round((await note(0).boundingBox()).x-start.x),100);
  await tool('in'); assert.equal(await page.locator('.bki-zoom').innerText(),'125%');
  await tool('fit'); assert.equal(await page.locator('.bki-zoom').innerText(),'100%');
  await tool('select');
  const changed = await note(2).boundingBox();
  await drag(changed.x+35,changed.y+25,rect.x+180,rect.y+rect.height+50);
  assert.equal((await get()).cards[2].status,'upcoming');
  await area.dblclick({position:{x:80,y:90}});
  assert(Number.isFinite(await page.evaluate(() => window.created?.x)));
  await page.evaluate(() => {
    window.state.cards[0].url = 'https://example.org/';
    window.state.cards[1].attachment = {name: 'Ideas.pdf'};
    view.update(state);
    view.setFree(true);
  });
  const frame = page.locator('[data-canvas-board]'), grip = frame.locator('.bki-handle');
  assert.equal(await page.locator('.bki-ref').count(), 2);
  assert.equal(await frame.locator('[data-lane]').count(), 3);
  assert(await page.evaluate(() => view.isFree() && board === document.querySelector('[data-canvas-board] .ws-board')));
  assert((await area.boundingBox()).height > 600);
  const handle = await grip.boundingBox();
  await drag(handle.x+15, handle.y+15, handle.x+70, handle.y+43);
  assert.equal(Math.round((await grip.boundingBox()).x - handle.x), 55);
  const pos = (await get()).canvas.board;
  assert(Number.isFinite(pos.x) && Number.isFinite(pos.y));
  await grip.focus();
  await grip.press('ArrowUp');
  assert.equal((await get()).canvas.board.y, pos.y - 4);
  await frame.locator('.ws-title').click();
  assert(await page.evaluate(() => taskEdited));
  const grid = () => area.evaluate(el => getComputedStyle(el).backgroundPosition);
  const viewStart = await grid();
  const dragPoint = await area.boundingBox();
  await drag(dragPoint.x+24,dragPoint.y+120,dragPoint.x+120,dragPoint.y+96);
  assert.notEqual(await grid(), viewStart);
  await tool('in');
  await tool('fit');
  const target = await frame.locator('[data-lane=built]').boundingBox();
  const from = await note(1).boundingBox();
  await drag(from.x+40,from.y+40,target.x+50,target.y+46);
  assert.equal((await get()).cards[1].status, 'built');
  assert.equal((await get()).canvas.board.x, pos.x);
  if (shots) await page.screenshot({path:path.join(shots,'free.png')});
  await page.evaluate(() => {view.setFree(false);view.setFree(true);view.setFree(false)});
  assert(await page.evaluate(() => !view.isFree() && board === document.querySelector('.ws-work > .ws-board')));
  assert.equal(await frame.count(),0);
  await page.setViewportSize({width:390,height:844});
  await page.waitForSelector('.bki-list');
  await page.evaluate(() => view.setFree(true));
  await page.waitForSelector('[data-canvas-board]');
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth),390);
  await page.evaluate(() => view.setFree(false));
  await page.waitForSelector('.bki-list');
  if (shots) await page.screenshot({path:path.join(shots,'mobile.png')});
  await note(0).locator('[data-promote]').click();
  assert.equal((await get()).cards[0].status,'upcoming');
  await tool('expand');
  await page.waitForSelector('.bki-full');
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth),390);
  await tool('expand');
  await page.waitForSelector('.bki-list');
  await page.setViewportSize({width:1320,height:840});
  await page.waitForSelector('.bki:not(.bki-list)');
  await page.evaluate(() => window.view.update({cards:[],canvas:{strokes:[null, {}, [11,0]]}}));
  await page.locator('[data-add-idea]').click();
  await page.evaluate(() => window.view.destroy());
  assert.deepEqual(errors,[]);
  console.log('Ideas canvas passed: edit, multi-select, move, connect, draw, erase, pan, zoom, fit, drag to lane, add, free board movement, task interaction, attachments, mobile, expand and teardown.');
}
(async () => {
  const browser = await chromium.launch({executablePath:process.env.CHROMIUM||undefined});
  try { await run(browser, process.argv[2]); } finally { await browser.close(); }
})().catch(e=>{ console.error(e);process.exitCode=1; });
