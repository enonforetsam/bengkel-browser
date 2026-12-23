#!/usr/bin/env node
'use strict';
// Run after node app/build.js. To test a deployed app, set BENGKEL_APP_URL=https://host/app/.
// All fixtures stay in a clean, short-lived browser profile. No provider credentials are needed.
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const http = require('node:http');

const base = path.resolve(__dirname, '../dist');
const types = { '.js':'text/javascript', '.mjs':'text/javascript', '.wasm':'application/wasm', '.html':'text/html', '.css':'text/css', '.svg':'image/svg+xml' };
const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://localhost');
  const file = path.join(base, url.pathname.slice(5) || 'index.html');
  if (!url.pathname.startsWith('/app/') || !file.startsWith(base + path.sep) || !fs.statSync(file, {throwIfNoEntry:false})?.isFile()) {
    res.writeHead(404); res.end(); return;
  }
  res.setHeader('content-type', types[path.extname(file)] || 'application/octet-stream');
  fs.createReadStream(file).pipe(res);
});

// Minimal two-page PDF with selectable text.
function makePDF() {
  let data = '%PDF-1.4\n', index = '0000000000 65535 f \n';
  const stream = s => {
    const body = 'BT /F1 17 Tf 25 145 Td (' + s + ') Tj ET\n';
    return '<< /Length ' + body.length + ' >>\nstream\n' + body + 'endstream';
  };
  const page = n => '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 410 220] /Resources << /Font << /F1 5 0 R >> >> /Contents ' + n + ' 0 R >>';
  const items = ['<< /Type /Catalog /Pages 2 0 R >>', '<< /Type /Pages /Kids [3 0 R 4 0 R] /Count 2 >>',
    page(6), page(7), '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    stream('Research workshop'), stream('Test a prototype with students.')];
  items.forEach((item, i) => {
    index += String(data.length).padStart(10, '0') + ' 00000 n \n';
    data += (i+1) + ' 0 obj\n' + item + '\nendobj\n';
  });
  return data + 'xref\n0 8\n' + index + 'trailer\n<< /Size 8 /Root 1 0 R >>\nstartxref\n' + data.length + '\n%%EOF\n';
}

async function test(browser) {
  const app = new URL(process.env.BENGKEL_APP_URL || 'http://127.0.0.1:' + server.address().port + '/app/');
  const origin = app.origin;
  const page = await browser.newPage({ viewport:{width:1280,height:870} });
  const issues = [], requests = [];
  page.setDefaultTimeout(process.env.BENGKEL_APP_URL ? 25000 : 8000);
  page.on('pageerror', e => issues.push(e.message));
  page.on('console', m => { if (m.type() === 'error') issues.push(m.text().slice(0,160)); });
  await page.context().route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) { issues.push('Unexpected request to ' + url.host); return route.abort(); }
    requests.push(url.pathname);
    return route.continue();
  });
  await page.goto(app.href+'#/board');
  await page.locator('.ws-project-name').first().waitFor();
  assert(!requests.some(p => p.includes('/research/')), 'Readers are lazy loaded');
  const pdf = makePDF();
  const output = await page.evaluate(async pdf => {
    const read = (data,name) => BKResearch.extract(new File([data],name));
    const text = await read('# A brief', 'brief.md');
    const word = BKZip.makeZip([{path:'word/document.xml',text:'<w:document xmlns:w="urn:word"><w:p><w:t>Local Word file</w:t></w:p></w:document>'}]);
    const docx = await read(word, 'notes.docx');
    const pages = await read(pdf, 'workshop.pdf');
    const controller = new AbortController();
    controller.abort();
    const cancelled = await BKResearch.extract(new File(['text'],'note.txt'),null,controller.signal).catch(e => e.name);
    return {text, docx, pages, cancelled};
  }, pdf);
  assert.deepEqual(output,{text:'# A brief',docx:'Local Word file',pages:'Research workshop\nTest a prototype with students.',cancelled:'AbortError'});
  assert(!requests.some(p => p.includes('/research/ocr/')));
  const ocr = await page.evaluate(async () => {
    const c = document.createElement('canvas'); c.width = 700; c.height = 165;
    const pen = c.getContext('2d');
    pen.fillStyle = '#fff'; pen.fillRect(0,0,c.width,c.height); pen.fillStyle = '#000';
    pen.font = '48px sans-serif'; pen.fillText('Student workshop', 40, 94);
    const blob = await new Promise(r => c.toBlob(r));
    return BKResearch.extract(new File([blob], 'note.png'), null, AbortSignal.timeout(45000));
  });
  assert.match(ocr,/student workshop/i);
  console.log('Local PDF, Markdown, DOCX and image OCR passed.');

  const dialog = page.locator('dialog.rs-library[open]');
  const click = name => page.getByRole('button',{name,exact:true}).click();
  const library = async () => { await click('More options'); await click('Research library'); };
  const fit = async () => assert(await dialog.locator('.ws-body').evaluate(d => d.scrollWidth <= d.clientWidth + 1));
  await library();
  await dialog.locator('input[type=file]').setInputFiles({name:'Workshop notes.pdf',mimeType:'application/pdf',buffer:Buffer.from(pdf)});
  await dialog.locator('.rs-layer span').first().waitFor();
  await click('Next page');
  await dialog.getByText('Test a prototype with students.',{exact:true}).first().waitFor({state:'attached'});
  const span = dialog.locator('.rs-layer span').first();
  assert((await span.boundingBox()).width > 50);
  await span.evaluate(el => {
    const range = document.createRange();
    range.setStart(el.firstChild,7); range.setEnd(el.firstChild,16);
    const selection = getSelection(); selection.removeAllRanges(); selection.addRange(range);
  });
  await dialog.locator('.rs-picked').waitFor();
  assert.equal(await dialog.locator('.rs-picked').textContent(),'prototype');
  await click('Save passage');
  await dialog.locator('.rs-clipping').first().waitFor();
  await fit();
  const highlighted = () => page.evaluate(() => Array.from(CSS.highlights.get('bengkel-quote') || [],r => r.toString()));
  assert.deepEqual(await highlighted(),['prototype']);
  assert(await page.evaluate(() => {
    const {cards, canvas} = BKWorkspace.read(BengkelBrowser.benches()[0].id);
    const source = cards.find(c => c.attachment?.name === 'Workshop notes.pdf');
    const clip = cards.find(c => c.quote?.sourceId === source.id);
    return clip.quote.page === 2 && clip.quote.text === 'prototype' && clip.detail.includes('p. 2') &&
      canvas.links.some(l => l.from === source.id && l.to === clip.id);
  }), 'PDF passage linked to its original');
  const evidence = () => page.evaluate(() => {
    const {cards} = BKWorkspace.read(BengkelBrowser.benches()[0].id);
    const task = cards.find(c => c.title === 'Print the counter menu');
    return [cards.find(c => c.id === task.evidenceId)?.quote?.text,task.status,!!task.checkedAt];
  });
  const choice = dialog.getByRole('combobox',{name:'Required task'});
  await click('Use as evidence');
  assert(await dialog.getByRole('button',{name:'Link',exact:true}).isDisabled());
  assert.deepEqual((await choice.locator('option').allTextContents()).slice(1).sort(),
    ['Confirm the bookshop spot','Draw the window sign','Print the counter menu']);
  await choice.selectOption({label:'Print the counter menu'});
  await fit();
  await click('Link');
  await dialog.getByText('Evidence for Print the counter menu',{exact:true}).waitFor();
  assert.deepEqual(await evidence(),['prototype','upcoming',false]);
  await page.reload();
  await library();
  await dialog.locator('.rs-source').filter({hasText:'Workshop notes'}).click();
  await dialog.getByText('Evidence for Print the counter menu',{exact:true}).waitFor();
  await click('Page 2');
  await page.waitForFunction(() => CSS.highlights.get('bengkel-quote')?.size === 1);
  assert.deepEqual(await highlighted(),['prototype']);
  await click('Text');
  await dialog.locator('.rs-text').waitFor();
  assert.deepEqual(await highlighted(),['prototype']);
  await click('Library');
  await click('Add reference');
  await dialog.getByLabel('Title',{exact:true}).fill('Oral history');
  await dialog.getByLabel('Author',{exact:true}).fill('Tan, S.');
  await dialog.getByLabel('Year',{exact:true}).fill('2026');
  await dialog.getByLabel('Web address',{exact:true}).fill('https://example.org/research');
  await dialog.getByLabel('Section label',{exact:true}).fill('Interviews');
  await click('Save reference');
  await dialog.getByLabel('Passage',{exact:true}).fill('Start with questions.');
  await click('Save passage');
  await dialog.locator('.rs-clipping').first().waitFor();
  await page.setViewportSize({width:390,height:800});
  await click('Use as evidence');
  await choice.selectOption({label:'Print the counter menu'});
  await dialog.getByText(/Replace the link to .*prototype/).waitFor();
  await fit();
  await click('Cancel');
  assert.deepEqual(await evidence(),['prototype','upcoming',false]);
  await click('Use as evidence');
  await choice.selectOption({label:'Print the counter menu'});
  await click('Replace link');
  await dialog.getByText('Evidence for Print the counter menu',{exact:true}).waitFor();
  assert.deepEqual(await evidence(),['Start with questions.','upcoming',false]);
  console.log('Desktop passage linking, reload, mobile cancellation and explicit replacement passed.');
  await click('Library');
  await fit();
  await dialog.getByLabel('Include Oral history in bibliography').check();
  await click('Bibliography');
  assert.equal(await dialog.locator('textarea').inputValue(),'Tan, S. (2026). Oral history. https://example.org/research');
  const [file] = await Promise.all([page.waitForEvent('download'), click('Download')]);
  assert.equal(file.suggestedFilename(),'bibliography.txt');
  await fit();
  await click('Library');
  await dialog.getByLabel('Include Oral history in bibliography').uncheck();
  await click('Bibliography');
  assert.match(await dialog.locator('textarea').inputValue(),/Workshop notes/);
  await click('Library');
  await dialog.locator('.rs-source').filter({hasText:'Workshop notes'}).click();
  await dialog.locator('.rs-layer span').first().waitFor(); await fit();
  await click('Close');
  console.log('Reading, highlights after reload, manual citations and selected bibliography passed.');

  await page.setViewportSize({width:1280,height:870});
  const review = () => page.locator('.fn-tools button').first().click();
  const checks = page.locator('dialog.fn-review[open]');
  const submitted = () => page.evaluate(() => {
    const {cards,canvas} = BKWorkspace.read(BengkelBrowser.benches()[0].id);
    const task = cards.find(c => c.title === 'Print the counter menu');
    return [!!canvas.submittedAt,!!task.checkedAt,!!task.checkedBy];
  });
  const sign = async () => {
    await checks.getByLabel('Reviewed by').fill('ES');
    await click('Mark checked');
    await checks.getByText('1 of 1 reviewed').waitFor();
    await click('Mark submitted');
    await checks.getByText(/Recorded locally/).waitFor();
    await click('Close');
    assert.deepEqual(await submitted(),[true,true,true]);
  };
  await review();
  await click('Unpin Draw the window sign');
  await checks.getByText('0 of 2 reviewed').waitFor();
  await click('Unpin Confirm the bookshop spot');
  await checks.getByText('0 of 1 reviewed').waitFor();
  await click('Open card');
  await page.locator('dialog.ws-editor').getByLabel('Stage').selectOption('built');
  await click('Save');
  await sign();
  await library();
  await click('Edit citation for Oral history');
  await dialog.getByLabel('Year',{exact:true}).fill('2025');
  await click('Save reference');
  await dialog.locator('.rs-clipping').waitFor();
  await click('Close');
  assert.deepEqual(await submitted(),[false,false,false]);
  await review();
  await checks.getByRole('button',{name:/Inspect .*Start with questions/}).click();
  assert.equal(await page.locator('dialog.ws-editor').getByLabel('Notes',{exact:true}).inputValue(),
    '“Start with questions.”\n\nTan, S. (2025). Oral history. https://example.org/research');
  await click('Cancel');
  await sign();
  await click('Oral history');
  await click('Remove');
  await click('Remove anyway');
  await page.locator('dialog.ws-editor').waitFor({state:'hidden'});
  await page.reload();
  await review();
  await checks.getByText(/This passage lost its source/).waitFor();
  assert.deepEqual(await submitted(),[false,false,false]);
  assert(await checks.getByRole('button',{name:'Mark checked'}).isDisabled());
  assert(await checks.getByRole('button',{name:'Mark submitted'}).isDisabled());
  await click('Close');
  console.log('Edited and missing sources reset review and local submission.');
  assert.deepEqual(issues, []);
  await page.close();
}
async function run() {
  let browser;
  try {
    browser = await chromium.launch({executablePath:process.env.CHROMIUM || process.env.CHROME, headless:true});
    await test(browser);
  } catch (e) { console.error(e); process.exitCode = 1; }
  finally { await browser?.close(); if (server.listening) server.close(); }
}
if (process.env.BENGKEL_APP_URL) run();
else server.listen(0,'127.0.0.1',run);
