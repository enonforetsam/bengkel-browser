#!/usr/bin/env node
'use strict';
// Run after node app/build.js. Local fixtures only, with no live network or clock-dependent dates.
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const dist = path.resolve(__dirname, '../dist');
const window = { BKSecrets: require('../../src/core/secrets') };
require('node:vm').runInNewContext(fs.readFileSync(path.resolve(__dirname,'../src/planner.js'),'utf8'),{window});
const { localPlan: plan, examples, reviewHint } = window.BKPlanner;
assert.match(reviewHint('Collect five academic sources','4 of 5 sources'),/Check the count/);
assert.match(reviewHint('Test signup with three users','Only one test'),/Check the count/);
assert.match(reviewHint('Record the demo · two-minute','Runtime 2:17'),/Check the runtime/);
assert.equal(reviewHint('Record the demo · 90 seconds','1:30'),'');
assert.equal(reviewHint('Test signup with three users','Finished on 2028-02-03'),'');
assert.equal(reviewHint('Cite four sources','5 sources'), '');

const essay = plan(examples.Assignment);
assert.equal(essay.kind, 'assignment');
assert.equal(essay.date.dueTime,'17:00');
assert.equal(essay.date.inferred,true);
assert(essay.cards.some(c=>c.title.includes('1,500-word') && c.required));
assert(essay.cards.some(c=>c.title.includes('five academic sources') && c.required));
assert(essay.cards.every(c=>!c.required||c.source));
assert(essay.cards.at(-1).dependsOn.includes(3));
const entry = plan(examples.Hackathon);
assert.equal(entry.kind,'entrant');
assert(entry.cards.some(c=>c.tag==='Demo' && c.required && c.title.includes('two-minute')));
assert(entry.cards.some(c=>c.tag==='Code' && c.required));
assert(!entry.cards.some(c=>c.tag==='Venue'));
assert.equal(plan('Hackathon at campus').ask,true);
assert(plan('Organise a student hackathon').cards.some(c=>c.tag==='Venue'));
const startup = plan(examples['Startup launch']);
assert.equal(startup.kind,'launch');
assert(startup.cards.some(c=>c.tag==='Test' && c.required));
assert(startup.cards.some(c=>c.tag==='Outreach' && !c.required));
const pilot = plan('Pilot a scheduling app with 10 users by 24 December 2027, 11:59 pm. Optional demo video.');
assert.equal(pilot.date.due,'2027-12-24');
assert.equal(pilot.date.dueTime,'23:59');
assert(pilot.cards.some(c=>c.title.includes('10 users')));
assert(!pilot.cards.find(c=>c.tag==='Demo').required);
assert.equal(plan(examples['Kopi Club']).cards.length,5);

const report = plan('Tugasan akhir\nHantar laporan 800 patah perkataan, 4 rujukan dan slaid pada 29 Julai 2028 pukul 5 petang.');
assert.equal(report.date.due,'2028-07-29');
assert.equal(report.date.dueTime,'17:00');
assert(report.cards.some(c=>c.required&&c.tag==='Slides'));
for(const value of ['10/11/2028','2028-02-30','28 Feb 2028 or 2 March 2028','2028-05-31 4 pm or 5 pm','2028-05-31 4 pm PST and 5 pm EST','next week']){
  const date=plan('Essay due '+value).date;
  assert.equal(date.due,'',value);
  assert(date.issue,value);
}
assert(plan('Assignment 500 words. Maximum 300 words.').constraints.some(v=>/word count/.test(v)));
const moduleBrief=plan('CS207 · Urban design\nTutor: Ms Tan\nGroup: B\nSubmit a 1,400-word essay on mobile app design with APA 7 citations.\nSubmit a PDF via Moodle by 2028-06-04.');
assert.equal(moduleBrief.kind,'assignment');
assert.equal(moduleBrief.date.due,'2028-06-04');
assert(!moduleBrief.cards.some(c=>c.tag==='Build'));
assert(!moduleBrief.cards.some(c=>c.title.includes('7 citations')));
assert(moduleBrief.cards.some(c=>c.title.includes('PDF via Moodle')));
assert.equal(plan('Project: Booking\nPilot a booking app for three clients.').kind,'launch');
assert(!plan('Enter a hackathon. Build an app and optional video.').cards.find(c=>c.tag==='Demo').required);
const chat = plan('[2026-12-11 08:45] Farah: Aku akan buat slides esok pukul 5 petang\n12/12/2026, 10:21 am - Dev: I’ll check the test build\n[2026-12-11 11:15] Farah: @Jon semak harga\nAina: Thanks!');
assert.equal(chat.cards[0].assignee,'Farah');
assert.equal(chat.cards[0].due,'2026-12-12');
assert.equal(chat.cards[0].dueTime,'17:00');
assert.equal(chat.cards[1].assignee,'Dev');
assert.equal(chat.cards[2].assignee,'Jon');
assert(!/08:45|10:21 am/.test(chat.brief));
const owners=plan('Aina buat slides, Farid settle prototype, aku buat report. Semua siap sebelum Jumaat.');
assert.equal(owners.cards.length,3);
assert.equal(owners.cards[1].assignee,'Farid');
assert(!owners.cards[2].assignee && owners.cards[2].issue);
assert(owners.cards.every(c=>c.due && c.due===owners.cards[0].due));
assert.throws(()=>plan('- item\n'.repeat(101)),/100 items/);


