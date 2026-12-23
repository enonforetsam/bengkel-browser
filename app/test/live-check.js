'use strict';
// Two isolated profiles, real data channel, same host. No external signaling.
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const path = require('node:path');
const assert = require('node:assert/strict');
const remote = process.env.BENGKEL_APP_URL;
const home = remote || 'https://workspace.test/app/';
const errors = [];
const btn = (page,name) => page.getByRole('button',{name,exact:true});
(async()=>{
  const browser = await chromium.launch({executablePath:process.env.CHROMIUM, args:['--disable-features=WebRtcHideLocalIpsWithMdns']});
  try {
    const pages = [];
    for(const width of [1200,375]){
      const page = await browser.newPage({viewport:{width,height:860}});
      page.setDefaultTimeout(30000);
      page.on('pageerror',e=>errors.push(e.message));
      await page.route('**/*',route=>{
        const url = new URL(route.request().url());
        if(!url.href.startsWith(home)||route.request().method()!=='GET'){
          errors.push(url.origin+url.pathname);return route.abort();
        }
        if(remote)return route.continue();
        return route.fulfill({path:path.join(__dirname,'../dist',url.pathname.slice(5)||'index.html')});
      });
      pages.push(page);
    }
    const [host,guest] = pages;
    await host.goto(home+'#/board');
    await btn(host,'Share').click();
    await btn(host,'Start live session').click();
    await host.locator('.lv-dialog .fn-check').filter({hasText:'Print the counter menu'}).locator('input').check();
    await btn(host,'Create invitation').click();
    const url = await host.getByLabel('Invitation',{exact:true}).inputValue();
    assert(url.startsWith(home+'#/live/'));
    await guest.goto(url);
    await btn(guest,'Create reply').click();
    const code = await guest.getByLabel('Reply code',{exact:true}).inputValue();
    await host.getByLabel('Reply code',{exact:true}).fill(code);
    await btn(host,'Connect').click();
    await guest.locator('.lv-card select').waitFor();
    assert.equal(await guest.locator('.lv-card select').count(),1);
    assert.equal(await guest.locator('.lv-card input').first().inputValue(),'Print the counter menu');
    await host.getByPlaceholder('New shared card').fill('Draft in progress');
    await guest.locator('.lv-card select').selectOption('running');
    await host.waitForFunction(()=>document.querySelector('.lv-card select')?.value==='running',null,{polling:100});
    assert.equal(await host.getByPlaceholder('New shared card').inputValue(),'Draft in progress');
    await host.getByPlaceholder('New shared card').fill('Test the printer');
    await btn(host,'Add').click();
    await guest.waitForFunction(()=>document.querySelectorAll('.lv-card select').length===2,null,{polling:100});
    assert.deepEqual(await guest.evaluate(()=>BengkelBrowser.benches()),[]);
    assert.deepEqual(await host.evaluate(()=>BengkelBrowser.benches()),[]);
    await btn(guest,'Save as new project').click();
    await guest.locator('.ws-task').last().waitFor();
    await guest.locator('.ws-project-name').filter({hasText:'Live session'}).waitFor();
    assert.equal(await guest.locator('.ws-task').count(),2);
    await btn(host,'Apply to project').click();
    await btn(host,'Save changes').click();
    await host.locator('.lv-dialog').waitFor({state:'detached'});
    await host.reload();
    await host.locator('[data-lane=running]').getByText('Print the counter menu',{exact:true}).waitFor();
    assert.equal(await host.locator('.ws-task').count(),6);
    assert.deepEqual(errors,[]);
    console.log('Live session passed. Two profiles, consent, only selected cards, synchronized edits, explicit save, offline copy and reload.');
  }finally{await browser.close()}
})().catch(e=>{console.error(e.stack);process.exitCode=1});
