'use strict';
// Attachments stay in the same browser store. External links open only on click.
window.BKExtras=(()=>{
  const accept='image/jpeg,image/webp,image/png,.pdf,.md,.txt,.csv,.mp3,.m4a,.wav,.webm,.mp4,.ogg,.docx,.pptx,.xlsx';
  const files=/\.(pdf|md|txt|csv|mp3|m4a|wav|webm|mp4|ogg|docx|pptx|xlsx)$/i;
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
  function summary({h,icon,board},t){
    const today=dateKey(),url=link(t.url),items=[];
    if(t.required)items.push(h('span','',icon(t.checkedAt?'circle-check':'list-checks'),t.checkedAt?'Checked':'Required'));
    if(board&&t.workDate&&t.workDate!==t.due&&t.status!=='built')items.push(h('span','',icon('calendar-check-2'),t.workDate===today?'Work today':'Work '+dateLabel(t.workDate)));
    if(t.due)items.push(h('span',t.due<today&&t.status!=='built'?'late':'',icon('calendar-days'),(board?'Due ':'')+(t.due===today?(board?'today':'Today'):dateLabel(t.due))+(t.dueTime?' · '+t.dueTime:'')));
    if(t.assignee)items.push(h('span','',icon('user-round'),t.assignee));
    if(url)items.push(h('span','',icon('link-2'),url.hostname));
    if(t.attachment?.name)items.push(h('span','',icon('paperclip'),t.attachment.name));
    return items.length?h('div','ex-facts',items):null;
  }
  function present({modal,button,tool,h,project,cards,selected,names,cleanImage,canvas,presentFrames}){
    const deck=selected.length?cards.filter(t=>selected.includes(t.id)):cards;
    const hasFrames=presentFrames&&Array.isArray(canvas?.frames)&&canvas.frames.length;
    if(!deck.length&&hasFrames)return presentFrames();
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
    const limit=h('select','ws-input');
    limit.setAttribute('aria-label','Rehearsal length');
    for(const n of [1,2,3,5,10,15,20])limit.add(new Option(n+' min',n,false,n===2));
    const elapsed=h('output');
    let end=0,timer;
    function tick(){
      const left=Math.ceil((end-Date.now())/1000);
      const n=Math.abs(left);
      elapsed.textContent=(left<0?'+':'')+Math.floor(n/60)+':'+String(n%60).padStart(2,'0');
      elapsed.classList.toggle('fn-alert',left<0);
    }
    const run=button('Rehearse',null,()=>{
      if(timer){
        clearInterval(timer);timer=null;limit.disabled=false;run.textContent='Rehearse';return;
      }
      end=Date.now()+Number(limit.value)*60000;
      limit.disabled=true;run.textContent='Stop';timer=setInterval(tick,250);tick();show(0);
    },'ws-btn outline');
    m.d.addEventListener('close',()=>clearInterval(timer),{once:true});
    if(hasFrames)m.footer.append(button('Present frames','layers',()=>{m.close();presentFrames()}));
    m.footer.append(h('div','fn-timer',limit,run,elapsed),count,prev,next,button('End presentation',null,m.close,'ws-btn outline'));
    m.d.onkeydown=e=>{
      if(e.target===limit)return;
      if(e.key==='ArrowRight'||e.key==='ArrowLeft'){e.preventDefault();show(index+(e.key==='ArrowRight'?1:-1))}
    };
    show(0);m.show(next.disabled?null:next);
  }
  return {accept,link,read,download,summary,dateKey,dateLabel,present};
})();