// Realistic pairs keep the same structure with different counts and wording.
const required = (p,tag)=>p.cards.find(c=>c.required && c.tag===tag);
for(const [paper,count,when] of [['essay about safer streets','five','2027-01-08 at 5 pm'],['report about student transport','four','2027-01-07 at 4 pm']]){
  const draft=plan('Write a 1,500-word '+paper+' with '+count+' academic sources by '+when+'. Bring one citation to the review.');
  assert.equal(required(draft,'Research').title,'Collect and cite sources · '+count+' academic sources');
  assert.equal(required(draft,'Review').title,'Bring one citation to the review');
  assert.equal(required(draft,'Review').source,'Bring one citation to the review.');
  assert(draft.cards.at(-1).dependsOn.includes(draft.cards.indexOf(required(draft,'Review'))));
}
for(const [product,duration] of [['campus booking','two-minute'],['food rescue','three-minute']]){
  const draft=plan('Enter a hackathon. Submit a working '+product+' prototype, a '+duration+' demo and a public repo by 2027-01-10 at 5 pm.');
  assert.equal(required(draft,'Demo').title,'Prepare the '+duration+' demo');
  assert.match(required(draft,'Code').title,/public repository/);
  assert(draft.cards.at(-1).dependsOn.includes(draft.cards.indexOf(required(draft,'Demo'))));
}
for(const [product,task] of [['booking app','signup with three users'],['tutoring site','booking with two users'],['payment site','checkout with 6 customers']]){
  const draft=plan('Launch a '+product+' by 2027-01-08. Test '+task+' and publish a pilot page.');
  assert(required(draft,'Build'));
  assert.equal(required(draft,'Test').title,'Test '+task);
  assert.equal(required(draft,'Launch').title,'Publish the pilot page');
  assert(draft.cards.filter(c=>c.required).every(c=>c.source));
}
const variations=plan('Prepare an essay with six sources. Show a citation at the tutorial.');
assert.equal(required(variations,'Review').title,'Show a citation at the tutorial');
assert.equal(required(variations,'Research').title,'Collect and cite sources · six sources');
const bonus=plan('Enter a hackathon. Give a 90-second demonstration. A five-minute video is optional. No public repo required.');
assert.equal(required(bonus,'Demo').title,'Prepare the 90-second demo');
assert(!required(bonus,'Code'));
const optional=plan('Launch a website. Test checkout with two users and optionally publish a pilot page. Do not test login with five customers.');
assert.equal(required(optional,'Test').title,'Test checkout with two users');
assert(!required(optional,'Launch'));
const noReview=plan('Write an essay with three references. Bringing a citation to the review is not required.');
assert(!required(noReview,'Review'));
assert.equal(required(noReview,'Research').title,'Collect and cite sources · three references');
assert(!required(plan('Enter a hackathon. A demo is not mandatory.'),'Demo'));
assert(!required(plan('Launch a site. Do not test signup with two users.'),'Test'));


