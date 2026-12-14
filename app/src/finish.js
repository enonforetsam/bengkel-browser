'use strict';
// Planning, review and work sessions are projections of the same saved cards.
window.BKFinish=(()=>{
  const {dateKey,dateLabel,summary,link}=window.BKExtras;
  const array=v=>Array.isArray(v)?v:[];
  const deps=c=>array(c.dependsOn);
  const required=c=>c.required===true;
  const day=s=>typeof s==='string'&&/^\d{4}-\d\d-\d\d$/.test(s)&&dateLabel(s)?s:'';
  const clock=s=>typeof s==='string'&&/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(s)?s:'';
  const minutes=c=>Number.isInteger(c.minutes)&&c.minutes>0&&c.minutes<=10080?c.minutes:0;
  const text=(v,len=500)=>typeof v==='string'?v.slice(0,len).trim():'';
  function evidence(c,map){
    const card=map.get(c.evidenceId);
    const linked=card&&(!card.quote||map.has(card.quote.sourceId));
    return text(c.evidence)||linked||c.attachment?.data||c.image||link(c.url);
  }
  const byId=cards=>new Map(cards.map(c=>[c.id,c]));
  const missing=(c,map)=>deps(c).filter(id=>map.get(id)?.status!=='built');
  const checklist=c=>array(c.checklist).filter(item=>!item?.done);
  const ready=(c,map)=>c.status==='built'&&!!evidence(c,map)&&!missing(c,map).length&&!checklist(c).length;
  function fromDraft(c,ids,i){
    return {required:required(c),source:text(c.source,2000),minutes:minutes(c),workDate:day(c.workDate),
      priority:['must','should','later'].includes(c.priority)?c.priority:'',dueTime:day(c.due)?clock(c.dueTime):'',
      dependsOn:deps(c).filter(n=>Number.isInteger(n)&&n!==i&&ids[n]).map(n=>ids[n])};
  }
  const changed=(a,b)=>!a||!b||['title','status','detail','url','image','source','evidenceId','evidence','required','due','dueTime']
    .some(key=>(a[key]||'')!==(b[key]||''))||['attachment','quote','reference','checklist','dependsOn']
    .some(key=>a[key]!==b[key]&&JSON.stringify(a[key]||[])!==JSON.stringify(b[key]||[]));
  // Reopening a deliverable or replacing its proof invalidates the review.
  function reconcile(before,next){
    const prev=byId(before.cards), map=byId(next.cards);
    let invalidate=before.cards.filter(required).length!==next.cards.filter(required).length;
    const cards=next.cards.map(c=>{
      const old=prev.get(c.id);
      const source=prev.get(c.evidenceId)?.quote?.sourceId;
      const stale=changed(old,c)||[...deps(c),c.evidenceId,source].filter(Boolean).some(id=>changed(prev.get(id),map.get(id)));
      if(stale&&(required(c)||required(old||{})))invalidate=true;
      if(stale||missing(c,map).length){
        c={...c,checkedBy:'',checkedAt:''};
        if(c.evidenceId&&!map.has(c.evidenceId))c.evidenceId='';
        if(deps(c).some(id=>!map.has(id)))c.dependsOn=deps(c).filter(id=>map.has(id));
      }
      if(c.quote?.sourceId&&!map.has(c.quote.sourceId))c={...c,quote:{...c.quote,sourceId:''}};
      return c;
    });
    return {cards,canvas:invalidate?{...next.canvas,submittedAt:''}:next.canvas};
  }
  function fields(a,m,c,due){
    const {h,input,field}=a;
    const box=h('details','fn-fields',h('summary','',required(c)?'Required · Schedule & evidence':'Schedule, dependencies & evidence'));
    const pin=h('input');pin.type='checkbox';pin.checked=required(c);
    const work=h('input','ws-input');work.type='date';work.value=day(c.workDate);
    const time=h('input','ws-input');time.type='time';time.value=clock(c.dueTime);
    const estimate=input(minutes(c)||'','Minutes',5);estimate.type='number';estimate.min=1;estimate.max=10080;
    const proof=input(c.evidence,'Test result, citation or confirmation',500);
    proof.classList.add('fn-proof');
    const priority=h('select','ws-input'),item=h('select','ws-input');
    for(const [k,v] of [['','Unsorted'],['must','Must'],['should','Should'],['later','Later']])priority.add(new Option(v,k,false,k===c.priority));
    item.add(new Option('Choose a card…',''));
    const before=h('details','fn-deps',h('summary','', 'Depends on · '+deps(c).length));
    const picks=[];
    for(const other of a.cards){
      if(other.id===c.id)continue;
      item.add(new Option(other.title,other.id,false,other.id===c.evidenceId));
      const tick=h('input');tick.type='checkbox';tick.checked=deps(c).includes(other.id);
      picks.push({tick,id:other.id});
      before.append(h('label','fn-check',tick,other.title));
    }
    box.append(h('label','fn-check',pin,'Required for final review'),
      h('div','ws-fields',field('Work date',work),field('Due time · local',time),field('Estimate in minutes',estimate),field('Priority',priority)),
      field('Evidence',proof),field('Evidence card',item),before);
    if(text(c.source,2000))box.append(h('blockquote','fn-source',c.source));
    m.body.append(box);
    return ()=>{
      if(!due.value&&time.value){box.open=true;throw Error('Choose a due date for this time.')}
      if(estimate.value&&!estimate.checkValidity()){box.open=true;throw Error('Estimate 1 to 10,080 whole minutes.')}
      const dependsOn=picks.filter(p=>p.tick.checked).map(p=>p.id);
      const seen=new Set(),queue=dependsOn.slice(),map=byId(a.cards);
      while(queue.length){
        const id=queue.pop();
        if(id===c.id){box.open=before.open=true;throw Error('These dependencies form a loop. Remove one to continue.')}
        if(seen.has(id))continue;
        seen.add(id);queue.push(...deps(map.get(id)||{}));
      }
      return {dependsOn,required:pin.checked,priority:priority.value,minutes:Number(estimate.value),workDate:work.value,dueTime:time.value,
        evidence:proof.value.trim(),evidenceId:item.value};
    };
  }
  function actions(a){
    const {button,cards,canvas,h}=a;
    const req=cards.filter(required),n=req.filter(c=>c.checkedAt).length;
    const check=button(canvas.submittedAt?'Submitted':'Final checks','list-checks',()=>review(a));
    if(req.length)check.append(h('span','fn-counter',n+' / '+req.length));
    const research=button('Research','book-open',()=>a.research());research.dataset.research='';
    return [check,h('div','ws-spacer'),research,...[['builder','Builder','layers'],['handoff','Handoff','send'],['portfolio','Portfolio','presentation']].map(([t,label,icon])=>{
      const b=button(label,icon,()=>a.studio(t));b.dataset.studio=t;return b;
    })];
  }
  function review(a,previous={}){
    const {h,button,modal,input,field}=a;
    const m=modal('Final checks','fn-review'),projectUrl=location.hash;
    const who=input(previous.name,'Your name or initials',60);
    function paint(){
      m.error.textContent='';
      const {cards,canvas}=a,map=byId(cards),req=cards.filter(required);
      const count=req.filter(c=>c.checkedAt&&ready(c,map)).length;
      const complete=count>0&&count===req.length;
      const add=h('select','ws-input');add.add(new Option('Add a requirement…',''));
      for(const c of cards.filter(c=>!required(c)))add.add(new Option(c.title,c.id));
      add.setAttribute('aria-label','Add a requirement');
      const pin=button('Pin','plus',async()=>{if(add.value){await a.patch(add.value,{required:true});paint()}},'ws-btn outline');
      pin.disabled=true;
      add.onchange=()=>{pin.disabled=!add.value};
      const top=h('div','fn-intro',h('strong','',count+' of '+req.length+' reviewed'),h('p','ws-hint',req.length?'Move each requirement to Done, finish its checklist and add evidence. Check the work against your brief.':'Choose a task below and pin it as a requirement for this project.'));
      m.body.replaceChildren(top);
      if(add.length>1)m.body.append(h('div','fn-row',add,pin));
      if(req.length)m.body.append(field('Reviewed by',who));
      if(!cards.length)m.body.append(h('p','ws-hint','Create a card on the board to start your review.'));
      const edit=(id,rowId=id,showProof=false)=>{
        const back={name:who.value,scroll:m.body.scrollTop,rowId};
        m.close();
        const editor=a.editor(id);
        if(!editor)return;
        editor.d.querySelector('.fn-fields').open=true;
        if(showProof){
          const field=editor.d.querySelector('.fn-proof');
          field.focus({preventScroll:true});
          field.scrollIntoView({block:'center'});
        }
        editor.d.addEventListener('close',()=>{
          if(!document.querySelector('dialog[open]')&&location.hash===projectUrl)review(a,back);
        },{once:true});
      };
      for(const c of req){
        const checks=checklist(c).length,waiting=missing(c,map),needsProof=!evidence(c,map);
        const gaps=[c.status!=='built'&&'Move to Done',checks&&checks+' checklist items left'].filter(Boolean);
        const mark=button(c.checkedAt?'Undo review':'Mark checked',c.checkedAt?'rotate-ccw':'check',async()=>{
          if(!c.checkedAt&&!who.value.trim()){who.focus();throw Error('Enter who reviewed this work.')}
          await a.patch(c.id,{checkedBy:c.checkedAt?'':who.value.trim(),checkedAt:c.checkedAt?'':new Date().toISOString()});
          paint();
        },'ws-btn outline');
        mark.disabled=!ready(c,map)||!!canvas.submittedAt;
        const proof=map.get(c.evidenceId);
        const hint=!c.checkedAt&&window.BKPlanner.reviewHint(c.title,text(c.evidence));
        const row=h('section','fn-item',h('div','fn-row',h('strong','',c.title),a.tool('Unpin '+c.title,'x',async()=>{await a.patch(c.id,{required:false});paint()})),
          c.source&&h('blockquote','fn-source',c.source),
          summary(a,c),text(c.evidence)&&h('p','',c.evidence),c.image&&h('small','','Image attached'),
          hint&&h('p','fn-alert',hint),
          proof&&button('Inspect '+proof.title,'link-2',()=>edit(proof.id,c.id)),
          proof?.quote&&!map.has(proof.quote.sourceId)&&h('p','fn-alert','This passage lost its source. Link another passage or add evidence directly.'),
          gaps.length?h('p','fn-alert',gaps.join(' · ')):null,
          waiting.map(id=>map.has(id)?button('Waiting for '+map.get(id).title,'arrow-right',()=>edit(id,c.id),'ws-btn fn-fix'):h('p','fn-alert','Missing prerequisite')),
          needsProof&&button('Add evidence','plus',()=>edit(c.id,c.id,true),'ws-btn fn-fix'),
          !hint&&ready(c,map)&&h('p','fn-valid',c.checkedAt?'Checked by '+c.checkedBy+' · '+new Date(c.checkedAt).toLocaleString():'Ready for review'),
          h('div','fn-row',button('Open card','pencil',()=>edit(c.id)),mark));
        row.dataset.requirement=c.id;
        m.body.append(row);
      }
      m.footer.replaceChildren(h('p','ws-hint',canvas.submittedAt?'Recorded locally on '+new Date(canvas.submittedAt).toLocaleString():'Submit through your official channel first. This records the date on this device only.'));
      const record=button(canvas.submittedAt?'Reopen submission':'Mark submitted',canvas.submittedAt?'rotate-ccw':'check-check',async()=>{
        await a.commit({cards,canvas:{...canvas,submittedAt:canvas.submittedAt?'':new Date().toISOString()}});paint();
      },'ws-btn main');
      record.disabled=!complete&&!canvas.submittedAt;
      m.footer.append(record);
    }
    paint();m.show();
    if(previous.rowId){
      m.body.scrollTop=previous.scroll;
      const row=Array.from(m.body.querySelectorAll('.fn-item')).find(el=>el.dataset.requirement===previous.rowId);
      row?.querySelector('.fn-row:last-child button')?.focus({preventScroll:true});
    }
  }

  function template(a){
    const {h,button,input,field}=a;
    const m=a.modal('Clean template','fn-review'),name=input('New project','Project name',80);
    m.body.append(h('p','ws-hint','Create a reusable copy with fresh tasks. Replace the generic milestones below. Names, dates, source text, private links, notes, files and evidence stay behind.'),field('New project name',name));
    const rows=a.cards.filter(c=>c.status!=='idea'||required(c)).slice(0,100).map((c,i)=>{
      const use=h('input');use.type='checkbox';use.checked=true;
      const title=input('Milestone '+(i+1),'New milestone',200);
      const prompt=input('Which source or test supports this milestone?','Source prompt',250);
      const question=input('How will you verify this deliverable?','Review question',250);
      m.body.append(h('section','fn-item',h('label','fn-check',use,'Original · '+c.title),field('Template title',title),field('Source prompt',prompt),field('Review question',question)));
      return {use,title,question,prompt,c};
    });
    if(!rows.length)m.body.append(h('p','ws-hint','Add tasks or pin ideas to reuse them here.'));
    a.submit(m,'Create clean copy',async()=>{
      const keep=rows.filter(r=>r.use.checked);
      if(!keep.length)throw Error('Select at least one milestone.');
      const cards=keep.map(({c,title,question,prompt})=>({status:'upcoming',title:title.value,detail:prompt.value.trim(),required:required(c),minutes:minutes(c),
        checklist:question.value.trim()?[{text:question.value.trim(),done:false}]:[],dependsOn:deps(c).map(id=>keep.findIndex(r=>r.c.id===id)).filter(n=>n>=0)}));
      await a.create({cards,name:name.value});m.close();a.toast('Clean copy created. Share it as a template from Share.');
    });
    m.show(name);
  }

  const getPref=(k,def)=>{try{return localStorage.getItem('bengkel.'+k)||def}catch{return def}};
  const setPref=(k,v)=>{try{localStorage.setItem('bengkel.'+k,v)}catch{}};
  function print(h){
    const art=h('canvas');art.width=164;art.height=65;art.setAttribute('aria-hidden','true');
    const ctx=art.getContext('2d'),bayer=[0,8,2,10,12,4,14,6,3,11,1,9,15,7,13,5];
    if(!ctx)return art;
    for(let y=0;y<65;y++)for(let x=0;x<164;x++){
      const hill=37+9*Math.sin(.055*x+1)+3*Math.cos(.15*x)+1.4*Math.sin(.45*x);
      const second=52+7*Math.cos(.077*x)+1.8*Math.sin(.31*x);
      const sun=Math.hypot(x-115,y-26)<17;
      const v=y>second?.16:y>hill?.62:sun?.99:.26*Math.exp(-Math.abs(y-34)/17);
      if(v*16>bayer[(y%4)*4+x%4]){
        ctx.fillStyle=sun&&y<hill?'#ffb767':'#e8822c';
        ctx.fillRect(x,y,1,1);
      }
    }
    return art;
  }
  // Calendar times are floating local times, like the dates in the editor.
  function calendar(rows){
    const esc=s=>String(s).replace(/\\/g,'\\\\').replace(/[\r\n]+/g,'\\n').replace(/[,;]/g,'\\$&');
    const lines=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Bengkel//Workspace//EN'];
    for(const {c,p} of rows)for(const key of ['due','workDate']){
      const d=day(c[key]);if(!d)continue;
      const t=key==='due'&&clock(c.dueTime);
      const stamp=new Date().toISOString().replace(/[-:]/g,'').split('.')[0]+'Z';
      lines.push('BEGIN:VEVENT','UID:'+esc(p.id+'-'+c.id+'-'+key)+'@bengkel.io','DTSTAMP:'+stamp,
        'DTSTART'+(t?':':';VALUE=DATE:')+d.replace(/-/g,'')+(t?'T'+t.replace(':','')+'00':''),
        'SUMMARY:'+esc((key==='due'?'Due · ':'Work · ')+c.title+' · '+p.name),'END:VEVENT');
    }
    if(lines.length===3)throw Error('Add a work date or due date first.');
    lines.push('END:VCALENDAR','');
    const enc=new TextEncoder();
    const ics=lines.map(line=>{
      let size=0,out='';
      for(const ch of line){const n=enc.encode(ch).length;if(size+n>75){out+='\r\n ';size=1}out+=ch;size+=n}
      return out;
    }).join('\r\n');
    const url=URL.createObjectURL(new Blob([ics],{type:'text/calendar;charset=utf-8'}));
    const a=document.createElement('a');a.href=url;a.download='Bengkel.ics';a.click();setTimeout(()=>URL.revokeObjectURL(url),5000);
  }
  const due=c=>day(c.due)?c.due+'T'+(clock(c.dueTime)||'23:59'):'9999-12-31T23:59';
  const label=c=>[dateLabel(c.due,true),clock(c.dueTime)].filter(Boolean).join(' · ');
  const done=c=>c.status==='built';
  function workRows(a,all){
    const rows=[];
    for(const p of all&&!a.sample?a.projects():[a.project]){
      const cards=p.id===a.project.id?a.cards:a.read(p.id).cards;
      const map=byId(cards);
      for(const c of cards){
        const unlocks=cards.filter(o=>!done(o)&&deps(o).includes(c.id));
        if(c.status==='idea'&&!required(c)&&!unlocks.length&&!day(c.due)&&!day(c.workDate))continue;
        rows.push({p,c,map,unlocks,blocked:missing(c,map),deadline:[c,...unlocks].map(due).sort()[0]});
      }
    }
    return rows;
  }
  function suggest(open,today,budget){
    const score=r=>[r.deadline.slice(0,10)<=today?0:1,minutes(r.c)&&minutes(r.c)<=budget?0:1,
      day(r.c.workDate)&&r.c.workDate<=today?0:1,r.deadline,r.unlocks.length?0:1,required(r.c)?0:1,
      r.c.status==='running'?0:1,r.c.priority==='must'?0:1].join('|');
    const candidates=open.filter(r=>!r.blocked.length&&r.c.priority!=='later');
    candidates.sort((a,b)=>score(a).localeCompare(score(b)));
    return candidates[0]||open.find(r=>!r.blocked.length);
  }
  function latest(open){
    const at=c=>String(array(c.events).at(-1)?.at||'');
    return open.filter(r=>r.c.nextStep||r.c.status==='running'||array(r.c.events).some(e=>e?.text==='Edited.'))
      .sort((a,b)=>at(b.c).localeCompare(at(a.c)))[0];
  }
  function boardFocus(a){
    if(a.sample||!a.cards.length||a.cards.some(c=>c.status==='idea')||array(a.canvas.strokes).length)return;
    const {h,button}=a;
    const open=workRows(a,false).filter(r=>!done(r.c));
    const last=latest(open.filter(r=>!r.blocked.length));
    const choice=last||suggest(open,dateKey(),Number(getPref('budget','30')));
    if(!choice)return;
    const {c}=choice,mins=minutes(c);
    const caption=[last?'Pick up where you left off':'Next up',mins&&mins+' min'].filter(Boolean).join(' · ');
    const step=c.nextStep||checklist(c)[0]?.text||text(c.detail,160);
    return h('div','fn-pick',print(h),
      h('div','',h('small','fn-kicker',caption),h('h2','',c.title),step&&h('p','ws-hint',step)),
      button(last?'Resume':'Open task','arrow-right',()=>a.editor(c.id),'ws-btn outline'));
  }
  let override='';
  function render(a,surface){
    const {h,button,tool,icon,mode,project}=a;
    const today=dateKey(),focus=mode==='today',all=getPref('scope','all')==='all';
    const budget=Number(getPref('budget','30'))||30;
    const rows=workRows(a,all).sort((a,b)=>due(a.c).localeCompare(due(b.c)));
    const open=rows.filter(r=>!done(r.c));
    const change=(key,value)=>{override='';setPref(key,value);render(a,surface)};
    const seg=(k,choices,value)=>h('div','fn-seg',choices.map(([v,label])=>{
      const b=button(label,null,()=>change(k,v));b.setAttribute('aria-pressed',String(value===v));return b;
    }));
    const scope=!a.sample&&a.projects().length>1?seg('scope',[['all','All projects'],['one','This project']],all?'all':'one'):null;
    const head=h('header','ex-top',h('div','',h('h1',null,focus?'Today':'Timeline'),h('p','ws-hint',
      focus?dateLabel(today,true)+' · '+open.filter(r=>day(r.c.due)&&r.c.due<=today).length+' due or overdue':'Work sessions and deadlines · Local time')),
      h('div','fn-row',scope,!focus&&tool('Export calendar (.ics)','download',()=>calendar(rows)),button('Add task','plus',()=>a.editor(null,'upcoming',null,focus?today:''),'ws-btn outline')));
    surface.replaceChildren(head);
    async function visit(r,fn){
      if(r.p.id===project.id)return fn(a);
      const target=await a.openProject(r.p.id);
      target.setMode(mode);return fn(target);
    }
    const edit=r=>visit(r,api=>api.editor(r.c.id));
    function section(title,entries,work=false){
      if(!entries.length)return;
      const group=h('section','ex-rows',h('h2','',title,h('span','ws-count',entries.length)));
      for(const r of entries){
        const {p,c}=r,finished=done(c);
        const tick=tool((finished?'Reopen ':'Complete ')+c.title,finished?'circle-check':'circle-dashed',()=>visit(r,api=>api.move(c.id,finished?'upcoming':'built')));
        const item=button('',null,()=>edit(r),'ex-name');
        const info=[all&&scope?p.name:'',work?'Work session':'',minutes(c)?minutes(c)+' min':'',r.blocked.length?'Waiting for '+r.blocked.map(id=>r.map.get(id)?.title||'missing task').join(', '):''].filter(Boolean);
        item.append(h('span','',c.title,info.length?h('span','fn-meta',info.join(' · ')):null),summary(a,c)||'',h('small','',a.names[c.status]));
        const pick=focus&&!r.blocked.length?tool('Focus on '+c.title,'focus',()=>{
          override=JSON.stringify([p.id,c.id]);render(a,surface);
          surface.querySelector('.fn-focus')?.scrollIntoView({block:'center'});
        }):null;
        group.append(h('div','ex-line '+(finished?'ex-done':''),tick,item,pick));
      }
      surface.append(group);
    }
    if(focus){
      const chosen=open.find(r=>!r.blocked.length&&override===JSON.stringify([r.p.id,r.c.id]));
      const choice=chosen||suggest(open,today,budget);
      const p=choice?.p||project;
      const cards=p.id===project.id?a.cards:a.read(p.id).cards;
      const req=cards.filter(required),map=byId(cards);
      const soon=rows.find(r=>r.p.id===p.id&&!done(r.c)&&day(r.c.due))?.c;
      const hero=h('header','fn-hero',print(h),h('small','fn-kicker','Project'),h('h2','',p.name),
        h('p','ws-hint',soon?'Next deadline · '+label(soon):'No upcoming deadline'));
      const progress=h('div','fn-half',h('div','fn-row',h('strong','','Final checks'),h('small','',req.filter(c=>c.checkedAt).length+' of '+req.length+' checked')));
      if(!req.length)progress.append(h('p','ws-hint','Pin the deliverables from your brief to check them before you submit.'));
      const checks=button(req.length?'Review all':'Choose requirements','list-checks',()=>visit({p},review),'ws-btn outline');
      for(const c of req.slice().sort((x,y)=>Number(!!x.checkedAt)-Number(!!y.checkedAt)).slice(0,3)){
        const msg=c.checkedAt?'Checked by '+c.checkedBy:!done(c)?a.names[c.status]:checklist(c).length?'Checklist incomplete':!evidence(c,map)?'Needs evidence':'Review required';
        const b=button('',c.checkedAt?'circle-check':'circle-dashed',()=>edit({c,p}),'ws-btn fn-progress'+(c.checkedAt?' fn-valid':''));
        b.append(h('span','',c.title,h('span','fn-meta',msg)));progress.append(b);
      }
      progress.append(checks);
      const action=h('div','fn-half',h('strong','','Time available'),seg('budget',[[15,'15 min'],[30,'30 min'],[60,'60 min']],budget));
      if(choice){
        const {c,unlocks}=choice,mins=minutes(c),fits=mins&&mins<=budget;
        const step=c.nextStep||checklist(c)[0]?.text;
        const why=[unlocks.length?'Unblocks '+unlocks[0].title:'',day(c.workDate)&&c.workDate<=today?'Planned for '+dateLabel(c.workDate):'',day(c.due)?'Due '+label(c):''].filter(Boolean);
        action.append(h('small','fn-kicker',(fits?'Next step':mins?'Start a smaller step':'Set an estimate')+' · '+(mins?mins+' min total':'Time unknown')),
          h('h3','',c.title),h('p','ws-hint',step||(!fits?'Choose one small part and add it to the checklist.':c.detail?.slice?.(0,150)||'Open the card to get started.')),
          why.length?h('p','ws-hint',why.join(' · ')):'',
          chosen?button('Use suggested step','rotate-ccw',()=>{override='';render(a,surface)}):'',
          h('div','fn-row',button(c.nextStep?'Resume':'Open card','arrow-right',()=>edit(choice),'ws-btn main'),button('Handoff','send',()=>visit(choice,api=>api.studio('handoff',c.id)))));
      }else action.append(h('p','ws-hint',open.length?'Check dependencies below before starting.':'No open tasks. Check your requirements or add a task.'));
      surface.append(h('section','fn-focus',hero,h('div','fn-split',progress,action)));
      const last=latest(open);
      if(last&&last!==choice){
        const b=button('Resume','play',()=>edit(last),'ws-btn outline');
        surface.append(h('div','fn-resume',h('span','',last.c.title,h('span','fn-meta',last.c.nextStep||last.p.name)),b));
      }
      const claimed=new Set();
      for(const [title,match] of [['Overdue',c=>day(c.due)&&c.due<today],['Due today',c=>c.due===today],['Planned work',c=>day(c.workDate)&&c.workDate<=today],['In progress',c=>c.status==='running'],['Coming up',c=>day(c.due)||day(c.workDate)],['Ready to start',()=>true]]){
        const items=open.filter(r=>!claimed.has(r)&&match(r.c)&&r.c.priority!=='later');
        items.forEach(r=>claimed.add(r));section(title,items);
      }
      section('Later',open.filter(r=>r.c.priority==='later'));
    }else{
      const dates=[...new Set(rows.flatMap(r=>[day(r.c.due),day(r.c.workDate)]).filter(Boolean))].sort();
      if(!dates.length)surface.append(h('p','ex-free',icon('calendar-days'),'Set a work date or deadline on a card to schedule it here.'));
      const combined=all&&!!scope;
      const capacity=(!combined&&a.canvas.dailyMinutes)||getPref('capacity','120');
      const perDay=a.input(capacity,'Minutes',4);perDay.type='number';perDay.min=1;perDay.max=1440;perDay.required=true;
      perDay.onchange=async()=>{
        if(!perDay.reportValidity()){perDay.value=capacity;return}
        if(combined||a.sample){change('capacity',perDay.value);return}
        try{await a.commit({cards:a.cards,canvas:{...a.canvas,dailyMinutes:Number(perDay.value)}})}
        catch{perDay.value=capacity}
      };
      const load=h('section','fn-load',a.field(combined?'Minutes each day across all projects':'Minutes available each day',perDay));
      const tight=open.filter(r=>day(r.c.due)&&day(r.c.workDate)&&r.c.workDate>r.c.due);
      for(const d of dates){
        const planned=open.filter(r=>(day(r.c.workDate)||day(r.c.due))===d&&r.c.priority!=='later');
        const demand=planned.reduce((n,r)=>n+minutes(r.c),0);
        if(demand<=Number(perDay.value))continue;
        const alert=h('div','fn-alert',dateLabel(d,true)+' · '+demand+' min planned. Move a session or defer optional work.');
        for(const r of planned.filter(r=>!required(r.c)&&!r.unlocks.length&&r.c.priority!=='must')){
          alert.append(button('Defer '+r.c.title,'clock-3',()=>visit(r,api=>api.patch(r.c.id,{priority:'later',workDate:''}))));
        }
        load.append(alert);
      }
      for(const r of tight)load.append(button('Scheduled after the deadline · '+r.c.title,'calendar-days',()=>edit(r)));
      load.append(h('p','ws-hint','Counts estimated minutes on each work date, or its deadline when unscheduled. Deferred tasks keep their deadlines. '+open.filter(r=>!minutes(r.c)).length+' unestimated.'));
      surface.append(load);
      for(const d of dates){
        const title=(d===today?'Today · ':'')+dateLabel(d,true);
        section(title+' · Work',rows.filter(r=>r.c.workDate===d),true);
        section(title+' · Due',rows.filter(r=>r.c.due===d));
      }
      section('Unscheduled',rows.filter(r=>!day(r.c.due)&&!day(r.c.workDate)));
    }
  }
  return {render,actions,review,fields,fromDraft,reconcile,template,boardFocus};
})();
