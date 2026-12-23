#!/usr/bin/env node
'use strict';
// node app/build.js && node app/test/studio-check.js [screenshot-folder]
const {chromium} = require(process.env.PLAYWRIGHT || 'playwright');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs/promises');

async function check(browser,width) {
  const errors=[],downloads=[];
  const page = await browser.newPage({viewport:{width,height:850},colorScheme:width>600?'dark':'light',permissions:['clipboard-read','clipboard-write']});
  page.setDefaultTimeout(5500);
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if (/Content Security Policy/i.test(m.text())) errors.push(m.text());});
  page.on('download',d=>downloads.push(d.suggestedFilename()));
  await page.route('**/*',r=>{
    const {hostname,pathname}=new URL(r.request().url());
    if (hostname!=='workspace.test' || !pathname.startsWith('/app/')) {errors.push(r.request().url());return r.abort();}
    return r.fulfill({path:path.join(__dirname,'../dist',pathname.slice(5)||'index.html')});
  });
  const dialog=page.locator('.st-desk[open]');
  const open=async()=>{await page.locator('[data-studio=builder]').click();await dialog.waitFor();};
  const action=name=>dialog.getByRole('button',{name,exact:true});
  const click=name=>action(name).click();
  const label=text=>dialog.getByRole(/^(Priority for |Section for |Related card|Save as|Format)/.test(text)?'combobox':'textbox',{name:text,exact:true});
  const box=name=>dialog.getByRole('checkbox',{name});
  const read=()=>page.evaluate(()=>BKWorkspace.read('kopi-club'));
  const shot=async name=>{
    assert(await dialog.evaluate(d=>[d,d.querySelector('.ws-body'),d.querySelector('.st-tabs')].every(n=>n.scrollWidth<=n.clientWidth+1)),name+' horizontal overflow');
    if (process.argv[2]) await page.screenshot({path:path.join(process.argv[2],name+'-'+width+'.png'),animations:'disabled'});
  };
  async function save(name) {
    const [d]=await Promise.all([page.waitForEvent('download'),click('Download '+name)]);
    return fs.readFile(await d.path(),'utf8');
  }
  try {
    await page.goto('https://workspace.test/app/#/board');
    await page.locator('[data-studio=builder]').waitFor();
    const subject=await page.evaluate(async()=>{
      const s=await BKWorkspace.previewSample();
      const canvas=document.createElement('canvas');
      const ctx=canvas.getContext('2d');
      ctx.fillStyle='#f98626';ctx.fillRect(0,0,300,150);
      Object.assign(s.cards[0],{
        detail:'An interview\n![pixel](https://example.invalid/image) <img src=x onerror=alert(1)>',
        evidence:'Evidence from Tuesday',assignee:'Private owner',due:'2031-04-20',dueTime:'10:30',checklist:[{text:'Review table',done:false}],
        url:'https://private.invalid',image:canvas.toDataURL()
      });
      await BKWorkspace.sample(s);
      return s.cards[0].id;
    });
    await page.reload();
    await open();
    await shot('builder');
    const priority=label('Priority for Pair kopi with kuih');
    await priority.selectOption('must');
    await dialog.getByText('1 marked Must · 6 open').waitFor();
    await click('Launch checklist');
    await dialog.getByRole('checkbox').first().uncheck();
    await click('Add 6 tasks');
    await dialog.waitFor({state:'hidden'});
    await page.reload();
    await open();
    assert.equal(await priority.inputValue(),'must');
    assert.equal((await read()).cards.filter(c=>c.tag==='Launch').length,6);
    await click('Launch checklist');
    assert.equal(await dialog.locator('input:disabled').count(),6);
    await click('Back');
    await click('Report a bug');
    await label('Related card').selectOption(subject);
    await dialog.getByRole('combobox',{name:'Capture'}).selectOption('interview');
    assert.equal(await label('Related card').inputValue(),'');
    await dialog.getByRole('combobox',{name:'Capture'}).selectOption('bug');
    assert.equal(await label('Related card').inputValue(),subject);
    await label('Bug title').fill('Checkout loses the date');
    await label('Steps to reproduce').fill('Open the picker');
    await label('Expected').fill('Date persists');
    await label('Actual').fill('Date changes');
    await shot('feedback');
    await click('Create task');
    await dialog.waitFor({state:'hidden'});
    const state=await read(),bug=state.cards.find(c=>c.tag==='Bug');
    assert.equal(bug.status,'upcoming');
    assert.match(bug.detail,/Date persists/);
    assert(state.canvas.links.some(l=>l.from===subject&&l.to===bug.id));
    await open();
    await click('User interview');
    await label('What did you learn?').fill('The price is hard to read');
    await label('Observation').fill('Squinting at the menu');
    await label('Related card').selectOption(bug.id);
    await label('Save as').selectOption('decision');
    await label('Next action or decision').fill('Use larger type');
    await click('Save decision');
    await dialog.waitFor({state:'hidden'});
    const decision=(await read()).cards.find(c=>c.tag==='Decision');
    assert.equal(decision.title,'Use larger type');
    assert.match(decision.detail,/Squinting/);

    // A new issue starts with the one saved card, never auto-including private details.
    await open();
    await click('Report a bug');
    await click('Save & draft issue');
    await dialog.getByText('Give the card a short title.').waitFor();
    await label('Bug title').fill('Selected room resets');
    await label('Steps to reproduce').fill('Pick room B and return');
    await label('Expected').fill('Room B is selected');
    await label('Actual').fill('Room A is selected');
    await click('Save & draft issue');
    await dialog.locator('.st-saved').waitFor();
    await shot('bug-draft');
    assert.equal((await read()).cards.filter(c=>c.title==='Selected room resets').length,1);
    assert.equal(await label('Format').inputValue(),'issue');
    assert.equal(await dialog.locator('.st-list input:checked').count(),1);
    assert(await box(/Selected room resets/).isChecked());
    assert(!await box('Card notes').isChecked());
    await click('Review draft');
    const issue=dialog.locator('.st-text');
    assert.match(await issue.innerText(),/^# Selected room resets/);
    assert.doesNotMatch(await issue.innerText(),/Room A|room B|Checkout loses|Use larger type/);
    await dialog.getByText(/This draft excludes bug details/).waitFor();
    await click('Edit');
    await box('Card notes').check();
    await label('Message or goal').fill('Internal-only check');
    await click('Review draft');
    assert.match(await issue.innerText(),/Pick room B and return/);
    assert.match(await issue.innerText(),/Room A is selected/);
    assert.match(await issue.innerText(),/Internal-only check/);
    await shot('bug-issue');
    await click('Edit');
    await label('Format').selectOption('release');
    assert.equal(await label('Message or goal').inputValue(),'');
    assert(!await box('Card notes').isChecked());
    await click('Select all');
    await click('Review draft');
    assert.doesNotMatch(await issue.innerText(),/Room A|room B|Internal-only|Selected room resets/);
    await click('Edit');
    await label('Format').selectOption('issue');
    assert.equal(await label('Message or goal').inputValue(),'Internal-only check');
    assert(await box('Card notes').isChecked());
    assert.equal(await dialog.locator('.st-list input:checked').count(),1);
    assert(await box(/Selected room resets/).isChecked());
    await click('Close');
    await open();
    await click('User interview');
    await label('What did you learn?').fill('Price is unclear');
    await label('Observation').fill('Interviewee reached for a receipt');
    await click('Save & hand off');
    await dialog.locator('.st-saved').waitFor();
    assert.equal(await label('Format').inputValue(),'group');
    assert.equal(await dialog.locator('.st-list input:checked').count(),1);
    await click('Review draft');
    assert.match(await issue.innerText(),/Price is unclear/);
    assert.doesNotMatch(await issue.innerText(),/receipt|room B|Checkout loses/);
    await click('Close');

    await open();
    await click('Handoff');
    assert(await action('Review draft').isDisabled());
    await box(/Pair kopi/).check();
    await label('Message or goal').fill('Try it. password=example1234');
    await click('Review draft');
    const draft=dialog.locator('.st-text');
    assert.doesNotMatch(await draft.textContent(),/Evidence from Tuesday|Private owner|2031-04-20|Review table|An interview|example1234|Make a stamp/);
    assert.match(await draft.textContent(),/\[redacted\]/);
    assert.deepEqual(downloads,[]);
    await click('Edit');
    for (const option of ['Owners','Due dates','Card notes','Checklists','MVP priorities','Results and evidence']) await box(option).check();
    await shot('handoff');
    await click('Review draft');
    const reviewed=await draft.textContent();
    assert.match(reviewed,/Idea · Must · Private owner · due 2031-04-20 10:30/);
    assert.match(reviewed,/Review table/);
    assert.match(reviewed,/Evidence from Tuesday/);
    await click('Copy text');
    await dialog.getByText(/Copied the reviewed/).waitFor();
    assert.equal(await page.evaluate(()=>navigator.clipboard.readText()),reviewed);
    assert.equal(await save('TXT'),reviewed);
    for (const [kind,pattern] of [['issue',/Acceptance criteria/],['codex',/Codex brief/],['claude',/Claude Code brief/]]) {
      await click('Edit');
      await label('Format').selectOption(kind);
      await click('Review draft');
      const text=await draft.textContent();
      assert.match(text,pattern);
      assert.doesNotMatch(text,/!\[pixel\]|<img |private.invalid/);
      assert.equal(await save('MD'),text);
    }
    await click('Builder');
    await click('Release notes');
    await click('Select all');
    await click('Review draft');
    assert.match(await draft.textContent(),/Set drink prices/);
    assert.doesNotMatch(await draft.textContent(),/Pair kopi|Checkout/);
    await click('Portfolio');
    await label('Case study title').fill('Demo </title><script>window.bad=true</script>');
    await label('Problem').fill('People miss the price. token=example1234');
    await label('Results').fill('An outcome');
    await label('Section for Pair kopi with kuih').selectOption('iterations');
    await box('Screenshot').check();
    await box('Notes').check();
    await box('Results and evidence').check();
    await shot('portfolio');
    await click('Preview case study');
    await dialog.locator('.st-print img').waitFor();
    await shot('proof');
    const story=await dialog.locator('article').evaluate(e=>e.outerHTML);
    const html=await save('HTML');
    assert(html.includes(story));
    assert.match(html,/\.st-print header/);
    assert.match(html,/Evidence from Tuesday/);
    assert.doesNotMatch(html,/Private owner|2031-04-20|private.invalid|example1234|Checkout|<script>|<img src=x/);
    const offline=await browser.newPage();
    await offline.route('**/*',r=>{errors.push(r.request().url());return r.abort();});
    await offline.setContent(html);
    await offline.evaluate(() => document.fonts.ready);
    const fonts = await offline.evaluate(() => [...document.fonts].filter(f => f.status === 'loaded').map(f => f.family.replaceAll('"','')).sort());
    assert.deepEqual(fonts, ['Plus Jakarta Sans', 'Space Grotesk'], 'the exported page renders both fonts without a server');
    assert.match(html, /Space Grotesk Project Authors/);
    assert.match(html, /Plus Jakarta Sans Project Authors/);
    assert.equal(await offline.evaluate(()=>window.bad),undefined);
    const logo=await offline.locator('.st-print header span').evaluate(el=>getComputedStyle(el,'::before').backgroundImage);
    const icon=await fs.readFile(path.join(__dirname,'../../web/icon.svg'),'base64');
    assert.ok(logo.includes('data:image/svg+xml;base64,'+icon),'standalone page embeds the shared mark');
    assert.equal(await offline.locator('img').evaluate(e=>e.naturalWidth),300);
    await offline.close();
    await click('Markdown');
    const md=await save('MD');
    assert.equal(md,await draft.textContent());
    assert.doesNotMatch(md,/data:image|private.invalid|example1234|<script>|!\[pixel\]/);
    await click('Edit');
    assert.equal(await label('Results').inputValue(),'An outcome');
    await click('Close');
    assert.deepEqual(errors,[]);
    console.log('Studio passed at '+width+'px');
  } catch(err) {
    console.error(errors,await page.locator('.ws-error').allTextContents());
    throw err;
  } finally { await page.close(); }
}
(async()=>{
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM});
  try {for (const width of [1280,375]) await check(browser,width);}
  finally {await browser.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
