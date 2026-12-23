'use strict';
// Workbench is a project view. Cards point to items, and editors use the
// same project and guarded writes as the board.
window.BKWorkbench=(()=>{
  const W=window.BKWorkspace;
  const types={
    crm:{label:'CRM',icon:'users',hint:'Customers, deals and follow-ups'},
    sheet:{label:'Sheet',icon:'columns-3',hint:'Prices, orders and budgets'},
    design:{label:'Design',icon:'paintbrush',hint:'Create a sign or open a Lukis file'},
    doc:{label:'Document',icon:'file-text',hint:'Write a brief, quote or proposal'},
    file:{label:'File',icon:'paperclip',hint:'Keep a copy of the original'}
  };
  const typeInfo=kind=>Object.hasOwn(types,kind)?types[kind]:types.file;
  const uuid=()=>crypto.randomUUID();
  const stamp=()=>new Date().toISOString();
  const list=v=>Array.isArray(v)?v:[];
  const txt=v=>String(v??'');
  const safe=v=>BKSecrets.scrub(txt(v).trim()).text;
  const money=v=>'RM'+Number(v||0).toLocaleString('en-MY',{maximumFractionDigits:2});
  const items=a=>a.sample?.items||(a.project?W.items(a.project.id):[]);
  function make(type,title,data,id=uuid()){
    const created=stamp();
    if(type==='doc'&&!data.path)data={...data,path:'doc-'+id+'.md'};
    return {id,type,title,created,updated:created,revision:1,data};
  }
  function sampleItems(){
    const source={name:'kopi-club.lukis',mime:'application/json',base64:'eyJ2ZXJzaW9uIjoxLCJuYW1lIjoiS29waSBDbHViIiwicHJvZHVjdHMiOlt7ImN0YV9lbiI6Ik9yZGVyIGhlcmUiLCJjdGFfbXMiOiJQZXNhbiBkaSBzaW5pIiwibmFtZV9lbiI6IkljZWQgYmxhY2sgY29mZmVlIiwibmFtZV9tcyI6IktvcGkgTyBhaXMiLCJwcmljZV9teXIiOiI0LjAwIiwic2t1IjoiS0MwMSJ9LHsiY3RhX2VuIjoiT3JkZXIgaGVyZSIsImN0YV9tcyI6IlBlc2FuIGRpIHNpbmkiLCJuYW1lX2VuIjoiSWNlZCBtaWxrIGNvZmZlZSIsIm5hbWVfbXMiOiJLb3BpIHN1c3UgYWlzIiwicHJpY2VfbXlyIjoiNi4wMCIsInNrdSI6IktDMDIifV0sInNjZW5lcyI6e30sImFwcHJvdmVkIjp7fSwiY3N2Q2hhbmdlcyI6WyJLQzAxLWVuLXNxdWFyZSIsIktDMDEtZW4tcG9ydHJhaXQiLCJLQzAxLWVuLXN0b3J5IiwiS0MwMS1tcy1zcXVhcmUiLCJLQzAxLW1zLXBvcnRyYWl0IiwiS0MwMS1tcy1zdG9yeSIsIktDMDItZW4tc3F1YXJlIiwiS0MwMi1lbi1wb3J0cmFpdCIsIktDMDItZW4tc3RvcnkiLCJLQzAyLW1zLXNxdWFyZSIsIktDMDItbXMtcG9ydHJhaXQiLCJLQzAyLW1zLXN0b3J5Il0sImZvY3VzIjoiS0MwMS1lbi1wb3J0cmFpdCJ9'};
    return [
      make('crm','Customer pipeline',BKBenchCRM.sample(),'customers'),
      make('sheet','Drink prices',{rows:[['Drink','Cups','Price (RM)','Sales (RM)'],['Kopi O ais','30','4','=B2*C2'],['Kopi susu ais','30','6','=B3*C3'],['Total','=SUM(B2:B3)','','=SUM(D2:D3)']]},'drink-prices'),
      make('design','Window sign',{headline:'Kopi Club',subtitle:'Saturday  ·  9 am – noon',theme:'blue',source},'window-sign'),
      make('doc','Saturday brief',{path:'context.md',text:'# Kopi Club: context\n\nWe’re serving 60 cups at the neighbourhood bookshop this Saturday. The front window becomes a coffee bar from 9 am to noon.\n\nSee [[menu]] for prices and [[setup]] for the morning checklist.\n'},'saturday-brief')
    ];
  }
  function filter(rows,q){
    q=q.trim().toLowerCase();
    if(!q)return rows;
    return rows.filter(({type,title,data:d})=>[title,typeInfo(type).label,d.headline,d.text,
      ...list(d.rows).flat(),...list(d.records).flatMap(r=>[r?.company,r?.name,r?.stage])].some(s=>txt(s).toLowerCase().includes(q)));
  }
  function change(item,data,title){
    return {...item,data,title:title||item.title,revision:(Number(item.revision)||0)+1,updated:stamp()};
  }
  function editorApi(a,item,base){
    let current=item,expected=base;
    async function save(data,title){
      const next=change(current,data,title);
      const saved=await a.writeItems(expected.map(i=>i.id===current.id?next:i),expected);
      expected=saved;current=saved.find(x=>x.id===current.id);
      return current;
    }
    async function task(title,recordId,due){
      const [created]=await a.addCards([{title:safe(title).slice(0,200),status:'upcoming',benchItemId:item.id,
        ...(recordId?{benchRecordId:recordId}:{}),...(due?{due}:{}),tag:typeInfo(item.type).label,
        ...(item.type==='doc'?{notePaths:[item.data.path]}:{})}]);
      return created;
    }
    function related(recordId){
      return expected.filter(i=>i.customer?.crmId===item.id && i.customer.recordId===recordId)
        .map(i=>({title:i.title,icon:typeInfo(i.type).icon,open:()=>open(a,i.id)}));
    }
    return {...a,save,task,related};
  }
  function open(a,id,recordId,newContact=false){
    if(a.mode==='wiki'&&!a.setMode('workbench'))return;
    const base=items(a),item=base.find(i=>i.id===id);
    if(!item)throw Error('Item unavailable in this project.');
    const ctx=editorApi(a,item,base);
    if(item.type==='crm')return BKBenchCRM.open(ctx,structuredClone(item),recordId,newContact);
    return BKBenchEdit.open(ctx,structuredClone(item));
  }
  function linked(a,card,m){
    const item=items(a).find(i=>i.id===card.benchItemId);
    if(!item)return;
    const who=list(item.data.records).find(r=>r.id===card.benchRecordId);
    m.body.prepend(a.button('Open '+(who?.name||item.title),typeInfo(item.type).icon,
      ()=>open(a,item.id,card.benchRecordId),'ws-btn outline bw-linked'));
  }
  function create(a,kind){
    const {h,button,input,field,modal,submit}=a;
    if(kind==='file')return BKBenchEdit.pick(a);
    if(!kind){
      const m=modal('New item','bw-choose');
      const choices=h('div','bw-choices');
      for(const [key,info] of Object.entries({...types,task:{label:'Task',icon:'square-check',hint:'Plan a next step on your board'}})){
        const b=button('',null,()=>{
          m.close();
          return key==='task'?a.editor(null,'upcoming'):create(a,key);
        },'ws-btn bw-choice');
        b.append(symbol(a,key,info.icon),h('span','',h('strong','',info.label),h('small','',info.hint)));
        choices.append(b);
      }
      m.body.append(choices);m.show();return;
    }
    const info=typeInfo(kind);
    const m=modal('New '+(kind==='crm'?'CRM':info.label.toLowerCase()));
    const title=input('',{crm:'Wholesale leads',doc:'Catering proposal',sheet:'Monthly sales',design:'Lunch menu'}[kind],80);
    m.body.append(field('Name',title));
    const go=submit(m,'Create '+(kind==='crm'?'CRM':info.label.toLowerCase()),async()=>{
      const name=safe(title.value);
      if(!name)throw Error('Give this item a name.');
      const data=kind==='crm'?BKBenchCRM.blank():kind==='doc'?{text:'# '+name+'\n\n'}:
        kind==='sheet'?{rows:[['','','',''],['','','',''],['','','',''],['','','','']]}:
        {headline:a.project.name,subtitle:name,theme:'blue'};
      const base=items(a),next=make(kind,name,data);filters.delete(a.project.id);
      await a.writeItems([next,...base],base);m.close();return open(a,next.id);
    });
    title.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing)go.click()};m.show(title);
  }
  function aiContext(a,prompt,preserveDraft=false){
    const before=items(a);
    const business=a.sample?null:W.business(a.project.id);
    const learning=business&&W.memory(business.id).enabled;
    return {...a,items:before,prompt,business,learning,refresh:()=>a.drawAlternate(),
      apply:async (actions,linkCustomer,update)=>{
        if(!Array.isArray(actions)||!actions.length)throw Error('Select at least one suggestion.');
        const memory=actions.find(op=>op.type==='memory')?.text;
        if(memory){
          const current=W.memory(business.id);
          if(!learning||!current.enabled)throw Error('Memory is paused.');
          BKMemoryCore.addNote(current,memory,'Approved update');
        }
        const next=structuredClone(before),fresh=[],contacts=[],tasks=[];
        for(const op of actions){
          if(op.type==='memory')continue;
          if(op.type==='contact'){
            let crm=next.find(i=>i.type==='crm'&&(!op.crmId||i.id===op.crmId));
            if(!crm&&op.crmId)throw Error('The selected CRM is unavailable.');
            if(!crm){crm=make('crm','Customer pipeline',BKBenchCRM.blank());next.unshift(crm)}
            const data=crm.data;
            const existing=op.recordId?data.records.find(r=>r.id===op.recordId):null;
            if(op.recordId&&!existing)throw Error('Reopen the selected contact and try again.');
            const record=existing||{id:uuid(),stage:data.stages[0],custom:{},notes:'',email:'',phone:'',value:0,company:'',followUp:''};
            for(const key of ['name','company','followUp','value'])if(op[key]!=null&&op[key]!=='')
              record[key]=key==='value'?Number(op[key]):safe(op[key]);
            if(op.stage)record.stage=op.stage;
            if(op.custom?.length)record.custom={...record.custom,...Object.fromEntries(op.custom.map(f=>[f.id,safe(f.value)]))};
            if(op.notes)record.notes=[record.notes,safe(op.notes)].filter(Boolean).join('\n');
            if(!existing)data.records.unshift(record);
            if(!fresh.includes(crm.id)){
              if(before.some(i=>i.id===crm.id))Object.assign(crm,change(crm,data));
              fresh.push(crm.id);
            }
            contacts.push({benchItemId:crm.id,benchRecordId:record.id});
          }else if(op.type==='task')tasks.push(op);
          else if(['doc','sheet','design'].includes(op.type)){
            const data=op.type==='doc'?{text:safe(op.text)}:op.type==='sheet'?{rows:op.rows.map(r=>r.map(safe))}:
              {headline:safe(op.headline),subtitle:safe(op.subtitle),theme:'blue'};
            const created=make(op.type,safe(op.title),data);
            next.unshift(created);fresh.push(created.id);
          }else throw Error('Unsupported suggestion. Nothing has been applied.');
        }
        const docs=[];
        if(linkCustomer&&contacts.length===1){
          const {benchItemId:crmId,benchRecordId:recordId}=contacts[0];
          for(const item of next){
            if(!fresh.includes(item.id)||item.type==='crm')continue;
            item.customer={crmId,recordId};
            if(item.type==='doc')docs.push(item.data.path);
          }
        }
        const cards=tasks.map(t=>{
          const ref=t.itemId&&next.some(i=>i.id===t.itemId)?{benchItemId:t.itemId}:
            contacts.length===1?contacts[0]:fresh.length===1?{benchItemId:fresh[0]}:{};
          if(contacts.length===1&&ref.benchItemId===contacts[0].benchItemId)Object.assign(ref,contacts[0]);
          if(docs.length&&ref.benchRecordId)ref.notePaths=[...docs];
          return {title:safe(t.title).slice(0,200),due:t.due||'',...ref,tag:ref.benchRecordId?'Follow-up':'',color:'mint'};
        });
        if(cards.length&&fresh.length)await a.applyBatch(next,before,cards);
        else if(fresh.length)await a.writeItems(next,before);
        else if(cards.length)await a.addCards(cards);
        let warning='';
        if(learning){
          try{await BKMemoryCore.capture(business.id,update,memory)}
          catch(e){
            if(!cards.length&&!fresh.length)throw e;
            warning='Other changes saved. Memory was not updated.';
          }
        }
        if(!preserveDraft)drafts.delete(a.project.id);
        filters.delete(a.project.id);
        a.drawAlternate();return warning;
      }};
  }
  function symbol(a,key,icon){
    return a.h('span','bw-symbol bw-'+(Object.hasOwn(types,key)?key:'task'),a.icon(icon||typeInfo(key).icon));
  }
  const initials=who=>String(who||'•').split(/\s+/).filter(Boolean).map(w=>w[0]).slice(0,2).join('').toUpperCase();
  function avatar(a,who,i){return a.h('span','bw-avatar bw-person'+(i%4),initials(who))}
  function preview(a,item){
    const {h}=a,d=item.data;
    const box=h('div','bw-peek bw-'+(Object.hasOwn(types,item.type)?item.type:'file'));
    box.setAttribute('aria-hidden','true');
    if(item.type==='crm'){
      const rows=list(d.records).slice(0,3);
      if(rows.length)box.append(h('div','bw-mini-people',rows.map((r,i)=>h('div','',avatar(a,r.name,i),h('span','',r.name),h('small','',r.stage)))));
      else box.append(h('div','bs-stages',list(d.stages).slice(0,4).map(s=>
        h('div','',h('i'),h('span','',s),h('small','','0')))));
    }else if(item.type==='sheet'){
      const rows=list(d.rows),t=h('div','bw-mini-table');
      if(d.businessSheet)t.classList.add('bs-data');
      const read=BKBenchEdit.calculate(rows,d.businessSheet);
      rows.slice(0,5).forEach((row,y)=>t.append(h('div','',list(row).slice(0,d.businessSheet?2:3).map((s,x)=>h('span','',!y&&s==='Price (RM)'?'RM':read(y,x))))));
      box.append(t);
    }else if(item.type==='doc'){
      const lines=txt(d.text).replace(/[#_*>\[\]]/g,'').split('\n').filter(l=>l.trim());
      box.append(h('div','bw-page',h('b','',lines.shift()||item.title),h('p','',lines.join(' ')),h('i'),h('i'),h('i')));
    }else if(item.type==='design')box.append(BKBenchEdit.art(a,d));
    else if(item.type==='file'&&/^image\/(png|jpeg|webp)$/.test(d.mime)){
      const img=h('img','bw-photo');img.alt='';img.src='data:'+d.mime+';base64,'+d.base64;box.append(img);
    }else box.append(a.icon('file-text'),h('b','',txt(d.name).split('.').at(-1).slice(0,9).toUpperCase()));
    return box;
  }
  function linkCustomer(a,item,crms){
    const {h,modal,field,submit}=a,m=modal('Link customer');
    const select=h('select','ws-input'),links=[null];
    select.add(new Option('No linked customer','0'));
    for(const crm of crms){
      const group=h('optgroup');group.label=crm.title;
      for(const r of list(crm.data.records)){
        const current=item.customer?.crmId===crm.id&&item.customer.recordId===r.id;
        group.append(new Option([r.name,r.company].filter(Boolean).join(' · '),String(links.length),false,current));
        links.push({crmId:crm.id,recordId:r.id});
      }
      select.append(group);
    }
    m.body.append(field('Customer for '+item.title,select));
    submit(m,'Save link',async()=>{
      const before=items(a),customer=links[select.value];
      await a.writeItems(before.map(i=>i.id===item.id?{...change(i,i.data),customer}:i),before);
      m.close();a.toast(customer?'Customer linked.':'Customer link removed.');
    });
    m.show(select);
  }
  function menu(a,i){
    const {h,button,modal}=a,m=modal(i.title,'ws-menu');
    const box=h('div','ws-list');
    function option(label,icon,fn){box.append(button(label,icon,()=>{m.close();return fn()}))}
    option('Open','arrow-up-right',()=>open(a,i.id));
    option('Rename','pencil',()=>{
      const r=modal('Rename item'),name=a.input(i.title,'Item name',80);
      r.body.append(a.field('Name',name));
      const save=a.submit(r,'Rename',async()=>{
        if(!name.value.trim())throw Error('Enter an item name.');
        const base=items(a);
        await a.writeItems(base.map(it=>it.id===i.id?change(it,it.data,safe(name.value)):it),base);
        r.close();
      });
      name.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing)save.click()};r.show(name);name.select();
    });
    if(i.type!=='crm'){
      const crms=items(a).filter(x=>x.type==='crm'&&x.data.records?.length);
      const crm=crms.find(x=>x.id===i.customer?.crmId);
      const record=crm?.data.records.find(r=>r.id===i.customer.recordId);
      if(record)option('Open '+(record.name||record.company),'users',()=>open(a,crm.id,record.id));
      if(crms.length||i.customer)option(record?'Change customer':'Link customer','users',()=>linkCustomer(a,i,crms));
    }
    option('Make task','square-check',()=>{
      const r=modal('Link a task'),title=a.input('Review '+i.title,'Task name',200);
      r.body.append(a.field('Task',title));
      a.submit(r,'Add to board',async()=>{
        if(!title.value.trim())throw Error('Name the task.');
        await editorApi(a,i,items(a)).task(title.value);r.close();a.toast('Task linked to '+i.title);
      });r.show(title);title.select();
    });
    option('Pin to canvas','pin',async()=>{
      const pin=a.cards.find(c=>c.benchItemId===i.id&&c.status==='idea');
      const target=pin||(await a.addCards([{title:i.title,status:'idea',canvasPin:true,benchItemId:i.id,tag:typeInfo(i.type).label,
        ...(i.type==='doc'?{notePaths:[i.data.path]}:{})}]))[0];
      await a.locate(target.id);
    });
    if(i.type==='doc')option('Show in Wiki','book-open',()=>a.showNote(i.data.path));
    option('Download copy','download',()=>BKBenchEdit.download(i));
    for(const t of a.cards.filter(c=>c.benchItemId===i.id))option(t.title,t.status==='idea'?'sticky-note':'square-check',()=>a.openCard(t.id));
    m.body.append(box);m.show();
  }
  const drafts=new Map(),filters=new Map();
  function render(a,host){
    const {h,button,tool,icon}=a,id=a.project.id,all=items(a);
    const box=h('div','bw'),short=a.project.name.length<32?a.project.name:'your business';
    const sample=all.some(i=>i.id==='drink-prices');
    const business=a.sample?null:W.business(id);
    const owner=business?.id===id?business:null;
    const art=h('img','bw-art');art.src=sample?'kopi.svg':'desk.svg';art.alt='';
    const input=h('textarea','bw-prompt');input.rows=2;input.maxLength=12000;input.value=drafts.get(id)||'';
    input.placeholder='Paste an order, a customer message or a to-do…';
    input.setAttribute('aria-label','Business update');
    input.oninput=()=>drafts.set(id,input.value);
    const fill=()=>{input.value=BKBenchAI.sample;input.oninput();input.focus();input.setSelectionRange(input.value.length,input.value.length)};
    const ask=()=>BKBenchAI.open(aiContext(a,input.value),input.value.trim());
    const run=button('Organise',null,ask,'ws-btn main bw-go');
    run.append(icon('arrow-up'));
    input.onkeydown=e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing){e.preventDefault();run.click()}};
    const connected=BKBenchAI.connected();
    const settings=button(connected||'Connect AI',connected?'circle-check':'sparkles',()=>BKBenchAI.settings(aiContext(a,input.value)),'ws-btn bw-config');
    const example=owner?button('Business profile','user-round',()=>BKBusiness.profile(a,owner),'ws-btn bw-example bs-profile-link'):
      button('Try example',null,fill,'ws-btn bw-example');
    const form=h('div','bw-composer',input,h('div','bw-flex',settings,h('div','ws-spacer'),example,run));
    if(window.BKConnect?.plan)form.append(BKConnect.usage(a));
    const hero=h('section','bw-hero',h('div','bw-cue',h('h1','', 'What’s new at ',h('span','',short),'?'),form),art);
    if(!business)box.append(BKBusiness.invite(a));
    else if(!owner)box.append(button(business.name,'arrow-left',()=>a.businessHome(business.id),'ws-btn bw-jump'));
    box.append(hero);
    if(owner)box.append(BKMemory.strip(a,owner,all,input));
    const top=h('div','bw-flex bw-head',h('h2','','On the bench'),h('div','ws-spacer'));
    const choices=h('div','bw-filters');
    const current=filters.get(id)||{kind:'all',list:false};
    const grid=h('div','bw-grid');
    const flip=tool('List view','list',()=>{current.list=!current.list;redraw()});
    top.append(choices,flip);
    function redraw(){
      filters.set(id,current);
      grid.classList.toggle('bw-lines',current.list);
      const label=current.list?'Card view':'List view';
      flip.replaceChildren(icon(current.list?'panels-top-left':'list'));flip.title=label;flip.setAttribute('aria-label',label);
      choices.replaceChildren();
      for(const [key,name] of [['all','All'],['crm','CRM'],['sheet','Sheets'],['design','Designs'],['doc','Docs'],['file','Files']]){
        const b=button(name,null,()=>{current.kind=key;redraw();choices.querySelector('[aria-pressed=true]').focus({preventScroll:true})},'ws-btn');
        b.setAttribute('aria-pressed',String(current.kind===key));choices.append(b);
      }
      grid.replaceChildren();
      const show=all.filter(i=>current.kind==='all'||i.type===current.kind);
      grid.classList.toggle('bs-five',!!owner&&show.length===5);
      for(const item of show){
        const info=typeInfo(item.type),b=button('',null,()=>open(a,item.id),'bw-open');
        b.setAttribute('aria-label','Open '+item.title);
        b.dataset.itemId=item.id;
        const count=list(item.data.records).length;
        let detail=item.type==='crm'?count+' contact'+(count===1?'':'s'):item.type==='design'&&item.data.source?'Lukis design':info.label;
        if(item.id==='drink-prices'&&item.type==='sheet'&&item.data.rows[3]?.[0]==='Total'&&item.data.rows[0]?.[3]==='Sales (RM)'){
          const total=BKBenchEdit.calculate(item.data.rows)(3,3);
          if(total&&Number.isFinite(Number(total)))detail+=' · '+money(total)+' sales';
        }
        const meta=h('span','bw-details',symbol(a,item.type),h('span','',h('strong','',item.title),h('small','',detail)));
        if(!current.list)b.append(preview(a,item));
        b.append(meta);
        const more=tool('Options for '+item.title,'ellipsis',()=>menu(a,item));
        grid.append(h('article','bw-slot',b,more));
      }
      if(!show.length){
        const kind=current.kind==='all'?null:current.kind;
        grid.append(h('div','bw-empty',h('span','',kind?'No '+(kind==='crm'?'CRMs':typeInfo(kind).label.toLowerCase()+'s')+' here yet.':'Start with a customer, a document or a spreadsheet.'),
          button(!kind?'Create an item':kind==='file'?'Upload file':'New '+typeInfo(kind).label,'plus',()=>create(a,kind),'ws-btn outline')));
      }
    }
    redraw();
    box.append(top,grid);
    if(owner)box.append(BKBusiness.projects(a,owner));
    const related=owner?owner.projects.flatMap(p=>a.read(p.id).cards.map(t=>({...t,board:p}))):[];
    const tasks=[...a.cards,...related].filter(c=>c.status==='running'||c.status==='upcoming').sort((x,y)=>Number(y.status==='running')-Number(x.status==='running')||(x.due||'z').localeCompare(y.due||'z'));
    const people=all.filter(i=>i.type==='crm').flatMap(i=>list(i.data.records).filter(r=>r?.followUp).map(r=>({r,i}))).sort((x,y)=>txt(x.r.followUp).localeCompare(txt(y.r.followUp)));
    function panel(name,label,fn){
      const link=button(label,null,fn,'ws-btn bw-jump');link.append(icon('arrow-up-right'));
      return h('section','bw-panel',h('div','bw-flex',h('h2','',name),h('div','ws-spacer'),link));
    }
    const plan=panel('Next up','Board',()=>a.setMode('board'));
    for(const t of tasks.slice(0,4)){
      const item=!t.board&&all.find(i=>i.id===t.benchItemId);
      const launch=button('',null,async()=>{
        const ctx=t.board?await a.openProject(t.board.id):a;
        ctx.openCard(t.id);
      },'ws-btn bw-action');
      launch.append(icon(t.status==='running'?'circle-dot':'circle-dashed'),
        h('span','',t.title,t.board?h('small','bs-board-name',t.board.name):null),h('small','',t.status==='running'?'Doing':t.due||'To do'));
      plan.append(h('div','bw-flex bw-row',launch,item?tool('Open linked '+item.title,typeInfo(item.type).icon,()=>open(a,item.id,t.benchRecordId)):null));
    }
    if(!tasks.length)plan.append(h('div','bw-foot','No open tasks.'));
    plan.append(button('Add task','plus',()=>a.editor(null,'upcoming'),'ws-btn bw-subtle'));
    const crm=all.find(i=>i.type==='crm');
    const startCRM=!!owner&&crm&&!crm.data.records.length;
    const follow=panel('Follow-ups',startCRM?'Add first customer':crm?'CRM':'New CRM',()=>crm?open(a,crm.id,null,startCRM):create(a,'crm'));
    for(const [{r,i},idx] of people.slice(0,4).map((p,n)=>[p,n])){
      const b=button('',null,()=>open(a,i.id,r.id),'ws-btn bw-contact');
      const today=BKExtras.dateKey(),day=new Date();day.setDate(day.getDate()+1);
      const due=r.followUp===today?'Today':r.followUp===BKExtras.dateKey(day)?'Tomorrow':BKExtras.dateLabel(r.followUp);
      b.append(avatar(a,r.name,idx),h('span','',h('strong','',r.name),h('small','',r.company||r.stage)),
          h('span','bw-cash',money(r.value)),h('small',r.followUp<today?'bw-late':'',due));
      follow.append(b);
    }
    if(!people.length)follow.append(h('div','bw-foot',crm?'Add a follow-up date to a contact to see it here.':'Create a CRM to keep track of deals and follow-ups.'));
    box.append(h('div','bw-panels',plan,owner&&!crm?BKBusiness.summary(a,owner):follow));
    const foot=h('footer','bw-flex bw-foot',icon('hard-drive'),a.sample?'Sample business · Edit to save a copy here':BengkelBrowser.store.backend.label,
      h('div','ws-spacer'),button('Backup','download',a.exportProject),owner?button('New business','sparkles',BKBusiness.start):button('New project','folder-plus',()=>a.projectForm()));
    box.append(foot);
    host.replaceChildren(box);
    window.BKAgentReview?.bench(box,a,owner?.id,()=>aiContext(a,'',true));
  }
  return {render,types,make,items,create,open,linked,filter,sampleItems,resetFilter:id=>filters.delete(id)};
})();
