'use strict';
// Home reads detached snapshots of the real projects. Only the navigation
// preference and the optional greeting live outside the project store.
window.BKHome=(()=>{
const modes=['board','canvas','wiki','graph','today','timeline','workbench'];
const key=id=>'bengkel.resume.'+BengkelBrowser.store.backend.kind+'.'+id;
function get(k){try{return localStorage.getItem(k)||''}catch{return ''}}
function remember(id,mode,path){
  try{localStorage.setItem(key(id),JSON.stringify({mode,at:Date.now(),path:mode==='wiki'?path:undefined}))}catch{}
}
function last(id){
  try{
    const r=JSON.parse(get(key(id)));
    if(modes.includes(r.mode)&&Number.isFinite(r.at))return r;
  }catch{}
  return {mode:'board',at:0};
}
const names=['Board','Canvas','Wiki','Graph','Today','Timeline','Workbench'];
const datePart=d=>typeof d==='string'&&/^\d{4}-\d\d-\d\d$/.test(d)&&!isNaN(Date.parse(d))?d:'';
const profileKey='bengkel.greeting';
let draft='';
function mount(root,a,page,missing){
 const host=a.h('div','bh-surface'),main=a.h('main','wrap'),footer=a.h('footer','wrap');
 host.append(a.h('header'),main,footer);root.prepend(host);
 const $=s=>host.querySelector(s),mq=matchMedia('(max-width:820px)');
 const folder=BengkelBrowser.store.backend.kind==='folder';
 const saved=folder?'Saved in your folder':'Saved in this browser';
 let expanded=false,undo,timer,busy=false,username=get(profileKey).slice(0,40);
const h=s=>String(s??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const custom={
 home:'<path d="m3 10 9-7.5 9 7.5v10a1 1 0 0 1-1 1h-5.5v-7h-5v7H4a1 1 0 0 1-1-1Z"/>',
 inbox:'<path d="M3 13h5l2 3h4l2-3h5m-18 0 3-8h12l3 8v6a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1Z"/>',
 rocket:'<path d="M5 14c2-4 6-12 16-11 1 9-6 14-11 16ZM6 12H2c0-3 3-6 8-5m2 11v4c3 0 6-3 5-8M6 17l-3 4 4-2"/><circle cx="15" cy="9" r="2"/>',
 flag:'<path d="M5 21V4c4-4 10 4 15 0v10c-5 4-11-4-15 0"/>',
 calendar:'<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M3 10h18M8 3v4m8-4v4M8 14h.1M12 14h.1M16 14h.1M8 17.5h.1M12 17.5h.1"/>',
 circle:'<circle cx="12" cy="12" r="9.3"/>',
 chevronup:'<path d="m6 15 6-6 6 6"/>',
 go:'<path fill="currentColor" stroke="none" d="M7 4q0-2 2-1l13 8q1.4 1 0 2L9 21q-2 1-2-1Z"/>',
 book:'<path d="M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14"/>',
 pen:'<path d="m16.5 4.5 3 3M4 20l4-1L21 6q2-2-1-4-1-1-3 1L4.9 15.7Z"/>',
 mug:'<path d="M3 10h13v6a5 5 0 0 1-5 5H8a5 5 0 0 1-5-5ZM16 11h2.5a3 3 0 0 1 0 6H16M6 6C4 4 7 4 6 2m4 4c-2-2 1-2 0-4m4 4c-2-2 1-2 0-4"/>'
};
const ic=k=>!k?'':'<svg fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">'+(custom[k]||(BKIcons[k]||BKIcons['circle-help']).map(([type,attrs])=>'<'+type+' '+Object.entries(attrs).map(([key,value])=>key+'="'+h(value)+'"').join(' ')+'/>').join(''))+'</svg>';
const art='<img class="art" alt="" src="kopi.svg">';
const brand='<img class="bk-mark" alt="" src="icon.svg"><span class="bk-wordmark">Bengkel</span>';
const morning='<svg aria-hidden="true" class="daymark" viewBox="0 0 48 42" fill="none"><path fill="#77dcd0" d="M10 28a14 14 0 0 1 28 0Z"/><path stroke="#335be9" stroke-width="2.6" stroke-linecap="round" d="M3 29h42M24 4v5m-11-2 2.5 4.5M4.8 15.6l4.5 2.5M35.3 7l-2.5 4.5m10.6 4.1-4.6 2.5M11 35h26M20 40h8"/></svg>';
const btn=(action,text,icon='',cls='',attr='')=>'<button type="button" data-do="'+action+'" class="'+cls+'" '+attr+'>'+ic(icon)+text+'</button>';
const tool=(action,name,icon)=>btn(action,'',icon,'icon','aria-label="'+name+'" title="'+name+'"');
const shortDate=d=>new Date(d+'T12:00:00'),iso=d=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
let today=iso(new Date());
const shift=(d,n)=>{const x=shortDate(d);x.setDate(x.getDate()+n);return iso(x)};
const fmt=(d,opts={day:'numeric',month:'short'})=>shortDate(d).toLocaleDateString('en-GB',opts);
const full=d=>fmt(d,{weekday:'long',day:'numeric',month:'long',year:'numeric'});
const dueText=d=>d===today?'today':d===shift(today,1)?'tomorrow':fmt(d);

 const S={page,date:today,draft,inbox:{length:0}};
 const tag=p=>'<i class="marker tone-'+p.color+'"></i>',stamp=p=>'<span class="stamp tone-'+p.color+'">'+ic(p.symbol)+'</span>';
 const proj=id=>S.byId.get(id),tasks=p=>p.tasks,blocked=t=>!!t.reason;
 function load(){
   const recent=get('bengkel.lastProject');
   S.projects=a.projects().map(p=>({...p,last:last(p.id),tasks:[],state:a.read(p.id)}))
     .sort((a,b)=>b.last.at-a.last.at||(b.id===recent)-(a.id===recent));
   S.byId=new Map(S.projects.map((p,idx)=>{
     const hash=Array.from(p.id).reduce((n,x)=>(n*31+x.charCodeAt(0))>>>0,0);
     Object.assign(p,{idx,color:hash%4,view:modes.indexOf(p.last.mode),
       symbol:/kopi/i.test(p.name)?'mug':['folders','book','rocket','pen'][hash%4]});
     return [p.id,p];
   }));
   const {rows,choice}=BKFinish.homeRows({...a,projects:()=>S.projects,read:id=>proj(id).state});
   S.tasks=rows.map((r,id)=>{
     const {c,p}=r;
     const t={id,p:p.id,card:c,name:c.title,status:c.status==='built'?2:c.status==='running'?1:0,
       reason:BKFinish.waiting(c,r.map),work:datePart(c.workDate),due:datePart(c.due),
       time:/^\d\d:\d\d$/.test(c.dueTime)?String(c.dueTime):'',minutes:Number(c.minutes)||0};
     p.tasks.push(t);
     return t;
   });
   S.choice=S.tasks[rows.indexOf(choice)];
 }
 async function count(){
   try{const n=await BKInbox.count();if(host.isConnected&&S.inbox.length!==n){S.inbox.length=n;paintHead()}}catch{}
 }

const desktopArt='<img class="art" alt="" src="desk.svg">';

const current=()=>S.projects[0];
const dateText=d=>fmt(d,{day:'numeric',month:'long',weekday:'long'});
const past=t=>t.due&&t.status!==2&&(t.due<today||t.due===today&&t.time&&t.time<new Date().toTimeString().slice(0,5));
function timeFormat(s){if(!s)return '';const [hours,mins]=s.split(':');return (+hours%12||12)+':'+mins+'\u00a0'+(+hours<12?'am':'pm')}
function due(t,short=false){
 if(!t.due)return '';
 const day=short&&t.time?'':t.due===today?'today':t.due===shift(today,1)?'tomorrow':fmt(t.due);
 if(past(t))return ['Overdue',day==='today'?'':day,timeFormat(t.time)].filter(Boolean).join(' · ');
 return ['Due',day,t.time&&!short?'at':'',timeFormat(t.time)].filter(Boolean).join(' ');
}
 function paintHead(){
   const portrait='<span class="person" aria-hidden="true">'+(username?h(Array.from(username)[0].toUpperCase()):ic('user-round'))+'</span>';
 const nav=[['home','Home','home'],['projects','Projects','folders'],['inbox','Inbox','inbox']].map(([action,name,k])=>btn(action,name+(action==='inbox'&&S.inbox.length?'<span class="count">'+S.inbox.length+'</span>':''),k,'',S.page===action||(action==='projects'&&S.page==='project')?'aria-current="page"':'')).join('');
 const returning=!!S.projects.length;
 const cap=btn('capture','Capture','plus','capture','aria-label="Capture a note"');
 $('header').innerHTML='<div class="mast wrap">'+btn('home',brand,'','brand','aria-label="Bengkel Home"')+'<nav aria-label="Workspace">'+nav+'</nav><div class="tools">'+(returning?tool('search','Search','search'):'')+cap+btn('profile',portrait,'','profile','aria-label="Personalise Home" title="Personalise Home"')+'</div></div>';
}
function welcome(){
 return '<div class="welcome">'+desktopArt+'<h1>What are you working on?</h1><p>Give your project a name or paste a brief to get an editable plan.</p><form id="start"><textarea rows="3" name="brief" maxlength="100000" placeholder="A Saturday pop-up at the bookshop…" aria-label="Project name or brief">'+h(S.draft)+'</textarea><div class="bar">'+'<input id="bh-file" type="file" hidden accept=".txt,.pdf,.docx,.csv,.md,.jpg,.jpeg,.png,.webp">'+tool('upload','Upload a brief','file-up')+btn('blank','Start blank','','plain')+'<button class="primary">Preview plan '+ic('arrow-right')+'</button></div></form><div class="choices">'+(BengkelHost.canSample()?btn('sample','Try Kopi Club','mug','plain')+'<i></i>':'')+btn('business','Set up a business','sparkles','plain')+btn('restore','Restore backup','upload','plain')+'</div><small>Download a backup anytime from Settings.</small></div>';
}
function projectRow(p){
 const count=tasks(p).filter(t=>t.status!==2).length;
 return btn('project:'+p.idx,stamp(p)+'<span class="grow"><b>'+h(p.name)+'</b><small>'+names[p.view]+' · '+(count?count+' open':tasks(p).length?'All done':'No tasks')+'</small></span>'+ic('arrow-up-right'),'','prj','aria-label="Resume '+h(p.name)+' in '+names[p.view]+'"');
}
function empty(title,note,action=''){return '<div class="empty"><h3>'+h(title)+'</h3><p>'+h(note)+'</p>'+action+'</div>'}
function projects(){
 return '<div class="index"><div class="bar head"><h1>Projects</h1>'+(S.projects.length?btn('new','New project','plus','primary'):'')+'</div>'+(S.projects.length?'<div class="projectlist">'+S.projects.map(projectRow).join('')+'</div>':empty('Your projects will live here','Start a blank project or turn a short brief into tasks.',btn('new','Start a project','plus','primary')+btn('restore','Restore backup','upload','plain')))+'</div>';
}
function check(t){
 const lock=blocked(t)&&t.status!==2;
 return btn((lock?'task:':'check:')+t.id,'',lock?'lock-keyhole':t.status===2?'circle-check':t.status===1?'circle-dot':'circle','checker '+(lock?'locked':t.status===2?'checked':''),'aria-label="'+(lock?'Show blocker for ':t.status===2?'Reopen ':'Finish ')+h(t.name)+'"')
}
function taskRow(t,day){
 const p=proj(t.p),locked=blocked(t)&&t.status!==2;
 const note=locked?t.reason:t.status===2?'Done':t.status===1?'In progress':'';
 const meta=p.name+(note?' · '+note:'');
 const time=t.status===2?'':t.due&&(t.due===day||!day||past(t))?'<span class="deadline">'+due(t,day===t.due)+'</span>':t.work&&!day?fmt(t.work):t.minutes?t.minutes+' min':t.work?'Planned':'';
 return '<div class="entry">'+check(t)+btn('task:'+t.id,'<span class="grow"><b class="'+(t.status===2?'done':'')+'">'+h(t.name)+'</b><small>'+tag(p)+h(meta)+'</small></span><span class="when">'+time+'</span>','','record')+'</div>';
}
function calendar(){
 const d=S.date,m=d.slice(0,8)+'01',offset=x=>(shortDate(x).getDay()+6)%7,start=expanded?m:shift(d,-offset(d)),len=expanded?new Date(shortDate(m).getFullYear(),shortDate(m).getMonth()+1,0).getDate():7;
 const title=expanded?fmt(d,{month:'long',year:'numeric'}):shift(today,-offset(today))===start?'This week':fmt(start)+' – '+fmt(shift(start,6));
 const list=S.tasks.filter(t=>t.status!==2);
 const dayBtn=(dt,i)=>{
  const work=list.some(t=>t.work===dt),deadline=list.some(t=>t.due===dt);
  const markers=(work?'<i></i>':'')+(deadline?'<i class="hot"></i>':'');
  return btn('day:'+dt,(!expanded?'<span class="wd">'+['M','T','W','T','F','S','S'][i]+'</span>':'')+'<span class="num">'+Number(dt.slice(-2))+'</span><span class="dots">'+markers+'</span>','','','aria-label="'+full(dt)+(work?', work planned':'')+(deadline?', deadline':'')+'" aria-pressed="'+(dt===d)+'"'+(dt===today?' aria-current="date"':''));
 };
 return '<section class="cal"><div class="bar">'+'<h2>'+btn('expand',title+ic(expanded?'chevronup':'chevron-down'),'','period','aria-expanded="'+expanded+'" title="'+(expanded?'Show week':'Show month')+'"')+'</h2><div class="arrows">'+(d!==today?btn('today','Today','','smallbtn'):'')+tool('prev',expanded?'Previous month':'Previous week','chevron-left')+tool('next',expanded?'Next month':'Next week','chevron-right')+'</div></div><div class="calendar '+(expanded?'month':'week')+'">'+(expanded?['M','T','W','T','F','S','S'].map(n=>'<b>'+n+'</b>').join('')+'<span></span>'.repeat(offset(m)):'')+Array.from({length:len},(_,i)=>dayBtn(shift(start,i),i)).join('')+'</div>'+(expanded?'<div class="legend"><i></i> Work planned <i class="hot"></i> Deadline</div>':'')+'</section>';
}
function feature(c){
 const p=proj(c.p);
 const meta=[c.minutes?'<span>'+ic('clock-3')+c.minutes+' min</span>':'',c.due?'<span class="'+(past(c)?'deadline':'')+'">'+ic('calendar')+due(c)+'</span>':c.work?'<span>'+ic('calendar')+'Planned '+dueText(c.work)+'</span>':''].filter(Boolean).join('');
 const control=c.status===1?btn('check:'+c.id,'Mark done','check','primary'):btn('start:'+c.id,'Start task','go','primary');
 return '<section class="spot'+(c.name.length>45||p.name.length>34?' wordy':'')+'"><div class="focuscopy"><div class="context"><strong>'+(c.status===1?'In progress':'Up next')+'</strong><i></i><span>'+h(p.name)+'</span></div><h2>'+h(c.name)+'</h2><div class="meta">'+meta+'</div><div class="actions">'+control+btn('task:'+c.id,'Details'+ic('chevron-right'),'','detail')+'</div></div>'+(p.symbol==='mug'?art:desktopArt)+'</section>'
}
function home(){
 if(!current())return welcome();
 const day=S.date,open=S.tasks.filter(t=>t.status<2);
 const choice=S.choice;
 const sessions=S.tasks.filter(t=>t.work===day||t.due===day);
 const other=sessions.filter(t=>t!==choice||day!==today);
 const late=open.filter(t=>past(t)&&!sessions.includes(t)&&t!==choice);
 const missed=open.filter(t=>t.work&&t.work<today&&!past(t)&&!sessions.includes(t)&&t!==choice);
 const loose=open.filter(t=>!t.work&&!t.due&&t!==choice);
 const list=(title,arr,open=false)=>arr.length?'<details class="less" '+(open?'open':'')+'><summary>'+ic('chevron-right')+title+' ('+arr.length+')</summary>'+arr.map(t=>taskRow(t)).join('')+'</details>':'';
 const label=day===today?(sessions.includes(choice)&&other.length?'Also today':'Today'):fmt(day,{weekday:'short',month:'short',day:'numeric'});
 const agenda='<section class="agenda" aria-live="polite"><div class="bar"><h3>'+label+'</h3>'+btn('add','Add task','plus','smallbtn')+'</div>'+(other.length?other.sort((a,b)=>(a.status===2)-(b.status===2)||Number(blocked(a))-Number(blocked(b))).map(t=>taskRow(t,day)).join(''):empty(sessions.length?'One task today':'Your day is clear',sessions.length?'The task above is all that’s scheduled.':'Choose another day or schedule a task here.'))+'</section>';
 const recents='<section class="recent"><div class="bar"><h2>Recent projects</h2>'+tool('new','New project','plus')+'</div>'+S.projects.slice(0,3).map(projectRow).join('')+(S.projects.length>3?btn('projects','All projects '+ic('arrow-right'),'','plain'):'')+'</section>';
 const hour=new Date().getHours(),greeting=hour<12?'Good morning':hour<18?'Good afternoon':'Good evening';
 const head='<div class="bar head greeting"><h1>'+h(greeting+(username?', '+username:''))+morning+'</h1><p>'+dateText(today)+'</p></div>';
 return head+(choice?feature(choice):'')+'<div class="cols"><div class="agendaCol">'+calendar()+list('Past due',late,true)+agenda+list('Planned earlier',missed)+list('Unscheduled',loose)+'</div>'+recents+'</div>';
}
 function render(){
   paintHead();
   main.innerHTML=(missing?'<p class="missing" role="alert">This link points to a project that isn’t in this workspace.</p>':'')+
     ({home,projects,new:welcome})[page]();
   footer.innerHTML='<div class="foot"><span>'+saved+'</span><div>'+btn('themes','Themes','paintbrush','smallbtn')+btn('settings','Settings','settings','smallbtn')+
     (S.projects.length||BengkelHost.canSample()?btn('tour','Quick tour','circle-help','smallbtn'):'')+'</div></div>';
   document.title=({home:'Home',projects:'Projects',new:'New project'})[page]+' · Bengkel';
   const start=$('#start');
   if(!start)return;
   const area=start.elements.brief,file=$('#bh-file');
   area.oninput=()=>{S.draft=draft=area.value};
   area.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing&&!e.shiftKey){e.preventDefault();start.requestSubmit()}};
   start.onsubmit=e=>{e.preventDefault();a.planner(area.value.trim())};
   file.onchange=()=>{const f=file.files[0];file.value='';if(f)a.planner('',f)};
   start.ondragover=e=>{if(e.dataTransfer.types.includes('Files'))e.preventDefault()};
   start.ondrop=e=>{
     if(!e.dataTransfer.files.length)return;
     e.preventDefault();e.stopPropagation();
     if(e.dataTransfer.files.length!==1)return a.toast('Choose one brief at a time.',true);
     a.planner('',e.dataTransfer.files[0]);
   };
 }
 function profile(){
   const m=a.modal('Your Home','ws-profile'),input=a.input(username,'Optional',40);
   const theme=a.h('select','ws-input ws-scheme');
   for(const [id,name] of [['light','Light'],['dark','Dark'],['system','System']])
     theme.add(new Option(name,id,false,BengkelTheme.get()===id));
   // Reapplying the same mode would deselect a custom palette when only the greeting changed.
   const applyMode=()=>{if(theme.value!==BengkelTheme.get())BengkelTheme.set(theme.value)};
   m.body.append(a.field('Name for your greeting',input),a.h('p','ws-hint','Only visible in this browser.'),
     a.field('Appearance',theme),a.h('div','ws-list',
       a.button('Themes','paintbrush',()=>{applyMode();BengkelTheme.open()}),
       a.button('Settings and backups','settings',()=>{m.close();a.settings()})));
   const save=a.submit(m,'Save',()=>{
     const value=input.value.trim();
     if(value)localStorage.setItem(profileKey,value);else localStorage.removeItem(profileKey);
     applyMode();username=value;m.close();render();
   });
   input.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing)save.click()};m.show(input);
 }
 function forget(){
   clearTimeout(timer);undo=null;$('.bh-undo')?.remove();
 }
 async function change(p,cards,msg,changedId){
   const before=p.state;
   await a.updateHome(p,before,{cards,canvas:before.canvas});
   if(!host.isConnected)return;
   forget();load();render();
   undo={p:proj(p.id),before};
   if(changedId){
     // A custom Board may have offered a different intermediate column.
     const actual=undo.p.state.cards.find(c=>c.id===changedId);
     if(actual?.status!==cards.find(c=>c.id===changedId)?.status)msg='Task updated';
   }
   const notice=a.h('div','bh-undo',msg,a.button('Undo',null,()=>run('undo'),'bh-revert'));
   notice.setAttribute('role','status');host.append(notice);timer=setTimeout(forget,9000);
 }
 function add(){
   const m=a.modal('Add task'),title=a.input('','What needs doing?',200);
   const project=a.h('select','ws-input');
   for(const p of S.projects)project.add(new Option(p.name,p.id));
   const date=d=>{const f=a.h('input','ws-input');f.type='date';f.value=d;return f};
   const work=date(S.date),due=date(''),minutes=a.input('','Optional',4);
   minutes.type='number';minutes.min='1';minutes.max='1440';
   m.body.append(a.field('Task title',title),a.field('Project',project),a.field('Work date',work),
     a.field('Deadline',due),a.field('Estimate in minutes',minutes));
   const save=a.submit(m,'Add task',async()=>{
     if(!title.value.trim())throw Error('Give this task a title.');
     if(!work.validity.valid||!due.validity.valid)throw Error('Check the dates.');
     if(due.value&&work.value>due.value)throw Error('Choose a work date on or before the deadline.');
     if(!minutes.validity.valid)throw Error('Use a whole number between 1 and 1440 minutes.');
     const p=proj(project.value),now=new Date().toISOString();
     const c={id:crypto.randomUUID(),project:p.id,title:title.value.trim(),status:'upcoming',createdAt:now,
       detail:'',tag:'',workDate:work.value,due:due.value,minutes:Number(minutes.value),events:[{at:now,text:'Created.'}]};
     await change(p,[...p.state.cards,c],'Task added');m.close();
   });
   title.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing)save.click()};m.show(title);
 }
 const go=route=>{location.hash='#/'+route};
 async function act(action){
   const [key,id]=action.split(':'),t=S.tasks[id];
   switch(key){
     case 'home':return go('');
     case 'new':case 'projects':case 'tour':return go(key);
     case 'sample':return go('board');
     case 'business':return go('business/new');
     case 'inbox':case 'capture':return BKInbox.open(a);
     case 'profile':return profile();
     case 'themes':return BengkelTheme.open();
     case 'settings':return a.settings();
     case 'restore':return a.settings('import');
     case 'blank':return a.blank();
     case 'upload':return $('#bh-file').click();
     case 'search':return a.search();
     case 'add':return add();
     case 'project':return a.resume(S.projects[id].id);
     case 'task':return (await a.resume(t.p)).openCard(t.card.id);
     case 'check':case 'start':{
       const status=key==='start'?'running':t.status===2?'upcoming':'built',p=proj(t.p);
       return change(p,p.state.cards.map(c=>c===t.card?a.stage(c,status):c),
         {running:'Task started',built:'Task completed',upcoming:'Task reopened'}[status],t.card.id);
     }
     case 'undo':{
       if(!undo)return;
       const {p,before}=undo;
       await a.updateHome(p,p.state,before,true);
       forget();load();render();return a.toast('Change undone');
     }
     case 'expand':expanded=!expanded;break;
     case 'day':S.date=id;if(mq.matches)expanded=false;break;
     case 'today':S.date=today;break;
     case 'prev':case 'next':{
       const delta=key==='prev'?-1:1;
       if(expanded){
         const d=shortDate(S.date);d.setMonth(d.getMonth()+delta,1);S.date=iso(d);
       }else S.date=shift(S.date,delta*7);
       break;
     }
     default:return;
   }
   render();
   const control=key==='expand'?'.period':key==='next'||key==='prev'?'[data-do="'+key+'"]':'.calendar [aria-pressed="true"]';
   $(control)?.focus({preventScroll:true});
   if(mq.matches&&key==='day')$('.cal').scrollIntoView({block:'nearest'});
 }
 async function run(action){
   if(busy)return;
   busy=true;
   try{await act(action)}catch(e){a.toast(e.message,true)}finally{busy=false}
 }
 host.onclick=e=>{const b=e.target.closest('[data-do]');if(b)run(b.dataset.do)};
 function refreshDate(){
   const now=iso(new Date());
   if(page!=='home'||!S.projects.length||document.hidden||busy||now===today)return;
   if(S.date===today)S.date=now;
   today=now;load();render();
 }
 load();render();count();
 const clock=setInterval(refreshDate,60000);
 document.addEventListener('visibilitychange',refreshDate);
 return {count,search:a.search,destroy(){
   clearInterval(clock);document.removeEventListener('visibilitychange',refreshDate);forget();host.remove();
 }};
}
return {mount,remember,last,clearDraft:()=>{draft=''}};
})();