async function run(browser,width) {
  const page=await browser.newPage({viewport:{width,height:860},timezoneId:'Asia/Kuala_Lumpur'});
  page.setDefaultTimeout(5000);
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  await page.route('**/*',route=>{
    const url=new URL(route.request().url());
    const file=path.resolve(dist,url.pathname.slice(1)||'index.html');
    if(url.hostname!=='planner.test'||!file.startsWith(dist+path.sep)||!fs.existsSync(file)){
      errors.push(url.href);
      return route.abort();
    }
    return route.fulfill({path:file});
  });
  await page.goto('https://planner.test/#/board');
  const click=name=>(name==='Start planning'?page:page.locator('dialog[open]')).getByRole('button',{name,exact:true}).click();
  const fit=async step=>{
    assert(await page.locator('dialog[open] .ws-body').evaluate(e=>e.scrollWidth<=e.clientWidth+1),step+' fits '+width);
    if(process.argv[2])await page.screenshot({path:path.resolve(process.argv[2],step+'-'+width+'.png'),animations:'disabled'});
  };
  await page.getByRole('button',{name:'Start planning',exact:true}).waitFor();
  await page.evaluate(()=>{
    // Exercise the real workspace controls and capture only the reviewed output.
    const open=BKPlanner.open;
    BKPlanner.open=api=>open({...api,create:plan=>{window.saved=plan;}});
  });
  await click('Start planning');
  await fit('prompt');
  await click('Assignment');
  await click('Preview plan');
  await fit('brief');
  await click('Create project');
  assert.equal(await page.evaluate(()=>window.saved),undefined);
  await page.locator('.pl-confirm:visible input').first().check();
  await page.locator('.pl-schedule input[type=date]').fill('2035-04-15');
  await page.locator('.pl-schedule input[type=number]').fill('45');
  await page.locator('.pl-confirm:visible input').first().check();
  await click('Edit details 2');
  await page.getByLabel('Owner 2').fill('Siti');
  await page.getByLabel('Minutes 2').fill('35');
  await page.getByLabel('Work date 2').fill('2035-04-11');
  await fit('card');
  await click('Remove card 1');
  await click('Create project');
  const saved=await page.evaluate(()=>window.saved);
  assert.equal(saved.budget,45);
  assert.equal(saved.cards[0].workDate,'2035-04-11');
  assert.equal(saved.cards[0].due,'2035-04-15');
  assert.equal(saved.cards[0].dueTime,'17:00');
  assert.equal(saved.cards[0].assignee,'Siti');
  assert.equal(saved.cards[0].minutes,35);
  assert.deepEqual(saved.cards[0].dependsOn,[]);
  assert.deepEqual(saved.cards[1].dependsOn,[0]);
  assert(saved.cards.at(-1).dependsOn.includes(2));

  await click('Start planning');
  const upload=async text=>{
    const [chooser]=await Promise.all([page.waitForEvent('filechooser'),click('Import brief')]);
    await chooser.setFiles({name:'brief.md',mimeType:'text/markdown',buffer:Buffer.from(text)});
  };
  await upload('A student hackathon. password=Secret1234');
  const prompt=page.locator('.pl-prompt');
  await prompt.waitFor();
  assert.doesNotMatch(await prompt.inputValue(),/Secret1234/);
  await click('Preview plan');
  await click('I’m entering');
  await page.getByText('Hackathon entry',{exact:true}).waitFor();
  await click('Back');
  await prompt.fill('');
  await upload('Requirements\n'+'text '.repeat(1700));
  await click('Use selection');
  assert((await prompt.inputValue()).length<=8000);
  // Exercise real local text extraction via both browser clipboard and file drop.
  await prompt.fill('');
  for(const [event,message] of [['drop','Weekend hackathon'],['paste','I want to enter.']]){
    await prompt.evaluate((el,{event,message})=>{
      const dt=new DataTransfer();
      dt.items.add(new File([message],'notes.txt',{type:'text/plain'}));
      el.dispatchEvent(event==='drop'?new DragEvent('drop',{bubbles:true,dataTransfer:dt}):
        new ClipboardEvent('paste',{bubbles:true,clipboardData:dt}));
    },{event,message});
    await prompt.waitFor();
    assert((await prompt.inputValue()).includes(message));
  }
  await click('Preview plan');
  await page.getByText('Hackathon entry',{exact:true}).waitFor();
  assert.deepEqual(errors,[]);
  await page.close();
  console.log(width,'brief planner OK. Roles, dates, editable work schedule, dependency remapping and file review.');
}
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM});
  try { for(const width of [1440,390,320])await run(browser,width); }
  finally { await browser.close(); }
})().catch(error=>{console.error(error);process.exitCode=1;});
