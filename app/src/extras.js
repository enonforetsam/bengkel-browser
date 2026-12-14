'use strict';
// Attachments stay in the same browser store. External links open only on click.
window.BKExtras=(()=>{
  const accept='image/jpeg,image/webp,image/png,.pdf,.md,.txt,.csv,.mp3,.m4a,.wav,.webm,.ogg,.docx,.pptx,.xlsx';
  const files=/\.(pdf|md|txt|csv|mp3|m4a|wav|webm|ogg|docx|pptx|xlsx)$/i;
  function link(value){
    if(typeof value!=='string'||!/^https?:\/\//i.test(value)||value.length>4096||/\s/.test(value))return null;
    try{const u=new URL(value);return u.hostname&&!u.username&&!u.password?u:null}catch{return null}
  }
  async function read(file,cardImage){
    if(/^image\/(jpeg|webp|png)$/.test(file.type))return {image:await cardImage(file)};
    if(!files.test(file.name)||file.size>2097152)throw Error('Use a PNG, JPEG, WebP or a document or audio file up to 2 MB.');
    if(/\.pdf$/i.test(file.name)&&await file.slice(0,5).text()!=='%PDF-')throw Error('Choose a valid PDF.');
    const data=await new Promise((yes,no)=>{
      const r=new FileReader();r.onload=()=>yes(r.result.split(',')[1]);r.onerror=()=>no(r.error);r.readAsDataURL(file);
    });
    return {attachment:{name:file.name.replace(/[\\/\x00-\x1F\u202a-\u202e]/g,'').slice(-160),data}};
  }
  function download(file){
    if(typeof file?.name!=='string'||!files.test(file.name)||typeof file.data!=='string'||file.data.length>2900000)throw Error('Unable to open this attachment.');
    const bytes=Uint8Array.from(atob(file.data),c=>c.charCodeAt(0));
    const a=document.createElement('a'),source=URL.createObjectURL(new Blob([bytes],{type:'application/octet-stream'}));
    a.href=source;a.download=file.name.replace(/[\\/\x00-\x1F\u202a-\u202e]/g,'');
    document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(source),10000);
  }
  const dateKey=(d=new Date())=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
  const dateLabel=(key,day=false)=>{
    if(!key)return '';
    const date=new Date(key+'T12:00:00');
    if(!Number.isFinite(+date))return '';
    return date.toLocaleDateString(undefined,{day:'numeric',month:'short',weekday:day?'short':undefined,year:date.getFullYear()!==new Date().getFullYear()?'numeric':undefined});
  };
  function summary({h,icon},t){
    const today=dateKey(),url=link(t.url),items=[];
    if(t.due)items.push(h('span',t.due<today&&t.status!=='built'?'late':'',icon('calendar-days'),t.due===today?'Today':dateLabel(t.due)));
    if(t.assignee)items.push(h('span','',icon('user-round'),t.assignee));
    if(url)items.push(h('span','',icon('link-2'),url.hostname));
    if(t.attachment?.name)items.push(h('span','',icon('paperclip'),t.attachment.name));
    return items.length?h('div','ex-facts',items):null;
  }
  function alternate({h,button,tool,icon,cards,mode,edit,names,move,create},surface){
    const today=dateKey(),focus=mode==='today';
    const open=cards.filter(c=>c.status!=='built'&&c.status!=='idea');
    const due=open.filter(c=>c.due&&c.due<=today);
    const doing=open.filter(c=>c.status==='running'&&(!c.due||c.due>today));
    const pending=open.filter(c=>c.status==='upcoming'&&!c.due);
    const head=h('header','ex-top',h('div','',h('h1',null,focus?'Today':'Timeline'),h('p','ws-hint',
      focus?dateLabel(today,true)+' · '+due.length+' due or overdue':'Tasks by due date, including completed work.')),button('Add task','plus',()=>create(focus?today:''),'ws-btn outline'));
    surface.replaceChildren(head);
    function section(title,items){
      if(!items.length)return;
      const rows=h('section','ex-rows',h('h2','',title,h('span','ws-count',items.length)));
      for(const card of items){
        const finished=card.status==='built';
        const b=tool((finished?'Reopen ':'Complete ')+card.title,finished?'circle-check':'circle-dashed',()=>move(card.id,finished?'upcoming':'built'));
        const item=button('',null,()=>edit(card.id),'ex-name');
        item.append(h('span','',card.title),summary({h,icon},card)||'',h('small','',names[card.status]));
        rows.append(h('div','ex-line '+(finished?'ex-done':''),b,item));
      }
      surface.append(rows);
    }
    if(focus){
      if(!due.length&&!doing.length)surface.append(h('p','ex-free',icon('check-check'),'Nothing due today. Start a task or set a due date on any card.'));
      section('Overdue',due.filter(c=>c.due<today).sort((a,b)=>a.due.localeCompare(b.due)));
      section('Due today',due.filter(c=>c.due===today));
      section('In progress',doing);
      section('Ready to start',pending);
    }else{
      const tasks=cards.filter(c=>c.status!=='idea');
      const dates=[...new Set(tasks.map(c=>c.due).filter(Boolean))].sort();
      if(!dates.length)surface.append(h('p','ex-free',icon('calendar-days'),'Open a task and choose a due date to place it on the timeline.'));
      for(const d of dates)section((d===today?'Today · ':'')+dateLabel(d,true),tasks.filter(c=>c.due===d));
      section('No due date',tasks.filter(c=>!c.due));
    }
  }
  function present({modal,button,tool,h,project,cards,selected,names,cleanImage}){
    const deck=selected.length?cards.filter(t=>selected.includes(t.id)):cards;
    if(!deck.length)throw Error('Add a card to present this project.');
    const m=modal(project.name,'ex-present');
    let index=0;
    const count=h('span','ws-caption');
    const prev=tool('Previous slide','chevron-left',()=>show(index-1));
    const next=tool('Next slide','chevron-right',()=>show(index+1));
    function show(i){
      index=Math.max(0,Math.min(i,deck.length-1));const c=deck[index];
      count.textContent=(index+1)+' / '+deck.length;prev.disabled=!index;next.disabled=index===deck.length-1;
      const meta=[names[c.status],c.tag,c.assignee,dateLabel(c.due)].filter(Boolean).join(' · ');
      const content=h('section','ex-slide',h('p','ex-eyebrow',meta),h('h1',null,c.title));
      if(cleanImage(c.image)){const pic=h('img');pic.src=c.image;pic.alt='';content.append(pic)}
      if(c.detail)content.append(h('p',null,c.detail));
      if(Array.isArray(c.checklist))for(const item of c.checklist)content.append(h('div','ex-step',(item.done?'✓ ':'○ ')+item.text));
      m.body.replaceChildren(content);m.body.scrollTop=0;
    }
    m.footer.append(count,prev,next,button('End presentation',null,m.close,'ws-btn outline'));
    m.d.onkeydown=e=>{
      if(e.key==='ArrowRight'||e.key==='ArrowLeft'){e.preventDefault();show(index+(e.key==='ArrowRight'?1:-1))}
    };
    show(0);m.show(next.disabled?null:next);
  }
  return {accept,link,read,download,summary,alternate,present};
})();
