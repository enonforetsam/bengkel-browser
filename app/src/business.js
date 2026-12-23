'use strict';
// Guided interviews and quick descriptions share one review and creation path.
window.BKBusiness=(()=>{
  const W=BKWorkspace, planner=BKBusinessPlan;
  const samples=[
    ['Home bakery','I run Roti Pagi, a home bakery in Shah Alam. I sell custom cakes through WhatsApp and Instagram. I need to track deposits, delivery dates and weekly costs.'],
    ['Design studio','I run Studio Nuri, a freelance design studio. I create brand identities for small businesses. I need to manage enquiries, quotes, client feedback and invoices.'],
    ['Flower shop','I run Petal Club, a flower shop. We sell bouquets online and in our store. I need to track stock, supplier costs and repeat customers.']
  ];
  const attributes={offer:'What you sell',customers:'Your customers',channels:'How you reach them',goal:'Current priority'};
  const kinds={crm:['CRM','users'],sheets:['Sheet','columns-3'],docs:['Document','file-text'],designs:['Design','paintbrush'],projects:['Project','folder-open']};
  const clean=s=>BKSecrets.scrub(String(s??'')).text.trim();
  const start=()=>{location.hash='#/business/new'};
  function entries(plan){
    return Object.keys(kinds).flatMap(key=>(key==='crm'?(plan.crm?[plan.crm]:[]):plan[key]).map(item=>({key,item})));
  }
  function detail(key,item){
    if(key==='crm')return item.stages.join(' → ');
    if(key==='sheets')return item.columns.join(' · ');
    if(key==='projects')return item.tasks.length+(item.tasks.length===1?' task · ':' tasks · ')+item.tasks[0];
    if(key==='designs')return [item.headline,item.subtitle].filter(Boolean).join(' · ');
    return item.text.split('\n').map(s=>s.trim()).find(s=>s&&!s.startsWith('#'))||'Editable document';
  }
  const itemTypes={crm:'crm',sheets:'sheet',docs:'doc',designs:'design',projects:'project'};
  const badge=(a,key)=>a.h('span','bs-icon bs-'+key,a.icon(kinds[key][1]));
  function textArea(a,text,limit,rows){
    const input=a.h('textarea','ws-input');input.value=text;input.rows=rows;input.maxLength=limit;
    return input;
  }
  function payload(plan){
    const make=BKWorkbench.make;
    const items=[];
    if(plan.crm){
      const {title,stages,fields}=plan.crm;
      items.push(make('crm',title,{stages,fields:fields.map(label=>({id:crypto.randomUUID(),label})),records:[]}));
    }
    for(const {title,columns} of plan.sheets){
      const rows=[columns,...Array.from({length:6},(_,i)=>BKBenchEdit.starterRow(columns,i+2))];
      items.push(make('sheet',title,{rows,businessSheet:true}));
    }
    for(const {title,text} of plan.docs)items.push(make('doc',title,{text}));
    for(const {title,headline,subtitle} of plan.designs)items.push(make('design',title,{headline,subtitle,theme:'blue'}));
    return {name:plan.name,profile:plan.profile,projects:plan.projects,items};
  }
  function editProfile(a,source,save){
    const {h,input,field,modal,button,submit}=a,m=modal('Business profile','bs-dialog');
    const name=input(source.name,'Your business name',80);
    const fields={};
    const website=input(source.profile.website||'','Optional',400);
    const notes=textArea(a,source.profile.interview||'',3200,7);
    if(source.id){
      const refine=button('Refine workbench','sparkles',()=>{
        if(original.some(([control,value])=>control.value!==value))throw Error('Save your edits before starting a new interview.');
        m.close();location.hash='#/business/refresh/'+encodeURIComponent(source.id);
      },'ws-btn outline');
      m.body.append(refine,h('p','ws-hint','Answer fresh questions to update your profile and add tools. Your current work stays in place.'));
    }
    m.body.append(field('Business name',name),field('Website',website));
    for(const [key,label] of Object.entries(attributes)){
      const value=source.profile[key];
      fields[key]=key==='goal'||value.length>65?textArea(a,value,240,2):input(value,'Optional',240);
      m.body.append(field(label,fields[key]));
    }
    const desc=textArea(a,source.profile.description,3000,5);
    if(source.profile.interview)m.body.append(h('details','bs-original',h('summary','','Interview notes'),field('Questions and answers',notes)));
    m.body.append(h('details','bs-original',h('summary','',source.profile.interview?'Setup brief':'Your original description'),field('Business description',desc)),
      h('p','ws-hint',source.id?'Your tools, projects and customer records stay intact. Choose whether to include the profile when you ask AI.':
        'You can change this later. To generate different tools, go back and change your description.'));
    if(source.previousInterview){
      const previous=source.previousInterview;
      m.body.append(h('details','bs-original',h('summary','','Previous interview'),
        h('pre','bs-prompt',[previous.interview,previous.description].filter(Boolean).join('\n\n'))));
    }
    const original=Array.from(m.body.querySelectorAll('input,textarea'),control=>[control,control.value]);
    m.footer.append(button('Cancel',null,m.close));
    submit(m,'Save profile',async()=>{
      const title=clean(name.value);
      if(!title){name.focus();throw Error('Give your business a name.')}
      const profile={description:clean(desc.value)};
      if(website.value.trim())profile.website=BKInterview.website(website.value);
      if(notes.value.trim())profile.interview=clean(notes.value);
      for(const [key,control] of Object.entries(fields))profile[key]=clean(control.value);
      await save({name:title,profile});m.close();
    });
    m.show(name);
  }
  function profile(a,business){
    editProfile(a,business,async patch=>{
      await W.updateBusiness(business.id,patch,business);
      a.refreshBusiness();a.toast('Business profile saved.');
    });
  }
  function summary(a,business,onEdit=()=>profile(a,business)){
    const {h,button}=a;
    const top=h('div','bs-row',h('h2','','Business profile'),button('Edit','pencil',onEdit));
    const initial=business.name.trim().split(/\s+/).map(s=>s[0]).slice(0,2).join('').toUpperCase();
    const name=h('div','bs-identity',h('span','',initial),h('strong','',business.name));
    const info=h('dl','bs-attributes');
    if(business.profile.website)info.append(h('dt','','Website'),h('dd','bi-url',business.profile.website));
    for(const [key,label] of Object.entries(attributes)){
      const value=business.profile[key];
      info.append(h('dt','',label),h('dd',value?'':'bs-unspecified',value||'Not specified'));
    }
    return h('section','bs-summary',top,name,info);
  }
  function projects(a,business){
    const {h,button}=a;
    function add(){
      const m=a.modal('New project','bs-dialog');
      const name=a.input('','Project name',100);
      m.body.append(a.field('Project for '+business.name,name));
      m.footer.append(button('Cancel',null,m.close));
      const save=a.submit(m,'Create project',async()=>{
        const p=await W.addBusinessProject(business.id,clean(name.value));
        m.close();a.drawAlternate();await a.openProject(p.id);
      });
      name.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing)save.click()};
      m.show(name);
    }
    const top=h('div','bs-row',h('h2','','Projects'),button('New project','plus',add,'ws-btn bw-jump'));
    const list=h('div','bs-projects');
    for(const project of business.projects){
      const b=button('',null,()=>a.openProject(project.id),'ws-btn bs-project');
      b.setAttribute('aria-label','Open project '+project.name);
      const progress=h('progress');
      progress.max=project.total||1;progress.value=project.done;
      progress.setAttribute('aria-label','Tasks completed');
      b.append(badge(a,'projects'),h('span','bs-project-title',h('strong','',project.name),progress),
        h('small','',project.total?project.done+'/'+project.total+' done':'No tasks'),a.icon('arrow-up-right'));
      list.append(b);
    }
    if(!business.projects.length)list.append(h('p','ws-hint','Add a project when you have a job to plan.'));
    return h('section','bs-boards',top,list);
  }
  function invite(a){
    return a.h('div','bs-row bs-invite',a.h('span','',a.sample?'Exploring the Kopi Club sample':'Start a separate workbench for your business'),
      a.button('Set up my business','sparkles',start));
  }
  function editEntry(a,key,item,done){
    const {modal,h,input,field,button,submit}=a;
    const m=modal('Edit '+kinds[key][0].toLowerCase(),'bs-dialog');
    const titleKey=key==='projects'?'name':'title';
    const name=input(item[titleKey],'',70);
    m.body.append(field('Name',name));
    const controls=[];
    function add(prop,label,max,rows){
      const val=item[prop],list=Array.isArray(val);
      const text=list?val.join('\n'):val;
      const control=rows?textArea(a,text,max,rows):input(text,'',max);
      controls.push({prop,list,control});
      m.body.append(field(label,control));
    }
    if(key==='crm'){
      add('stages','Deal stages · one per line',420,5);add('fields','Extra fields · one per line',420,4);
      m.body.append(h('p','ws-hint','Name, company, stage, deal value, follow-up date, email, phone and notes are already included.'));
    }else if(key==='sheets')add('columns','Column headings · one per line',820,8);
    else if(key==='docs')add('text','Document text',2000,11);
    else if(key==='projects')add('tasks','First tasks · one per line',980,7);
    else {add('headline','Headline',110);add('subtitle','Subtitle',160)}
    m.footer.append(button('Cancel',null,m.close));
    submit(m,'Save changes',()=>{
      const proposed={[titleKey]:name.value};
      for(const {prop,list,control} of controls){
        const text=control.value;
        proposed[prop]=list?text.split('\n').map(s=>s.trim()).filter(Boolean):text;
      }
      const valid=planner.validate({name:'Draft',[key]:key==='crm'?proposed:[proposed]},'')[key];
      Object.assign(item,key==='crm'?valid:valid[0]);m.close();done();
    });
    m.show(name);
  }
  function review(a,main,refresh,plan,back,save,method,omit=[],changed){
    const {h,button,tool}=a;
    const owner=refresh?.owner;
    const heading=h('h1','',owner?'Review your updates':'Review your workbench');
    const intro=h('p','bs-lede',owner?'Update the profile for '+owner.name+' and choose what to add. Your existing tools, records and projects stay in place.':
      'Keep what you need. Edit any suggestion before it becomes part of your business.');
    const existing=new Set();
    if(owner){
      for(const item of refresh.items)existing.add(W.additionKey(item.type,item.title));
      for(const project of owner.projects)existing.add(W.additionKey('project',project.name));
      for(const key of [...Object.keys(attributes),'description','interview']){
        if(!plan.profile[key]&&owner.profile[key])plan.profile[key]=owner.profile[key];
      }
    }
    const left=h('aside'),choices=h('section','bs-choices');
    const layout=h('div','bs-layout',left,choices);
    const selected=new Set(entries(plan).filter((_,i)=>!omit.includes(i)).map(row=>row.item));
    const error=h('p','bs-error');error.setAttribute('role','alert');
    const count=h('span','bs-count');count.setAttribute('role','status');
    const submitLabel=owner?'Update workbench':'Create workbench';
    const make=button(submitLabel,'check',async()=>{
      if(loading)return;
      error.textContent='';
      try{
        const draft={name:plan.name,profile:plan.profile,crm:null,sheets:[],docs:[],designs:[],projects:[]};
        for(const {key,item} of entries(plan)){
          if(!selected.has(item))continue;
          if(key==='crm')draft.crm=item;
          else draft[key].push(item);
        }
        // An existing business can keep its tools and accept just the profile.
        const profileOnly=owner&&!selected.size;
        const valid=planner.validate(profileOnly?plan:draft,draft.profile.description);
        // Only the owner's own input can add a website or interview notes.
        if(draft.profile.website)valid.profile.website=BKInterview.website(draft.profile.website);
        if(draft.profile.interview)valid.profile.interview=clean(draft.profile.interview);
        loading=true;
        main.inert=true;make.textContent=owner?'Updating…':'Creating…';
        await save(profileOnly?{name:valid.name,profile:valid.profile,items:[],projects:[]}:payload(valid));
      }catch(e){
        main.inert=false;loading=false;make.replaceChildren(a.icon('check'),submitLabel);
        error.textContent=e.message;
      }
    },'ws-btn main');
    let loading=false;
    function update(){
      if(changed)changed(entries(plan).flatMap(({item},i)=>selected.has(item)?[]:[i]));
      count.textContent=owner?(selected.size?selected.size+' to add':'Profile only'):selected.size+' of '+entries(plan).length+' selected';
      error.textContent='';
    }
    function drawProfile(){
      left.replaceChildren(summary(a,plan,()=>editProfile(a,plan,patch=>{
        for(const design of plan.designs)if(design.headline===plan.name)design.headline=patch.name;
        Object.assign(plan,patch);drawProfile();drawChoices();
      })),h('p','bs-note',a.icon('lock-keyhole'),method+(owner?' · Review before updating.':changed?' · Review before creating.':' · Nothing saved yet.')));
      if(owner){
        const fields={website:'Website',...attributes};
        const diff=Object.entries(fields).filter(([key])=>owner.profile[key]&&owner.profile[key]!==plan.profile[key]);
        if(diff.length)left.append(h('details','bs-original',h('summary','','Compare with saved profile'),
          h('dl','bs-attributes',diff.map(([key,label])=>[h('dt','',label),h('dd','',owner.profile[key])]))));
      }
    }
    function drawChoices(){
      choices.replaceChildren(h('h2','',owner?'Proposed additions':'Tools and projects'));
      const proposed=new Set();
      for(const {key,item} of entries(plan)){
        const title=item.title||item.name;
        const id=owner&&W.additionKey(itemTypes[key],title);
        const duplicate=owner&&(existing.has(id)||proposed.has(id));
        if(duplicate)selected.delete(item);
        proposed.add(id);
        const enabled=h('input');enabled.type='checkbox';enabled.checked=selected.has(item);enabled.disabled=!!duplicate;
        enabled.setAttribute('aria-label','Include '+title);
        enabled.onchange=()=>{if(enabled.checked)selected.add(item);else selected.delete(item);update()};
        const info=h('span','bs-info',h('small','',kinds[key][0]),h('strong','',title),h('span','',detail(key,item)));
        if(duplicate)info.append(h('strong','',existing.has(id)?'Already on your workbench · Keeping the original':'Already suggested · Rename to add separately'));
        if(key==='sheets'){
          const calc=BKBenchEdit.calculation(item.columns);
          if(calc)info.append(h('span','bs-formula',calc.label));
        }
        if(key==='crm'&&item.fields.length)info.append(h('span','','Tracks '+item.fields.join(', ')));
        const edit=tool('Edit '+title,'pencil',()=>editEntry(a,key,item,()=>{drawChoices();update()}));
        choices.append(h('div','bs-choice',h('label','',enabled,badge(a,key),info),edit));
      }
      update();
    }
    drawProfile();drawChoices();
    const bar=h('div','bs-bar',error,h('div','bs-row',
      button('Back','arrow-left',back),count,make));
    main.className='bs-review';
    main.replaceChildren(heading,intro,layout,bar);
    window.scrollTo(0,0);heading.tabIndex=-1;heading.focus({preventScroll:true});
  }
  function mount(root,a,save,refresh=null){
    const {h,button,icon}=a;
    const existingBusiness=refresh?.owner||null;
    const logo=h('img','bk-mark');logo.src='icon.svg';logo.alt='';logo.width=32;logo.height=32;
    const brand=h('a','ws-brand',logo,h('span','bk-wordmark','Bengkel'));
    brand.href='#/';brand.setAttribute('aria-label','Bengkel home');
    const existing=a.projects().length>0;
    const exit=button(existing?'My workbench':BengkelHost.canSample()?'Explore Kopi Club':'Home',null,()=>{
      location.hash=existingBusiness?'#/p/'+encodeURIComponent(existingBusiness.id)+'/workbench':
        existing||BengkelHost.canSample()?'#/workbench':'#/';
    });
    exit.append(icon('arrow-up-right'));
    const header=h('header','bs-row bs-head',brand,exit);
    const main=h('main');main.id='workspace';
    const frame=h('div','bs-setup',header,main);root.append(frame);
    document.title=existingBusiness?'Refine '+existingBusiness.name+' · Bengkel':'Set up a business · Bengkel';
    let returnToInterview,compiled,sourceText='',onPlan;
    const input=textArea(a,'',3000,5);
    input.placeholder='I run a home bakery. I take cake orders on WhatsApp and need help tracking deposits, costs and delivery dates…';
    input.setAttribute('aria-label','Describe your business');
    const mock=h('aside','bs-demo');
    const picker=h('div','bs-methods');
    const note=h('p','bs-note'),extra=h('div','bs-extra');
    const error=h('p','bs-error');error.setAttribute('role','alert');
    const status=h('p','bs-note');status.setAttribute('role','status');
    const next=button('',null,propose,'ws-btn main');
    const retry=button('Use local templates instead',null,()=>{method='local';choose();propose()});
    const stop=button('Stop',null,()=>request?.abort(),'ws-btn outline');
    const running=h('div','bs-row bs-wait',status,stop);
    const prompt=h('pre','bs-prompt');
    const disclose=h('details','bs-original',h('summary','','Review exact prompt'),prompt);
    const reply=textArea(a,'',64000,4);
    reply.placeholder='Paste the JSON response from your AI here';
    const examples=h('div','bs-examples',h('span','','Try an example'));
    const intro=h('div','bs-intro');
    const back=button('Back to interview','arrow-left',()=>returnToInterview());
    let method=BKBenchAI.connected()?'api':'local',request=null,delay,stopped=false;
    const form=h('section','bs-tell',back,intro,h('div','bs-ask',input,h('div','bs-row',picker,next)),
      running,note,error,retry,extra,examples);
    for(const [label,text] of samples){
      examples.append(button(label,null,()=>{
        input.value=text;changed();input.focus();
        input.setSelectionRange(text.length,text.length);
      },'ws-btn outline'));
    }
    examples.append(button('Memory demo',null,()=>{location.hash='#/business/demo'},'ws-btn outline'));
    function paintDemo(){
      const hasInput=!!input.value.trim();
      const plan=BKBusinessLocal.plan(hasInput?input.value:samples[0][1]);
      const title=h('div','bs-demo-title',h('small','',hasInput?'Local preview':'Example workbench'),h('h2','',plan.name));
      const image=h('img');image.src='desk.svg';image.alt='';
      const head=h('div','bs-demo-top',title,image);
      const items=h('div','bs-demo-list');
      const seen=new Set();
      for(const {key,item} of entries(plan)){
        if(seen.has(key))continue;
        seen.add(key);
        const summary=key==='crm'?item.stages.slice(0,3).join(' → '):
          key==='sheets'?item.columns.slice(0,3).join(' · '):
          key==='projects'?item.tasks.length+(item.tasks.length===1?' starting task':' starting tasks'):key==='docs'?'Editable template':'Editable cover';
        items.append(h('div','bs-sample',badge(a,key),h('div','',h('strong','',item.title||item.name),h('small','',summary))));
      }
      mock.replaceChildren(h('div','bs-demo-paper',head,items));
    }
    function configure(){
      const dialog=BKBenchAI.settings(a);
      dialog.addEventListener('close',()=>{
        if(dialog.returnValue==='changed'){method=BKBenchAI.connected()?'api':'local';choose()}
      },{once:true});
    }
    const copy=button('Copy prompt','copy',async()=>{
      if(!filled())return;
      try{
        await navigator.clipboard.writeText(prompt.textContent);
        a.toast('Prompt copied. Paste it into your chat.');reply.focus();
      }catch{
        disclose.open=true;
        const range=document.createRange();range.selectNodeContents(prompt);
        const selection=getSelection();selection.removeAllRanges();selection.addRange(range);
        a.toast('Prompt selected. Use your device’s Copy command.');
      }
    },'ws-btn outline');
    function choose(){
      retry.hidden=running.hidden=true;error.textContent='';
      const connected=BKBenchAI.connected();
      const select=h('select','bs-select');select.setAttribute('aria-label','Setup method');
      select.add(new Option('On device','local'));
      select.add(new Option(connected||'Connect AI','api'));
      select.add(new Option('Use another AI','paste'));
      select.value=method;
      select.onchange=()=>{
        if(select.value==='api'&&!connected){select.value=method;configure();return}
        method=select.value;choose();
      };
      picker.replaceChildren(icon(method==='local'?'hard-drive':'sparkles'),select,icon('chevron-down'));
      const config=button(connected?'AI settings':'Connect AI','sparkles',configure);
      note.replaceChildren(method==='api'?icon('send'):icon('lock-keyhole'),
        h('span','',method==='local'?'Local templates keep your description on this device.':
          method==='api'?(window.BKConnect?.plan?h('span','','Only your description goes to ChatGPT. ',BKConnect.usage(a)):'Only your description goes to '+connected+'. API charges may apply.'):
          'Copy the prompt into your chat, then paste the reply here.'),config);
      extra.replaceChildren();
      if(method!=='local')extra.append(disclose);
      if(method==='paste')extra.append(copy,a.field('AI reply',reply));
      next.replaceChildren(method==='api'&&!window.BKConnect?.plan?'Send to '+connected:method==='paste'?'Review reply':'Preview workbench',icon('arrow-right'));
      changed(false);
    }
    function changed(reset=true){
      clearTimeout(delay);
      delay=setTimeout(paintDemo,150);
      if(reset){error.textContent='';retry.hidden=true;reply.value=''}
      for(const [i,b] of [...examples.querySelectorAll('button')].slice(0,samples.length).entries()){
        b.setAttribute('aria-pressed',String(input.value===samples[i][1]));
      }
      try{prompt.textContent=input.value.trim()?planner.instructions(input.value):'Describe your business to see the full prompt.'}
      catch(e){prompt.textContent=e.message}
    }
    function filled(){
      if(input.value.trim())return true;
      error.textContent='Describe what you do or choose an example to start.';input.focus();return false;
    }
    function busy(on){
      running.hidden=!on;
      status.textContent=on?'Preparing your workbench with '+BKBenchAI.connected()+'…':'';
      for(const el of [input,picker,next,note,examples,extra,back])el.inert=on;
      if(on)stop.focus();
    }
    function describe(){
      main.className='bs-start';main.replaceChildren(form,mock);
      choose();paintDemo();window.scrollTo(0,0);
    }
    async function propose(){
      if(request||!filled())return;
      error.textContent='';retry.hidden=true;
      try{
        const text=input.value;
        let plan;
        if(method==='api'){
          request=new AbortController();busy(true);
          plan=await planner.generate(text,request.signal);
          if(stopped||request.signal.aborted)return;
        }else if(method==='paste'){
          if(!reply.value.trim()){reply.focus();throw Error('Paste your AI’s JSON reply to review it.')}
          plan=planner.parse(reply.value,text);
        }else plan=planner.validate(compiled&&text===sourceText?compiled():BKBusinessLocal.plan(text),text);
        const label=method==='local'?'Local templates':method==='paste'?'Your AI':BKBenchAI.connected();
        if(onPlan)onPlan(plan,label);
        else review(a,main,refresh,plan,describe,save,label);
      }catch(e){
        if(stopped)return;
        error.textContent=e.name==='AbortError'?'Stopped. Your description is still here.':e.message;
        retry.hidden=method==='local';
      }finally{request=null;busy(false)}
    }
    input.oninput=()=>changed();
    input.onkeydown=e=>{
      if(e.key==='Enter'&&(e.metaKey||e.ctrlKey)&&!e.isComposing){e.preventDefault();propose()}
    };
    function quick(text,goBack,confirm,build,useAI){
      sourceText=input.value=text;reply.value='';compiled=build;onPlan=confirm;
      returnToInterview=()=>{clearTimeout(delay);goBack()};
      method=BKBenchAI.connected()&&useAI!==false?'api':'local';
      examples.hidden=!!confirm||!!existingBusiness;
      intro.replaceChildren(h('h1','',confirm?'Review your answers':'Quick setup'),
        h('p','bs-lede',confirm?'Check the brief before choosing how to build your workbench. Your interview answers are saved separately.':
          'Describe what you sell, who buys it and what you need to keep track of in one go.'));
      describe();
    }
    if(location.hash==='#/business/demo'){
      // A separate opt-in example with real editable items. Never seed an
      // existing project or replace an unfinished interview.
      const plan=planner.validate(BKBusinessLocal.plan(samples[0][1]),samples[0][1]);
      const names=new Set(a.projects().map(p=>p.name));
      plan.name='Roti Pagi demo';
      for(let i=2;names.has(plan.name);i++)plan.name='Roti Pagi demo '+i;
      plan.profile.customers='Families';
      const start=button('Create demo bakery','arrow-right',async()=>{
        if(start.disabled)return;
        start.disabled=true;
        try{
          const draft=payload(plan),crm=draft.items.find(i=>i.type==='crm');
          for(const name of ['Hana','Jo','Siti']){
            crm.data.records.push({id:crypto.randomUUID(),name,stage:crm.data.stages[0],custom:{},
              company:'',value:0,phone:'',email:'',followUp:'',notes:'Asked about wholesale orders for a café.'});
          }
          await save(draft);
        }finally{start.disabled=false}
      },'ws-btn main');
      input.value=samples[0][1];paintDemo();
      mock.querySelector('h2').textContent=plan.name;
      main.className='bs-start';
      main.append(h('section','bs-intro',h('h1','','Three enquiries. ',h('span','','A new market?')),
        h('p','bs-lede','Three cafés have asked Roti Pagi about wholesale orders. See what Bengkel suggests from the bakery’s CRM.'),
        start,h('p','bs-note',icon('lock-keyhole'),'Creates a separate business with fictional contacts in your current storage. No AI key needed.'),
        button('Set up my business',null,()=>{location.hash='#/business/new'})),mock);
      return {destroy:()=>frame.remove(),search:()=>start.focus()};
    }
    const guided=BKInterview.mount({a,main,header,quick,create:save,existingBusiness,
      preview:(...args)=>review(a,main,refresh,...args)});
    guided.start();
    // Keep the interview, including any unfinished input, intact behind a separate review.
    let dismissReview;
    if(!existingBusiness)window.BKAgentReview?.setup(frame,a,(data,done)=>{
      const plan=planner.validate(data,'');
      const preview=h('main'),tools=header.querySelector('.bi-tools');
      const scroll=window.scrollY,sibling=tools?.nextSibling;
      let saving=false;
      preview.id=main.id;
      const back=()=>{
        if(saving)return;
        dismissReview=null;
        preview.replaceWith(main);
        if(tools)header.insertBefore(tools,sibling);
        window.scrollTo(0,scroll);
        done('dismissed');
      };
      main.replaceWith(preview);
      tools?.remove();
      dismissReview=back;
      review(a,preview,null,plan,back,async draft=>{
        saving=true;
        try{await save(draft)}finally{saving=false}
        done('applied');
      },'Connected assistant');
    });
    return {destroy(){dismissReview?.();stopped=true;clearTimeout(delay);request?.abort();guided.destroy();frame.remove()},search:guided.search};
  }
  return {mount,invite,profile,summary,projects,start};
})();
