'use strict';
// The browser workspace shares the existing project store and Markdown files.
// All edits (including drags, AI proposals and undo) follow the same save path.
(() => {
  const C=window.BKConnected;
  const W = window.BKWorkspace, data = window.BengkelBrowser;
  const X = window.BKExtras, F = window.BKFinish;
  let strip,ideas;
  let mode='board',tabs,alternate,promptBar,dropActive=false;
  const root = document.getElementById('app');
  const names = { idea: 'Ideas', upcoming: 'To do', running: 'Doing', built: 'Done' };
  const colors = ['butter', 'lilac', 'melon', 'mint'];
  const label = v => String(v ?? '');
  const now = () => new Date().toISOString();
  let homeView=null;
  const recent = 'bengkel.lastProject';
  const getRecent = () => { try { return localStorage.getItem(recent); } catch { return null; } };
  const list = () => data.benches().map(({id,name}) => ({id, name: label(name)}));
  const cleanImage = img => typeof img==='string' && /^data:image\/(png|jpeg|webp);base64,[a-zA-Z\d+/]+=*$/.test(img);
  let project, state, sample, view, updating = false, selected = [], past = [], future = [], drag = null;
  let statusBar, board, aiButton, undo, live, saved, projectButton, noticeTimer;
  let backButton, pinPreview, previewCard, returning=false, linkedLanding=null;
  const places=new Map(),trail=[];
  function h(tag, cls, ...kids) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    for (const kid of kids.flat(Infinity)) if (kid !== null && kid !== undefined && kid !== false) e.append(kid instanceof Node ? kid : String(kid));
    return e;
  }
  function icon(key) {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox','0 0 24 24'); svg.setAttribute('class','bk-ic lucide lucide-'+key);
    svg.setAttribute('aria-hidden','true'); svg.setAttribute('width',18); svg.setAttribute('height',18);
    for (const [tag, attrs] of window.BKIcons[key] || window.BKIcons['circle-help']) {
      const node = document.createElementNS(svg.namespaceURI, tag);
      for (const [k,v] of Object.entries(attrs)) node.setAttribute(k,v);
      svg.append(node);
    }
    return svg;
  }
  function button(text, glyph, fn, cls = 'ws-btn') {
    const b = h('button',cls, glyph && icon(glyph),text);
    b.type = 'button';
    b.addEventListener('click', e => {
      e.stopPropagation();
      try { Promise.resolve(fn(e)).catch(report); } catch (err) { report(err); }
    });
    return b;
  }
  function tool(text,glyph,fn) {
    const b = button('',glyph,fn,'ws-btn ws-tool'); b.setAttribute('aria-label',text); b.title=text;return b;
  }
  function field(caption, control) { return h('label','ws-label',caption,control); }
  function input(value,placeholder,limit) {
    const f = h('input','ws-input'); f.value=label(value); f.maxLength=limit;f.placeholder=placeholder; f.autocomplete='off';return f;
  }
  function toast(msg, bad=false){
    clearTimeout(noticeTimer);
    live.hidden=false;live.className='ws-toast'+(bad?' bad':'');live.textContent=msg;
    noticeTimer=setTimeout(()=>{ live.hidden=true; },bad?7000:2400);
  }
  function report(error) {
    const msg=error.message||'Something went wrong. Please try again.';
    const out=Array.from(document.querySelectorAll('dialog[open] .ws-error')).at(-1);
    if(out) out.textContent=msg;else if(live) toast(msg,true);else fail(msg);
  }
  function fail(msg){
    root.removeAttribute('aria-busy');
    root.replaceChildren(h('div','ws-error-page',h('h1',null,'Your workspace couldn’t open'),h('p',null,msg),button('Try again','rotate-ccw',()=>location.reload())));
  }
  function modal(title,cls='') {
    const d=h('dialog','ws-modal '+cls);
    const head=h('h2','',title);head.id='ws-'+crypto.randomUUID();d.setAttribute('aria-labelledby',head.id);
    const body=h('div','ws-body'),error=h('div','ws-error');error.setAttribute('role','alert');
    const footer=h('div','ws-actions');
    const close=()=>d.close();
    d.append(h('div','ws-modal-title',head,tool('Close','x',close)),body,error,footer);
    document.body.append(d);
    d.onclose=()=>d.remove();
    d.addEventListener('cancel',e=>{e.preventDefault();close()});
    return {d,body,footer,error,close,show:(focus)=>{d.showModal();if(focus)focus.focus({preventScroll:true});}};
  }
  function submit(modal,text,fn,cls='ws-btn main'){
    const b=button(text,null,async()=>{
      if(b.disabled)return;modal.error.textContent='';b.disabled=true;
      try {await fn()}catch(e){modal.error.textContent=e.message;}finally{b.disabled=false}
    },cls);
    modal.footer.append(b);return b;
  }
  function markSaved(){
    saved.textContent=updating?'Saving…':sample?'Sample project':data.store.backend.kind==='folder'?'Saved in your folder':'Saved in this browser';
  }
  const snapshot = () => ({cards:state.cards,canvas:state.canvas,selected:[...selected]});
  async function materialize(){
    if(!sample)return;
    const id=project.id;
    await W.sample(sample);
    sample=null;
    project=list().find(p=>p.id===id);
    remember();markSaved();projectButton.textContent=project.name;
    const start=root.querySelector('.ws-start');
    if(start)start.hidden=true;
    promptBar?.remove();
    root.classList.remove('has-preview');
  }
  function remember(){
    if(project && !sample){
      BKHome.remember(project.id,mode,mode==='wiki'?alternate?.wikiPath:null);
      try {localStorage.setItem(recent,project.id)}catch{}
      history.replaceState(null,'','#/p/'+encodeURIComponent(project.id)+(mode==='board'?'':'/'+mode)+(mode==='wiki'&&alternate?.wikiPath?'/'+encodeURIComponent(alternate.wikiPath):''));
    }
  }
  function event(card,msg){
    return {...card,events:[...(Array.isArray(card.events)?card.events:[]),{at:now(),text:msg}]};
  }
  function cardOf(title,status,rest={}){
    return {id:crypto.randomUUID(),project:project.id,status,title,detail:'',tag:'',createdAt:now(),events:[{at:now(),text:'Created.'}],...rest};
  }
  function stage(card, status){
    if(status===card.status)return card;
    const t=event({...card,status},'Moved to '+names[status]+'.');
    t.finishedAt=status==='built'?now():null;
    if(status==='running')t.startedAt=t.startedAt||now();
    return t;
  }
  // Home and the project editors enforce the same board and review rules.
  async function prepareEdit(context,before,next) {
    const checked=await BKBoard.guard(context,before,C.prepare(before,next));
    return F.reconcile(before,BKBoard.prepare(before,checked),context);
  }
  async function commit(next,mode='edit'){
    if(updating)throw new Error('Still saving the last change. Try again in a moment.');
    const id=project.id,newNote=next.newNote, batch=next.items?{items:next.items,expectedItems:next.expectedItems}:{};
    updating=true;markSaved();
    try {
      const before=state;
      if(mode==='edit'){
        next=await prepareEdit(api(),before,next);
      }
      // Undo can restore a draft, but must not erase an earlier receipt.
      else if(before.canvas.submissions?.length){
        const versions=before.canvas.submissions;
        const sameVersion=versions.at(-1)?.at===next.canvas.submittedAt;
        next={...next,canvas:{...next.canvas,submissions:versions,submittedAt:sameVersion?next.canvas.submittedAt:''}};
      }
      await materialize();
      next=BKPassages.refresh(api(),next);
      await W.save(id,{cards:view.positioned(next.cards),canvas:mode==='edit'?view.positionedCanvas(next.canvas):next.canvas,newNote,...batch},before.cards);
      if(project?.id!==id)return;
      if(mode==='undo'){past.pop();future.push(before)}
      else if(mode==='redo'){future.pop();past.push(before)}
      else if(batch.items){past=[];future=[]}
      else {past.push(before);if(past.length>30)past.shift();future=[]}
      state=W.read(id);
      selected=selected.filter(key=>state.cards.some(c=>c.id===key));
      paint();
    } catch(err){view?.update(snapshot());report(err);throw err;}
    finally{updating=false;markSaved()}
  }
  function applyHistory(redo){
    const next=(redo?future:past).at(-1);
    if(next)return commit(BKReply.restore(state,next),redo?'redo':'undo');
  }
  async function move(id,to,coords,beforeId,target){
    const card=state.cards.find(c=>c.id===id);
    if(!card||!Object.hasOwn(names,to)||beforeId===id)return;
    const cards=state.cards.filter(t=>t.id!==id), next=stage(card,to);
    let moved=to==='idea'?{...next,...(coords||view.center())}:next;
    if(target?.column)moved={...moved,boardColumn:target.column};
    if(['assignee','tag'].includes(target?.group))moved={...moved,[target.group]:target.value};
    const idx=beforeId?cards.findIndex(t=>t.id===beforeId):-1;
    if(idx<0)cards.push(moved);else cards.splice(idx,0,moved);
    await commit({...state,cards});
    const result=state.cards.find(c=>c.id===id);
    if(result&&(card.status!==result.status||card.boardColumn!==result.boardColumn)){
      if(innerWidth<=700)reveal(result);
      toast('Moved to '+(BKBoard.columnLabel(api(),result)||names[result.status]));
    }
  }
  function pick(ids){
    selected=[...new Set(ids)];
    statusBar.hidden=!selected.length;
    statusBar.querySelector('span').textContent=selected.length+' selected';
    for (const task of board.querySelectorAll('[data-task-id]')) {
      const active=selected.includes(task.dataset.taskId);
      task.classList.toggle('chosen',active);
      task.querySelector('.ws-pick').setAttribute('aria-pressed',String(active));
    }
  }
  function select(ids){pick(ids);view?.select?.(selected)}
  function toggle(id){select(selected.includes(id)?selected.filter(s=>s!==id):[...selected,id])}
  function assistant(action,scope=selected){
    const source=project.id;
    window.BKAssistant.open({project,cards:state.cards,selected:[...scope],settings:W.settings,icon,
      initial:typeof action==='string'?action:null,
      async addResult(title,text){
        if(project?.id!==source)throw Error('Return to this project to save the draft.');
        const result=cardOf(title,'idea',{detail:text,tag:'Draft',color:'mint',...view.center()});
        await commit({...state,cards:[...state.cards,result]});select([]);setMode('board');reveal(result);
      },
      async addTasks(tasks){
        if(source!==project.id)throw new Error('Return to the original project to add these tasks.');
        const added=tasks.filter(t=>t.title.trim()).map(t=>cardOf(t.title,'upcoming',{tag:t.tag||'',detail:t.detail||''}));
        if(!added.length)throw new Error('Choose a task to add.');
        await commit({...state,cards:state.cards.concat(added)});select([]);
      }
    });
  }
  function printArt(art){
    if(art==='bookshop'){
      const image=h('img','ws-picture'); image.src='bookshop.svg'; image.alt=''; image.draggable=false;
      return image;
    }
    return h('div','ws-print',h('strong',null,'Kopi Club'),h('span',null,'Saturday · 9 am – noon'));
  }
  function taskNode(t,destination){
    const node=h('article','ws-task');node.dataset.taskId=t.id;
    if(cleanImage(t.image)){
      const pic=h('img','ws-picture');pic.src=t.image;pic.alt='';pic.draggable=false;node.append(pic);
    }else if(t.art){
      const sign=printArt(t.art);sign.setAttribute('aria-hidden','true');node.append(sign);
    }
    const title=button(t.title,null,e=>e.shiftKey?toggle(t.id):editor(t.id),'ws-title');
    const pickCard=tool('Select '+t.title,'square-check',()=>toggle(t.id));pickCard.classList.add('ws-pick');
    const checks=Array.isArray(t.checklist)?t.checklist:[];
    const metadata=h('div','ws-meta',
      checks.length?h('span','ws-small',icon('list-checks'),checks.filter(c=>c.done).length+'/'+checks.length):null,
      t.tag?h('span','ws-small',icon('align-left'),h('span',null,t.tag)):!checks.length&&t.detail?h('span','ws-small',icon('file-text'),'Notes'):null);
    const [status,action,glyph]=t.status==='built'?['upcoming','Reopen','rotate-ccw']:t.status==='running'?['built','Finish','check']:['running','Start','arrow-right'];
    const advance=button(destination?.name||action,null,()=>move(t.id,destination?.status||status,null,null,
      destination?{column:destination.id}:null),'ws-btn ws-advance');
    advance.append(icon(destination?'arrow-right':glyph));
    advance.setAttribute('aria-label',destination?'Move '+t.title+' to '+destination.name:action+' '+t.title);
    const handle=h('span','ws-grab',icon('grip-vertical'));handle.setAttribute('aria-hidden','true');
    node.append(h('div','ws-row',title,pickCard),X.summary({h,icon,board:true},t)||'',h('div','ws-task-foot',handle,metadata,advance));
    node.addEventListener('click',e=>{if(!e.target.closest('button'))e.shiftKey?toggle(t.id):editor(t.id)});
    return node;
  }
  function paintBoard(){
    BKBoard.paint(api(),board,taskNode,()=>{select([]);paintBoard()});
    pick(selected);
  }
  function paint(){
    const focus=document.activeElement?.closest?.('[data-task-id]')?.dataset.taskId;
    const context=api();
    strip.replaceChildren(...F.actions(context));
    ideas.querySelector('.fn-pick')?.remove();
    const pickUp=F.boardFocus(context);
    if(pickUp)ideas.append(pickUp);
    paintBoard();view.update(snapshot());
    undo.disabled=!past.length;drawAlternate();
    if(focus)Array.from(board.querySelectorAll('[data-task-id]')).find(e=>e.dataset.taskId===focus)?.querySelector('.ws-title').focus({preventScroll:true});
  }
  // Pointer sorting works across lanes and back to the canvas. Touch dragging uses the grip.
  function attachSorting(){
    let suppressed=false;
    board.addEventListener('click',e=>{if(suppressed){e.preventDefault();e.stopImmediatePropagation()}},true);
    board.addEventListener('pointerdown',e=>{
      const card=e.target.closest('[data-task-id]');
      if(!card||!e.isPrimary||e.button!==0||e.target.closest('.ws-pick,.ws-advance')||(e.pointerType==='touch'&&!e.target.closest('.ws-grab')))return;
      drag={card,id:e.pointerId,x:e.clientX,y:e.clientY};
    });
    const hit=(x,y)=>document.elementFromPoint(x,y)?.closest('[data-lane],[data-ideas-drop]');
    board.addEventListener('pointermove',e=>{
      const d=drag;
      if(!d||d.id!==e.pointerId)return;
      if(!d.ghost){
        if(Math.hypot(e.clientX-d.x,e.clientY-d.y)<6)return;
        board.setPointerCapture(d.id);d.ghost=d.card.cloneNode(true);d.ghost.classList.add('ws-float');
        d.ghost.removeAttribute('data-task-id');d.ghost.inert=true;d.ghost.style.width=d.card.offsetWidth+'px';
        d.card.classList.add('ghosted');document.body.append(d.ghost);
      }
      d.ghost.style.left=e.clientX-40+'px';d.ghost.style.top=e.clientY-25+'px';
      const zone=hit(e.clientX,e.clientY);d.target?.classList.remove('is-target');d.target=zone;
      zone?.classList.add('is-target');d.before?.classList.remove('insert');
      d.before=zone?.dataset.lane?Array.from(zone.querySelectorAll('[data-task-id]')).find(n=>n!==d.card&&e.clientY<n.getBoundingClientRect().top+n.getBoundingClientRect().height/2):null;
      d.before?.classList.add('insert');
      if(view.isFree())return;
      const row=zone?.closest('.bd-columns');
      if(row){
        const rect=row.getBoundingClientRect();
        if(e.clientX<rect.left+35)row.scrollBy(-18,0);else if(e.clientX>rect.right-35)row.scrollBy(18,0);
      }
      if(e.clientY<80)window.scrollBy(0,-18);else if(e.clientY>innerHeight-60)window.scrollBy(0,18);
    });
    function end(e){
      const d=drag;
      if(!d||d.id!==e.pointerId)return;drag=null;
      if(!d.ghost)return;
      d.ghost.remove();d.card.classList.remove('ghosted');d.target?.classList.remove('is-target');d.before?.classList.remove('insert');
      suppressed=true;setTimeout(()=>suppressed=false,0);
      if(e.type!=='pointerup'||!d.target)return;
      const zone=hit(e.clientX,e.clientY);if(!zone)return;
      const to=zone.dataset.lane||'idea';
      move(d.card.dataset.taskId,to,to==='idea'?view.point(e.clientX,e.clientY):null,d.before?.dataset.taskId,zone.dataset).catch(report);
    }
    board.addEventListener('pointerup',end);board.addEventListener('pointercancel',end);
    board.addEventListener('lostpointercapture',end);
    document.onpointerup=()=>{if(!drag?.ghost)drag=null};
  }

  // Resize in this tab and store a portable, metadata-free image on the card.
  async function cardImage(file){
    if(!['image/png','image/jpeg','image/webp'].includes(file.type)||file.size>12000000)
      throw new Error('Choose a PNG, JPEG or WebP smaller than 12 MB.');
    const img=new Image();
    img.src=await new Promise((resolve,reject)=>{
      const f=new FileReader();f.onload=()=>resolve(f.result);f.onerror=()=>reject(f.error);f.readAsDataURL(file);
    });
    try {await img.decode()} catch {throw new Error('Couldn’t read this image. Try a different file.')}
    const cv=document.createElement('canvas');
    for(const limit of [1120,800,560]){
      const scale=Math.min(1,limit/Math.max(img.width,img.height));
      cv.width=Math.max(1,Math.round(img.width*scale));cv.height=Math.max(1,Math.round(img.height*scale));
      const ctx=cv.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,cv.width,cv.height);ctx.drawImage(img,0,0,cv.width,cv.height);
      const url=cv.toDataURL('image/jpeg',.78);
      if(url.length<=245760)return url;
    }
    throw new Error('This image is too detailed. Try a smaller one.');
  }
  function editor(id,status='idea',coords,initialDue='',initial={}){
    const old=id?state.cards.find(t=>t.id===id):null;
    if(id&&!old)return;
    if(old)status=old.status;
    const idea=status==='idea', kind=idea?'idea':'task';
    const m=modal((old?'Edit ':'New ')+kind,'ws-editor');
    if(old&&trail.length){
      const prev=trail.at(-1);
      let changed=false;
      m.body.addEventListener('input',()=>{changed=true});
      m.body.append(button('Back to '+prev.mode,'arrow-left',async()=>{
        if(changed)throw Error('Save or cancel your edits before going back.');
        m.close();await goBack();
      },'ws-btn im-editor-back'));
    }
    const title=input(old?.title,idea?'What’s your idea?':'What needs doing?',200);
    const notes=h('textarea','ws-input');notes.rows=3;notes.placeholder='More detail, links or reminders';notes.value=label(old?.detail);
    notes.maxLength=Math.max(8000,notes.value.length);
    const tag=input(old?.tag??initial.tag,'e.g. Design',35);
    const due=h('input','ws-input');due.type='date';due.value=old?.due||initialDue;
    const owner=input(old?.assignee??initial.assignee,'Name',60);
    const nextStep=input(old?.nextStep,'Where should you pick up?',300);
    const cue=field('Next time',nextStep);
    const stageList=h('select','ws-input');
    for(const [key,val] of Object.entries(names))stageList.add(new Option(val,key,false,status===key));
    let color=colors.includes(old?.color)?old.color:colors[state.cards.filter(t=>t.status==='idea').length%4];
    const swatches=h('div','ws-swatches');
    const figures = window.BKIdeas.figures;
    const shape=h('select','ws-input');
    shape.add(new Option('Sticky note',''));
    for (const [kind,entry] of Object.entries(figures)) shape.add(new Option(entry.label,kind));
    if (Object.hasOwn(figures,old?.shape)) shape.value=old.shape;
    const shapeField=field('Canvas shape',shape);
    const refresh=()=>{
      shapeField.hidden=swatches.hidden=stageList.value!=='idea';
      cue.hidden=stageList.value==='idea'&&!old?.nextStep;
      for(const b of swatches.children)b.setAttribute('aria-pressed',String(b.dataset.color===color));
    };
    for(const c of colors){
      const b=tool(c+' sticky','check',()=>{color=c;refresh()});b.dataset.color=c;swatches.append(b);
    }
    stageList.onchange=refresh;refresh();
    tag.classList.add('co-seed-tag');
    m.body.append(field('Title',title),h('div','ws-fields',field('Stage',stageList),field('Label',tag)),shapeField,swatches,field('Notes',notes),cue,
      h('div','ws-fields',field('Assignee',owner),field('Due date',due)));
    const link=input(old?.url,'https://…',4096);link.type='url';
    const linkRow=h('div','ex-link',field('Web address',link));
    const open=h('a','ws-btn outline','Open');open.target='_blank';open.rel='noreferrer noopener';linkRow.append(open);
    link.oninput=()=>{const url=X.link(link.value.trim());open.hidden=!url;if(url)open.href=url.href;else open.removeAttribute('href')};
    linkRow.hidden=!old?.url;link.oninput();
    if(old?.summary)m.body.append(h('p','ws-hint',label(old.summary)));
    const checks=h('div','ws-checks');
    function item(t={},focus=false){
      const tick=h('input');tick.type='checkbox';tick.checked=!!t.done;tick.setAttribute('aria-label','Complete item');
      const text=input(t.text,'Checklist item',250);text.setAttribute('aria-label','Checklist item');
      const row=h('div','ws-row',tick,text,tool('Remove item','x',()=>row.remove()));
      text.onkeydown=e=>{if(!e.isComposing&&e.key==='Enter'){e.preventDefault();item({},true)}};
      checks.append(row);if(focus)text.focus();
    }
    if(Array.isArray(old?.checklist))old.checklist.forEach(c=>item(c));
    let image=old?.image,art=old?.art,attachment=old?.attachment;
    const fileInfo=h('div','ws-row ex-file');
    function showFile(){
      fileInfo.replaceChildren();fileInfo.hidden=!attachment;
      if(attachment)fileInfo.append(button(attachment.name,'file-down',()=>X.download(attachment)),tool('Remove attachment','x',()=>{attachment=null;showFile()}));
    }
    showFile();
    const pic=h('div','ws-preview');
    function preview(){
      pic.replaceChildren();
      if(cleanImage(image)){const img=h('img','ws-picture');img.src=image;img.alt='Card image';pic.append(img)}
      else if(art)pic.append(printArt(art));
      if(pic.childElementCount)pic.append(tool('Remove image','x',()=>{image=art=undefined;preview()}));
    }
    preview();
    const upload=h('input');upload.type='file';upload.accept=X.accept;upload.hidden=true;
    const addImage=button('Attach','paperclip',()=>upload.click());
    addImage.title='Attach an image, document or audio file';
    upload.onchange=async()=>{
      if(!upload.files.length)return;
      save.disabled=addImage.disabled=true;m.error.textContent='';
      try{
        const result=await X.read(upload.files[0],cardImage);
        if(result.attachment){attachment=result.attachment;showFile()}
        else{image=result.image;art=undefined;preview()}
      }
      catch(e){m.error.textContent=e.message}
      finally{upload.value='';save.disabled=addImage.disabled=false}
    };
    m.body.append(checks,pic,fileInfo,linkRow,h('div','ws-row ex-edit-tools',button('Checklist item','list-checks',()=>item({},true)),addImage,upload,
      button('Link','link-2',()=>{linkRow.hidden=false;link.focus()})));
    if(old && (old.reference||old.quote||/\.pdf$/i.test(old.attachment?.name))){
      m.body.append(button(old.quote?'Open source':'Read & cite','book-open',()=>{m.close();research(old.id)},'ws-btn outline'));
    }
    const planning=F.fields(api(),m,old||{},due);
    const boardFields=BKBoard.fields(api(),m,old||{},stageList,due,initial);
    if(old?.benchItemId)BKWorkbench.linked(api(),old,m);
    if(old)C.inspector(api(),old,m);
    if(old?.replyRequest||old?.replyRecords?.length)m.body.append(BKReply.history(api(),old));
    if(old){
      const remove=button('Remove','trash-2',async()=>{
        const affected=state.cards.filter(c=>c.evidenceId===id||c.quote?.sourceId===id||Array.isArray(c.dependsOn)&&c.dependsOn.includes(id));
        if(affected.length&&!remove.dataset.confirm){
          remove.dataset.confirm='1';remove.lastChild.textContent='Remove anyway';
          m.error.textContent='This will break links or dependencies for '+affected.map(c=>c.title).join(', ')+'. Review these before removing the card.';
          return;
        }
        const canvas={...state.canvas,links:state.canvas.links.filter(l=>l.from!==id&&l.to!==id)};
        await commit({cards:state.cards.filter(t=>t.id!==id),canvas});
        m.close();toast('Card removed. Use Undo to restore it.');
      },'ws-btn danger');
      m.footer.append(remove,h('div','ws-spacer'));
    }
    m.footer.append(button('Cancel',null,m.close));
    const save=submit(m,old?'Save':'Add '+kind,async()=>{
      const name=title.value.trim();
      if(!name){title.focus();throw new Error('Give your '+kind+' a title.')}
      const checklist=Array.from(checks.children,row=>({text:row.children[1].value.trim(),done:row.children[0].checked})).filter(t=>t.text);
      const card=stage(old?event(old,'Edited.'):cardOf(name,'upcoming'),stageList.value);
      const url=X.link(link.value.trim());
      if(link.value.trim()&&!url){link.focus();throw Error('Enter a full web address starting with https:// or http://.')}
      const next={...card,title:name,tag:tag.value.trim(),detail:notes.value,nextStep:nextStep.value.trim(),checklist,color,image,art,attachment,
        due:due.value,assignee:owner.value.trim(),url:url?.href,...planning(),...boardFields()};
      if(shape.value!==(old?.shape||'')){
        next.shape=shape.value||undefined;
        delete next.canvasWidth;
        delete next.canvasHeight;
      }
      if(next.status==='idea'&&(!old||old.status!=='idea'))Object.assign(next,coords||view.center());
      const cards=old?state.cards.map(t=>t.id===id?next:t):[...state.cards,next];
      await commit({...state,cards});m.close();
      if((!old||status!==next.status)&&!['graph','wiki'].includes(mode)){
        if(!alternate.hidden&&next.status==='idea')setMode('board');
        reveal(next);
      }
    });
    title.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing){e.preventDefault();save.click()}};
    m.d.addEventListener('keydown',e=>{if((e.metaKey||e.ctrlKey)&&e.key==='Enter'){e.preventDefault();save.click()}});
    m.show(title);return m;
  }
  function reveal(card){
    const selector=card.status==='idea'?'[data-idea-id]':'[data-task-id]';
    const el=Array.from(root.querySelectorAll(selector)).find(n=>(n.dataset.taskId||n.dataset.ideaId)===card.id);
    if(!el||!alternate.hidden)return;
    if(view.isFree())view.reveal(el);else el.scrollIntoView({block:'nearest'});
  }

  function projectForm(rename=false){
    const m=modal(rename?'Rename project':'New project');
    const name=input(rename?project.name:'','e.g. Sunday market',100);
    m.body.append(field('Project name',name));
    if(!rename)m.body.append(h('p','ws-hint',data.store.backend.kind==='folder'?'Saved in your connected folder.':'Saved in this browser. You can download a backup from More options.'));
    if(!rename)m.body.append(button('Start from a prompt','sparkles',()=>{m.close();planner(name.value)},'ws-btn outline'));
    m.footer.append(button('Cancel',null,m.close));
    const save=submit(m,rename?'Rename':'Create project',async()=>{
      if(!name.value.trim())throw new Error('Enter a project name.');
      if(rename)await materialize();
      const p=rename?await W.rename(project.id,name.value):await W.createProject(name.value);
      m.close();if(!rename)BKHome.clearDraft();
      const bench=mode==='workbench';
      await openProject(p.id);
      if(bench){linkedLanding=project;setMode('workbench')}
    });
    name.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing)save.click()};m.show(name);
  }
  function removeProject(){
    const folder=data.store.backend.kind==='folder';
    const m=modal(folder?'Hide this project?':'Delete this project?');
    m.body.append(h('p','ws-hint',folder?'Bengkel will hide “'+project.name+'”. All files stay in your folder.':
      'This permanently removes “'+project.name+'” and its items, cards and notes from this browser. Download a backup first if you need a copy. This can’t be undone.'));
    const cancel=button('Cancel',null,m.close);m.footer.append(cancel);
    submit(m,folder?'Hide project':'Delete project',async()=>{
      await W.removeProject(project.id);m.close();history.replaceState(null,'','#/');await route(true);
    },'ws-btn danger outline');m.show(cancel);
  }
  function chooseProject(){
    const m=modal('Projects','ws-menu');
    const projects=sample?[project]:list();
    const titles=new Map();
    for(const p of projects)titles.set(p.name,(titles.get(p.name)||0)+1);
    const box=h('div','ws-list');
    const q=input('','Find a project',100);q.setAttribute('aria-label','Find a project');
    function show(){
      box.replaceChildren();
      for(const p of projects.filter(p=>p.name.toLowerCase().includes(q.value.trim().toLowerCase()))){
        const active=p.id===project?.id;
        const b=button(p.name,active?'check':'folder-open',async()=>{m.close();if(!active)await resume(p.id)});
        if(titles.get(p.name)>1)b.append(h('small','ws-caption',p.id));
        if(active)b.setAttribute('aria-current','page');box.append(b);
      }
    }
    q.oninput=show;show();
    if(projects.length>6)m.body.append(q);
    m.body.append(box,button('New project','folder-plus',()=>{m.close();projectForm()},'ws-btn main'),
      button('Import backup','upload',()=>{m.close();W.settings('import')}));
    m.body.append(button('Set up a business','sparkles',()=>{m.close();location.hash='#/business/new'}));
    m.body.append(button('Plan from a prompt','sparkles',()=>{m.close();planner()}));
    m.show(projects.length>6?q:null);
  }
  function search(){
    const m=modal('Find items, cards and pages','ws-menu');
    const q=input('','Find a phrase, person or page',200);q.setAttribute('aria-label','Search cards');
    q.type='search';
    const a=api(),rows=BKPassages.index(a),items=BKWorkbench.items(a);
    const box=h('div','ws-list');
    function update(){
      box.replaceChildren();
      let group;
      for(const item of BKWorkbench.filter(items,q.value)){
        const row=button(item.title,BKWorkbench.types[item.type]?.icon||'file-text',()=>{m.close();return BKWorkbench.open(a,item.id)});
        row.append(h('small','ws-caption',BKWorkbench.types[item.type]?.label||'Item'));box.append(row);
      }
      for(const hit of BKPassages.search(a,q.value,rows)){
        if(group!==hit.project){group=hit.project;box.append(h('strong','im-project',hit.projectName||group))}
        const b=button('',null,()=>{m.close();return BKPassages.open(a,hit)},'ws-btn co-item');
        b.append(h('span','co-row',icon(hit.kind==='card'?'square-check':'book-open'),hit.title));
        if(hit.snippet)b.append(h('small','ws-caption',hit.snippet));
        box.append(b);
      }
      if(!box.childElementCount)box.append(h('p','ws-hint','No matches. Try a shorter phrase.'));
    }
    q.oninput=update;q.onkeydown=e=>{if(!e.isComposing&&e.key==='Enter')box.querySelector('button')?.click()};
    m.body.append(q,box);update();m.show(q);
  }
  function api(){
    const source=project?.id;
    function guard(){
      if(!source || source!==project?.id)throw Error('Return to the original project first.');
    }
    async function patch(id,fields){
      guard();
      const old=state.cards.find(c=>c.id===id);
      if(!old)throw Error('Card unavailable.');
      const changed=event({...stage(old,fields.status||old.status),...fields,id},'Updated.');
      await commit({...state,cards:state.cards.map(c=>c===old?changed:c)});
      return state.cards.find(c=>c.id===id);
    }
    async function addCards(items,links=[]){
      guard();
      if(!items.length||items.length>100)throw Error('Add between 1 and 100 cards.');
      const occupied=view.positioned(state.cards).filter(t=>t.status==='idea'||t.canvasPin);
      const origin=view.center();
      const added=items.map((t,i)=>{
        const c=cardOf(t.title,t.status||'upcoming',{color:colors[(i+occupied.length)%4],...t});
        if(c.status==='idea'&&!Number.isFinite(c.x)){
          let slot=0;
          do{
            c.x=origin.x+slot%3*274;c.y=origin.y+Math.floor(slot/3)*196;slot++;
          }while(slot<occupied.length*12+12&&occupied.some(o=>Math.abs(c.x-o.x)<(o.canvasWidth||246)&&Math.abs(c.y-o.y)<(o.canvasHeight||165)));
          occupied.push(c);
        }
        return c;
      });
      await commit({cards:[...state.cards,...added],canvas:{...state.canvas,links:[...state.canvas.links,...links]}});
      return added;
    }
    const context=()=>{guard();return api()};
    return {cardImage,center:()=>view.center(),openCard:id=>{guard();return editor(id)},goto:setMode,
      graph:target=>{guard();return setMode('graph',target)},showNote:path=>{guard();return setMode('wiki',path)},
      showImpact:target=>{guard();return setMode('graph',{...target,impact:true})},
      presentFrames:()=>{guard();if(setMode('canvas'))view.presentFrames()},
      askLinks:ids=>{guard();assistant('connect',ids)},
      pinNote:path=>C.pinNote(context(),path),linkNote:(path,id)=>C.linkNote(context(),path,id),
      taskFromNote:(path,text,start)=>C.taskFromNote(context(),path,text,start),
      async onBoard(id){
        guard();const c=state.cards.find(c=>c.id===id);
        if(!c||!setMode('board'))return;
        if(c.status==='idea'){select([id]);reveal(c)}else BKBoard.locate(api(),id);
      },
      async locate(id){
        guard();const c=state.cards.find(c=>c.id===id);
        if(!c||!setMode('canvas'))return;
        view.preview(null);
        if(c.status!=='idea'&&!c.canvasPin){
          const coords=C.placement(api(),C.paths(c)[0]);
          view.preview(id,coords);previewCard={id,coords};
          pinPreview.hidden=false;statusBar.classList.add('im-preview');
        }
        select([id]);view.reveal(id);
      },
      project,get sample(){return project?.id===source?sample:null},materialize,
      async writeItems(items,expected){
        guard();
        if(updating)throw Error('Wait for the last change to save.');
        updating=true;markSaved();
        try{
          await materialize();guard();
          const savedItems=await W.saveItems(source,items,expected);
          guard();state=W.read(source);
          drawAlternate();
          return savedItems;
        }finally{updating=false;markSaved()}
      },
      async applyBatch(items,expectedItems,additions){
        guard();
        const cards=additions.map(t=>cardOf(t.title,'upcoming',t));
        return commit({...state,cards:[...state.cards,...cards],items,expectedItems});
      },
      options,chooseProject,projectForm,search,
      async businessHome(id){
        guard();
        if(project.id!==id)await openProject(id,true);
        setMode('workbench');
      },
      refreshBusiness(){
        guard();
        project=list().find(p=>p.id===source);
        projectButton.textContent=project.name;
        projectButton.parentNode.title='Switch project · '+project.name;
        document.title=project.name+' · Bengkel';
        drawAlternate();
      },
      exportProject:()=>sample?W.exportSample(sample):W.exportProject(source),
      openProject:id=>openProject(id,true),modal,button,tool,h,field,input,icon,submit,toast,editor,reveal,patch,addCards,
      get cards(){return state?.cards||[]},get canvas(){return state?.canvas||{}},get selected(){return [...selected]},
      commit:next=>{guard();return commit(next)},stage,move,setMode,names,mode,drawAlternate,create:createFromDraft,
      projects:list,read:W.read,research,studio,liveRoom};
  }
  const research=id=>window.BKResearch.open(api(),id);
  const studio=(tab,cardId)=>tab==='replies'?BKReply.open(api(),cardId):window.BKStudio.open(api(),tab,cardId);
  const liveRoom=invite=>window.BKLive.open(api(),invite);
  const notes=()=>window.BKNotes.open(api());
  const map=()=>window.BKNotes.map(api());
  function options(){
    const m=modal('More options',project?'ws-menu ws-options':'ws-menu');
    const menu=h('div','ws-commands');
    let list;
    function group(name){
      list=h('div','ws-list');
      menu.append(h('section','ws-option-group',h('h3','',name),list));
    }
    const option=(title,glyph,action,cls='')=>{
      const b=button(title,glyph,()=>{m.close();return action()},'ws-btn '+cls);
      list.append(b);return b;
    };
    group('Workspace');
    option('Home','arrow-left',()=>{location.hash='#/'});
    option('Inbox','archive',()=>BKInbox.open(api()));
    option('Themes','paintbrush',()=>window.BengkelTheme.open());
    option('Settings','settings',()=>W.settings());
    if(project){
      option('Quick tour','circle-help',()=>boardTour(true));
      group('In this project');
      option('Search cards and pages','search',search).title='Search across cards and Wiki pages';
      option('Add files','paperclip',mode==='workbench'?()=>BKBenchEdit.pick(api()):pickFiles);
      option('Project notes','notebook-pen',notes);
      option('Project map','network',map);
      option('Project memory','clock-3',()=>BKGraph.memory(api()));
      option('Ask AI or copy a brief','sparkles',assistant);
      if(past.length)option('Undo','undo-2',()=>applyHistory(false));
      if(future.length)option('Redo','redo-2',()=>applyHistory(true));
      group('Project tools');
      option('Research library','book-open',()=>research());
      option('Builder studio','layers',()=>studio('builder'));
      option('Final checks','list-checks',()=>F.review(api()));
      option('Review & handoff','send',()=>studio('handoff'));
      option('Portfolio','presentation',()=>studio('portfolio'));
      group('Share and present');
      option('Present cards','presentation',present);
      option('Share cards','share-2',share);
      option('Clean template','copy',()=>F.template(api()));
      group('Create');
      option('New project','folder-plus',()=>projectForm());
      option('Plan a project','sparkles',()=>planner());
      option('Set up a business','sparkles',()=>{location.hash='#/business/new'});
      group('Manage project');
      option('Rename project','pencil',()=>projectForm(true));
      option('Download backup','download',()=>sample?W.exportSample(sample):W.exportProject(project.id));
    }
    option('Import backup','upload',()=>W.settings('import'));
    if(project&&!sample)option(data.store.backend.kind==='folder'?'Hide project':'Delete project','trash-2',removeProject,'danger');
    const themes=h('select','ws-input ws-scheme');
    for(const [val,name] of [['system','System'],['dark','Dark'],['light','Light']])themes.add(new Option(name,val,false,window.BengkelTheme.get()===val));
    themes.onchange=()=>window.BengkelTheme.set(themes.value);
    const settings=h('div','ws-option-settings',field('Appearance',themes),h('p','ws-hint',sample?'Edit a card to save the sample, or start a new project.':
      project?W.backupStatus(project.id):'Download a backup before clearing site data or switching devices.'));
    m.body.append(menu,settings);
    if(!project)return m.show();

    // Keep the filter outside the scroll area so it stays in reach on small screens.
    const query=input('','Filter actions',100);
    query.type='search';query.setAttribute('aria-label','Filter actions');
    m.d.insertBefore(h('label','ws-option-filter',icon('search'),query),m.body);
    const empty=h('p','ws-hint');empty.setAttribute('role','status');
    m.body.prepend(empty);
    query.oninput=()=>{
      const terms=query.value.trim().toLowerCase().split(/\s+/);
      let count=0;
      for(const section of menu.children){
        const rows=section.querySelectorAll('button');
        let matches=0;
        for(const row of rows){
          const text=row.textContent.toLowerCase();
          row.hidden=!terms.every(term=>text.includes(term));
          if(!row.hidden)matches++;
        }
        section.hidden=!matches;
        count+=matches;
      }
      settings.hidden=!!query.value.trim()&&!terms.every(term=>settings.textContent.toLowerCase().includes(term));
      empty.textContent=(count||!settings.hidden)?'':'No matching actions. Try another word.';
      m.body.scrollTop=0;
    };
    m.d.addEventListener('keydown',e=>{
      if(e.isComposing||!['ArrowDown','ArrowUp'].includes(e.key))return;
      if(e.target!==query&&!menu.contains(e.target))return;
      e.preventDefault();
      const rows=[query,...menu.querySelectorAll('button:not([hidden])')];
      const step=e.key==='ArrowDown'?1:-1;
      rows[(rows.indexOf(e.target)+step+rows.length)%rows.length].focus();
    });
    m.show(matchMedia('(pointer:fine)').matches?query:null);
  }
  async function createFromDraft({name,brief='',cards,budget,coverage}){
    if(!Array.isArray(cards)||cards.length>100)throw Error('Please choose 100 cards or fewer.');
    const ids=cards.map(()=>crypto.randomUUID());
    const draft=cards.map((t,i)=>{
      const status=Object.hasOwn(names,t.status)?t.status:'upcoming';
      const title=label(t.title).trim().slice(0,200);
      if(!title)throw Error('Every card needs a title.');
      const checklist=Array.isArray(t.checklist)?t.checklist.map(c=>({text:label(c.text).slice(0,250),done:!!c.done})):[];
      return {id:ids[i],...F.fromDraft(t,ids,i),title,status,detail:label(t.detail).slice(0,8000),tag:label(t.tag).slice(0,35),
        assignee:label(t.assignee).slice(0,60),due:/^\d{4}-\d\d-\d\d$/.test(t.due)?t.due:'',checklist,
        color:colors.includes(t.color)?t.color:colors[i%4],createdAt:now(),events:[{at:now(),text:'Created.'}]};
    });
    const canvas=Number.isInteger(budget)&&budget>=1&&budget<=1440?{dailyMinutes:budget}:{};
    if(Array.isArray(coverage))canvas.coverage=coverage;
    const p=await W.createFromDraft(name,{cards:draft,brief:label(brief).slice(0,8000),canvas});
    BKHome.clearDraft();await openProject(p.id);
  }
  function planner(prompt='',file){
    window.BKPlanner.open({...api(),prompt,file,settings:W.settings,create:createFromDraft});
  }
  function share(){return window.BKShare.open({...api(),cards:state.cards,selected:[...selected]})}
  function present(){X.present({...api(),cards:state.cards,selected,names,cleanImage})}
  function closeTour(){
    const tour=root.querySelector('.ws-tour');
    if(!tour)return;
    if(tour.contains(document.activeElement))tabs.querySelector('[data-mode=board]').focus({preventScroll:true});
    tour.remove();
  }
  function boardTour(replay){
    const key='bengkel.boardTour';
    try{if(!replay&&localStorage.getItem(key))return}catch{}
    if(mode!=='board'&&!setMode('board'))return;
    closeTour();

    const action=name=>h('strong','',name);
    const steps=[
      ['Start with a sticky note',['Choose ',action('New idea'),sample
        ? '. Your first edit saves this sample board in your browser.'
        : ' to add a thought to the board. Open any note to edit it.']],
      ['Turn a note into a task',['Choose ',action('Make task'),' on a note. ',sample
        ? ['Use ',action('Start'),' and ',action('Finish'),' to move the card.']
        : 'Move the card between columns as you work.']],
      ['Switch views',['Arrange cards on ',action('Canvas'),', write notes in ',action('Wiki'),' and see connections in ',action('Graph'),'.']]
    ];
    let step=0;
    const count=h('span','ws-tour-count');
    const progress=h('div','ws-tour-progress',steps.map(()=>h('span')));
    progress.setAttribute('aria-hidden','true');
    const title=h('h2'),detail=h('p');
    const label=h('div','ws-tour-label','Quick tour',count,progress);
    const copy=h('div','ws-tour-copy',label,h('div','',title,detail));
    copy.id='ws-tour-copy';
    copy.setAttribute('aria-live','polite');
    copy.setAttribute('aria-atomic','true');
    const skip=button('Skip tour',null,closeTour);
    const back=button('Back',null,()=>show(step-1));
    const next=button('',null,()=>step===steps.length-1?closeTour():show(step+1),'ws-btn main');
    next.setAttribute('aria-describedby',copy.id);
    const tour=h('section','ws-tour',copy,h('div','ws-tour-actions',skip,back,next));
    tour.setAttribute('aria-label','Quick tour');
    function show(index){
      step=index;
      tour.dataset.step=step+1;
      count.textContent=(step+1)+' of '+steps.length;
      const [heading,body]=steps[step];
      title.textContent=heading;
      detail.replaceChildren(...body.flat());
      Array.from(progress.children).forEach((part,i)=>part.classList.toggle('filled',i<=step));
      const last=step===steps.length-1;
      skip.hidden=last;
      next.replaceChildren(last?'Done':'Next',icon(last?'check':'arrow-right'));
      if(step===0&&document.activeElement===back)next.focus({preventScroll:true});
      back.hidden=step===0;
    }
    show(0);
    root.querySelector('#workspace').prepend(tour);
    // A visit to another view also ends the tour. Never save a sample just to record a visit.
    try{localStorage.setItem(key,'seen')}catch{}
    if(replay){window.scrollTo(0,0);next.focus({preventScroll:true})}
  }
  function intro(){
    const prompt=h('textarea','ex-one');prompt.rows=1;prompt.maxLength=100000;
    prompt.placeholder='Plan a new project…';
    const file=h('input');file.type='file';file.hidden=true;file.accept='.txt,.pdf,.docx,.csv,.md,.jpg,.jpeg,.png,.webp';
    file.onchange=()=>{const f=file.files[0];file.value='';if(f)planner('',f)};
    prompt.ondragover=e=>{if(e.dataTransfer.types.includes('Files')){e.preventDefault();e.stopPropagation()}};
    prompt.ondrop=e=>{
      if(!e.dataTransfer.files.length)return;
      e.preventDefault();e.stopPropagation();
      dropActive=false;prompt.closest('main')?.classList.remove('ex-drop');
      if(e.dataTransfer.files.length!==1)return toast('Choose one brief at a time.',true);
      planner('',e.dataTransfer.files[0]);
    };
    prompt.setAttribute('aria-label','Describe your project');
    prompt.oninput=()=>{prompt.style.height='auto';prompt.style.height=Math.min(140,prompt.scrollHeight)+'px'};
    const start=button('Start planning','arrow-right',()=>planner(prompt.value.trim()),'ws-btn main');
    start.append(start.firstChild);start.setAttribute('aria-label','Start planning');
    prompt.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing&&!e.shiftKey){e.preventDefault();start.click()}};
    const blank=button('Start blank','plus',()=>projectForm(),'ws-btn ws-start');
    const hide=tool('Hide project prompt','x',()=>{promptBar.remove();root.classList.remove('has-preview')});
    return h('section','ex-intro',
      h('div','ex-jump',h('h1','','Sample board'),blank,hide),
      h('div','ex-entry',tool('Upload brief','file-up',()=>file.click()),file,prompt,start));
  }
  function drawAlternate(target){
    if(!alternate||alternate.hidden)return;
    alternate.dataset.surface=mode;
    alternate.disposeGraph?.();delete alternate.disposeGraph;
    if(mode==='workbench')return BKWorkbench.render(api(),alternate);
    if(mode==='graph')return BKGraph.render(api(),alternate,target);
    if(mode==='wiki'){
      BKNotes.wiki(api(),alternate,target);
      remember();
      return;
    }
    F.render(api(),alternate);
  }
  function leaveSurface(){
    if(alternate?.leaveWiki&&!alternate.leaveWiki())return false;
    alternate?.disposeGraph?.();
    if(alternate){delete alternate.disposeGraph;delete alternate.graphState;delete alternate.wikiPath}
    return true;
  }
  const placeKey=(id,tab)=>JSON.stringify([id,tab]);
  const scrollers=['.bd-scroll','.bd-table','.bd-grid','.wk-editor','.wk-paper','.wk-rail','.wk-side','.co-inspector','.co-results'];
  function currentPlace(){
    if(!project||!view)return;
    const pos={project:project.id,mode,top:window.scrollY,selected:[...selected],scroll:[]};
    if(mode==='board'){
      pos.board=BKBoard.getState(board);
      const row=document.activeElement?.closest?.('[data-item],[data-task-id]');
      pos.row=row?.dataset.item||row?.dataset.taskId;
    }
    if(mode==='wiki')pos.path=alternate.wikiPath;
    if(mode==='canvas')pos.camera=view.getCamera?.();
    if(mode==='graph')pos.graph={...alternate.graphState,camera:alternate.graphCamera?.()};
    for(const selector of scrollers){
      const node=root.querySelector(selector);
      if(node&&(node.scrollTop||node.scrollLeft))pos.scroll.push([selector,node.scrollLeft,node.scrollTop]);
    }
    return pos;
  }
  function rememberPlace(pos){
    if(!pos)return;
    places.set(placeKey(pos.project,pos.mode),pos);
    if(!returning){
      trail.push(pos);
      if(trail.length>24)trail.shift();
    }
  }
  function showBack(){
    const prev=trail.at(-1);
    if(!backButton)return;
    backButton.hidden=!prev;
    backButton.title=prev?'Back to '+prev.mode+(prev.project===project.id?'':' · '+prev.project):'Previous view';
    backButton.setAttribute('aria-label',backButton.title);
  }
  async function goBack(){
    if(!trail.length||returning)return;
    const prev=trail.pop();
    returning=true;
    try{
      if(prev.project!==project.id)await openProject(prev.project,true);
      if(!setMode(prev.mode,undefined,prev))trail.push(prev);
    }catch(e){trail.push(prev);throw e}
    finally{returning=false;showBack()}
  }
  function setMode(next,target,restore){
    const switching=next!==mode;
    // Opening a linked project mounts Board before opening the destination.
    // That intermediate render isn't a stop on the user's return route.
    const pos=!linkedLanding&&(switching||target&&mode==='graph')?currentPlace():null;
    linkedLanding=null;
    if(switching&&!leaveSurface())return false;
    if(switching)closeTour();
    rememberPlace(pos);
    const prior=restore||(!target&&switching&&places.get(placeKey(project.id,next)));
    mode=next;
    showBack();
    if(mode==='graph'&&prior?.graph)alternate.graphState={...prior.graph};
    if(mode==='wiki'&&prior?.path)target=prior.path;
    if(sample)history.replaceState(null,'','#/'+next);
    else remember();
    root.classList.toggle('on-bench',mode==='workbench');
    const listMode=['today','timeline','wiki','graph','workbench'].includes(mode);
    if(promptBar)promptBar.hidden=mode!=='board';
    strip.hidden=mode!=='board';
    for(const b of tabs.querySelectorAll('[data-mode]'))b.setAttribute('aria-pressed',String(b.dataset.mode===mode));
    if(mode!=='canvas')view.setFree(false);
    root.querySelector('.ws-ideas').hidden=board.hidden=listMode;
    alternate.hidden=!listMode;
    paintBoard();
    if(mode==='canvas')view.setFree(true);
    if(listMode){select([]);drawAlternate(target)}
    else {alternate.replaceChildren();view.update(snapshot())}
    if(prior?.board&&restore)BKBoard.setState(board,prior.board);
    if(prior?.row){
      const row=[...board.querySelectorAll('[data-item],[data-task-id]')].find(el=>(el.dataset.item||el.dataset.taskId)===prior.row);
      (row?.querySelector('.ws-title')||row)?.focus({preventScroll:true});
    }
    if(prior?.camera)view.setCamera?.(prior.camera);
    if(prior?.selected?.length)select(prior.selected.filter(id=>state.cards.some(c=>c.id===id)));
    for(const [selector,x,y] of prior?.scroll||[])root.querySelector(selector)?.scrollTo(x,y);
    window.scrollTo(0,prior?.top||0);
    return true;
  }
  async function createShape(shape, bounds){
    const spec=window.BKIdeas.figures[shape];
    const item=cardOf(spec.label,'idea',{shape,color:spec.color, ...bounds});
    await commit({...state,cards:[...state.cards,item]});
    return item.id;
  }
  function pickFiles(kind){
    const source=project?.id;
    const el=h('input');el.type='file';el.multiple=true;
    el.accept=kind==='image'?'image/png,image/jpeg,image/webp':X.accept;
    el.onchange=()=>{
      if(source!==project?.id)return toast('Return to the original project to add these files.');
      receive([...el.files],'').catch(report);
    };
    el.click();
  }
  async function receive(files,text,coords){
    const previous=state;
    if(files.length>10)throw Error('Please add up to 10 files at a time.');
    if(!files.length&&!text.trim())return;
    const batch=[];
    if(files.length){
      if(files.reduce((sum,file)=>sum+(/^image\//.test(file.type)?0:file.size),0)>6*1024*1024)throw Error('Add fewer files. This batch exceeds 6 MB.');
      for(const file of files){
        const item=await X.read(file,cardImage);
        batch.push({title:file.name.slice(0,200)||'Image',...item});
      }
    }else{
      const source=text.trim(),url=X.link(source);
      if(source.length>8000)throw Error('Paste up to 8,000 characters at once.');
      if(url)batch.push({title:url.hostname.replace(/^www\./i,''),url:url.href,detail:url.href});
      else if(source.split('\n').length>=3){
        const m=modal('Add pasted text');
        m.body.append(h('p','ws-hint','Keep this text together or turn it into a new project.'),
          button('Plan a project','sparkles',()=>{m.close();planner(source)},'ws-btn main'),
          button('Add as one idea','sticky-note',async()=>{await keepText(source);m.close()},'ws-btn outline'));
        m.show();return;
      }else return keepText(source);
    }
    function keepText(source){
      batch.length=0;
      const title=source.split('\n')[0].slice(0,160);
      batch.push({title,detail:title===source?'':source});return save();
    }
    async function save(){
      if(state!==previous)throw Error('The board changed. Try adding this again.');
      if(!alternate.hidden&&!setMode('board'))return;
      const large=view.isFree()&&batch.some(c=>c.image);
      const pos=coords||view.center(large?268:202,large?220:110);
      const added=batch.map(({title,...fields},i)=>cardOf(title,'idea',{...fields,color:colors[(i+state.cards.length)%4],
        x:pos.x+(i%3)*(large?294:235),y:pos.y+Math.floor(i/3)*(large?248:220)}));
      await commit({...state,cards:state.cards.concat(added)});
      if(!coords||!view.isFree())reveal(added[0]);
      toast(added.length===1?'Added to Ideas':added.length+' ideas added');
    }
    await save();
  }
  function attachInput(content){
    const acceptable=e=>[...e.dataTransfer.types].some(k=>['Files','text/plain','text/uri-list'].includes(k));
    const reset=()=>{content.classList.remove('ex-drop');dropActive=false};
    content.ondragover=e=>{
      if(!acceptable(e))return;
      e.preventDefault();e.dataTransfer.dropEffect='copy';content.classList.add('ex-drop');dropActive=true;
    };
    content.ondragleave=e=>{if(dropActive&&!content.contains(e.relatedTarget))reset()};
    content.ondrop=e=>{
      e.preventDefault();reset();
      const dt=e.dataTransfer,source=dt.getData('text/uri-list').split('\n').find(v=>v&&!v.startsWith('#'))||dt.getData('text/plain');
      if(mode==='workbench'&&dt.files.length){BKBenchEdit.upload(api(),[...dt.files]).catch(report);return}
      const point=e.target.closest('[data-ideas-drop]')&&!e.target.closest('.bki-list,.ws-board')?view.point(e.clientX,e.clientY):null;
      receive([...dt.files],source,point).catch(report);
    };
  }
  document.addEventListener('paste',e=>{
    if(!project||!e.clipboardData||document.querySelector('dialog[open]')||e.target.closest('input,textarea,select,[contenteditable]'))return;
    const dt=e.clipboardData,source=dt.getData('text/plain');
    if(dt.files.length||source.trim()){e.preventDefault();receive([...dt.files],source).catch(report)}
  });

  function render(){
    dismissHome();
    root.classList.remove('on-bench');
    mode='board';view?.destroy();view=null;selected=[];past=[];future=[];drag=null;
    const logo=h('img','bk-mark');logo.src='icon.svg';logo.alt='';logo.width=32;logo.height=32;
    const brand=h('a','ws-brand',logo,h('span','bk-wordmark','Bengkel'));brand.href='#/';brand.title='Home';brand.setAttribute('aria-label','Bengkel home');
    const more=tool('More options','ellipsis',options);more.classList.add('ws-more');
    const header=h('header','ws-top',brand);
    backButton=tool('Previous view','arrow-left',goBack);backButton.classList.add('im-back');
    header.prepend(backButton);showBack();
    const content=h('main','ws-work');content.id='workspace';
    live=h('div','ws-toast');live.hidden=true;live.setAttribute('role','status');
    root.removeAttribute('aria-busy');root.replaceChildren(header,content,live);
    document.title=(project?project.name+' · ':'')+'Bengkel';
    if(!project){
      header.append(h('div','ws-spacer'),more);
      content.append(h('section','ws-error-page',h('h1',null,'Start your first project'),
        button('New project','folder-plus',()=>projectForm(),'ws-btn main'),button('Import backup','upload',()=>W.settings('import'))));return;
    }
    projectButton=h('span','ws-project-name',project.name);
    const projects=button('',null,chooseProject,'ws-btn ws-project');
    projects.append(projectButton,icon('chevron-down'));projects.title='Switch project · '+project.name;projects.setAttribute('aria-haspopup','dialog');
    saved=h('span','ws-saved');markSaved();
    root.classList.toggle('has-preview',!!sample);
    undo=tool('Undo','undo-2',()=>applyHistory(false));undo.classList.add('ws-undo');
    const find=tool('Search cards and pages','search',search);find.classList.add('ws-find');
    const memo=button('Notes','notebook-pen',notes,'ws-btn ws-notes-btn');
    aiButton=button('Ask AI','sparkles',assistant,'ws-btn ws-ai');aiButton.setAttribute('aria-label','Ask AI');
    const add=button('New idea','plus',()=>{if(alternate.hidden||setMode('board'))editor(null,'idea')},'ws-btn main ws-new');
    const send=button('Share','share-2',share,'ws-btn outline ex-share');send.setAttribute('aria-label','Share');
    const upload=tool('Add files','paperclip',pickFiles);upload.classList.add('ex-upload');
    header.append(h('span','ws-divider','/'),projects,saved,h('div','ws-spacer'),find,memo,aiButton,undo,upload,send,add,more);
    tabs=h('nav','ex-tabs');tabs.setAttribute('aria-label','Project views');
    for(const [key,text,glyph] of [['workbench','Workbench','panels-top-left'],['board','Board','columns-3'],['canvas','Canvas','shapes'],['wiki','Wiki','book-open'],['graph','Graph','network'],['today','Today','calendar-check-2'],['timeline','Timeline','calendar-range']]){
      const b=button(text,glyph,()=>{
        if(key==='workbench'&&!sample){
          const owner=W.business(project.id);
          if(owner&&owner.id!==project.id)return api().businessHome(owner.id);
        }
        setMode(key);
      });
      b.dataset.mode=key;b.title=text;b.setAttribute('aria-label',text);b.setAttribute('aria-pressed',String(key===mode));tabs.append(b);
    }
    const presentBtn=tool('Present cards','presentation',present);
    presentBtn.classList.add('ex-play');
    tabs.append(presentBtn);
    header.insertBefore(button('New item','plus',()=>BKWorkbench.create(api()),'ws-btn main bw-new'),more);
    header.insertBefore(tabs,find);header.insertBefore(h('div','ws-spacer ex-space'),find);
    promptBar=sample?intro():null;
    if(promptBar)content.append(promptBar);
    strip=h('nav','fn-tools');strip.setAttribute('aria-label','Project tools');content.append(strip);
    statusBar=h('div','ws-selection',h('span'),button('Ask AI','sparkles',assistant,'ws-btn main'),tool('Clear selection','x',()=>select([])));
    const context=h('select','ex-context');
    context.setAttribute('aria-label','Actions for selection');
    for(const [v,name] of [['','Actions…'],['group','Group ideas'],['split','Break down'],['gaps','Find gaps'],['summarize','Summarise'],['draft','Write a draft'],['present','Present'],['share','Share']])context.add(new Option(name,v));
    context.onchange=()=>{const v=context.value;context.value='';if(v==='share')share();else if(v==='present')present();else if(v)assistant(v)};
    statusBar.insertBefore(context,statusBar.children[1]);statusBar.hidden=true;
    pinPreview=button('Pin to canvas','pin',async()=>{
      if(!previewCard)return;
      const {id,coords}=previewCard;
      pinPreview.disabled=true;
      try{await api().patch(id,{canvasPin:true,...coords});view.preview(null);view.reveal(id);toast('Pinned to canvas.')}
      finally{pinPreview.disabled=false}
    },'ws-btn outline');
    pinPreview.hidden=true;statusBar.insertBefore(pinPreview,context);
    ideas=h('section','ws-ideas');ideas.setAttribute('aria-label','Ideas');
    board=h('div','ws-board');content.append(ideas,board);root.append(statusBar);
    view=window.BKIdeas.mount(ideas,{
      previewEnded:()=>{previewCard=null;pinPreview.hidden=true;statusBar.classList.remove('im-preview')},
      link:(x,y)=>C.link(api(),x,y),unlink:(x,y,k)=>C.unlink(api(),x,y,k),
      workspace:api,openNote:path=>api().showNote(path),noteText:path=>C.noteText(api(),path),pinNote:()=>api().pinNote(),
      edit:id=>editor(id), create:coords=>editor(null,'idea',coords), createShape, pickFiles,
      download:X.download, move, commit, select:pick, icon,research:()=>research(),
      rememberView:v=>{if(!sample)try{localStorage.setItem('bengkel.camera.'+project.id,JSON.stringify(v))}catch{}},
      readView:()=>{if(!sample)try{return JSON.parse(localStorage.getItem('bengkel.camera.'+project.id))}catch{}},
    });
    alternate=h('section','ex-alt');alternate.hidden=true;content.append(alternate);
    paint();attachSorting();attachInput(content);
  }
  async function openProject(id,linked=false){
    if(updating)throw new Error('Wait for the last change to save.');
    if(linked&&project?.id===id)return api();
    if(sample&&id===sample.project.id)return api();
    const p=list().find(p=>p.id===id);
    if(!p)throw new Error('Project unavailable. Check your storage in Settings.');
    const pos=linked?currentPlace():null;
    if(!leaveSurface())throw Error('Wiki changes kept. Save before switching.');
    if(linked)rememberPlace(pos);else{trail.length=0;places.clear()}
    state=W.read(id);
    // Preserve Home on Back for actions within Home. An incoming tour already has a history entry.
    if(homeView&&location.hash!=='#/tour'&&!/^#\/(p|t|n)\//.test(location.hash))history.pushState(null,'','#/p/'+encodeURIComponent(id));
    sample=null;project=p;mode='board';remember();render();window.scrollTo(0,0);
    linkedLanding=linked?p:null;
    if(linked)setTimeout(()=>{if(linkedLanding===p)linkedLanding=null},0);
    return api();
  }
  function dismissHome(){
    if(!homeView)return;
    homeView.destroy();homeView=null;root.classList.remove('bh');
  }
  async function resume(id){
    const {mode:tab,path}=BKHome.last(id);
    await openProject(id);
    if(tab!=='board')setMode(tab,path);
    return api();
  }
  async function updateHome(p,before,next,undo=false){
    if(!homeView||updating)throw Error('Wait for the last change to save.');
    updating=true;
    const context={...api(),project:p,cards:before.cards,canvas:before.canvas};
    try{
      const edit=undo?BKReply.restore(before,next):await prepareEdit(context,before,next);
      await W.save(p.id,BKPassages.refresh(context,edit),before.cards);
    }finally{updating=false}
  }
  function showHome(page='home',missing=false,refresh=null){
    if(updating)throw Error('Wait for the last change to save.');
    if(project&&view){
      const pos=currentPlace();
      if(!leaveSurface()){remember();return}
      if(pos)places.set(placeKey(project.id,pos.mode),pos);
    }
    dismissHome();
    view?.destroy();view=null;sample=project=state=null;alternate=null;
    selected=[];past=[];future=[];trail.length=0;linkedLanding=null;mode='board';
    root.classList.remove('has-preview','on-bench');root.classList.add('bh');root.removeAttribute('aria-busy');
    live=h('div','ws-toast');live.hidden=true;live.setAttribute('role','status');
    const context={...api(),planner,blank:()=>projectForm(),resume,stage,updateHome,search,
      inboxChanged:()=>homeView?.count(),settings:W.settings};
    root.replaceChildren(live);
    homeView=page==='business'?BKBusiness.mount(root,context,draft=>createBusiness(draft,refresh),refresh):
      BKHome.mount(root,context,page,missing);
    window.scrollTo(0,0);
  }
  async function visitBusiness(id){
    dismissHome();
    await openProject(id);
    linkedLanding=project;
    setMode('workbench');
  }
  async function createBusiness(draft,refresh){
    if(updating)throw Error('Wait for the previous save to finish.');
    const screen=homeView;
    updating=true;
    let business;
    try{
      business=refresh?await W.refineBusiness(draft,refresh.owner,refresh.items):await W.createBusiness(draft);
    }finally{updating=false}
    if(homeView!==screen)return;
    await visitBusiness(business.id);
    toast(refresh?'Workbench updated. Your existing tools and projects are unchanged.':'Your workbench is ready.');
  }
  async function route(force=false){
    if(updating){remember();return}
    if(mode==='wiki'&&!leaveSurface()){remember();return}
    if(location.hash.startsWith('#/share/')||location.hash.startsWith('#/request/')||location.hash.startsWith('#/frame/')){
      const source=location.hash;
      dismissHome();alternate?.disposeGraph?.();alternate=null;places.clear();trail.length=0;past=[];future=[];
      view?.destroy();view=null;sample=project=state=null;mode='board';selected=[];root.classList.remove('has-preview','on-bench');
      root.removeAttribute('aria-busy');root.replaceChildren();
      if(source.startsWith('#/request/'))return BKReply.guest(source,api());
      if(source.startsWith('#/frame/'))return BKFrames.guest(source,api());
      await window.BKShare.view(source,{...api(),back:()=>{location.hash='#/'},create:createFromDraft});
      return;
    }
    const parts=location.hash.slice(2).split('/').map(v=>{try{return decodeURIComponent(v)}catch{return ''}});
    const [kind,id]=parts;
    // A bare app URL opens Board. The logo and guest exits explicitly request Home (#/).
    const entry=!location.hash;
    if(!entry&&['','home','projects','new','inbox','settings'].includes(kind)){
      showHome(['projects','new'].includes(kind)?kind:'home');
      if(kind==='inbox')await BKInbox.open({...api(),inboxChanged:()=>homeView?.count()});
      if(kind==='settings')W.settings();
      return;
    }
    const projects=list();
    if(kind==='business'){
      if(id==='refresh'){
        const target=parts[2],owner=projects.some(p=>p.id===target)&&W.business(target);
        if(!target||owner?.id!==target)return showHome('home',true);
        return showHome('business',false,{owner,items:W.items(target)});
      }
      if(id!=='new'&&id!=='demo'&&!BKInterview.hasDraft()){
        const recentId=getRecent();
        const current=projects.some(p=>p.id===recentId)&&W.business(recentId);
        const last=current||projects.map(p=>W.business(p.id)).find(Boolean);
        if(last)return visitBusiness(last.id);
      }
      return showHome('business');
    }
    let wanted=(kind==='n'||kind==='p')?id:kind==='t'?data.benches().find(p=>p.tasks.some(t=>t.id===id))?.id:null;
    if(['p','t','n'].includes(kind)&&!projects.some(p=>p.id===wanted)){
      showHome('home',true);return;
    }
    const match=projects.find(p=>p.id===wanted)||projects.find(p=>p.id===getRecent())||projects[0];
    if(!force&&project&&kind==='p'&&id===project.id&&parts.length===2&&mode==='board')return;
    if(match){
      if(force||match.id!==project?.id||sample){sample=null;await openProject(match.id)}
    }else if(window.BengkelHost.canSample()){
      if(!sample||force){
        const source=location.hash, preview=await W.previewSample();
        if(source!==location.hash)return;
        sample=preview;project=sample.project;state={cards:sample.cards,canvas:sample.canvas};render();
      }
    }else {sample=project=state=null;render();return}
    if(force&&(kind==='workbench'||(kind==='p'&&parts[2]==='workbench')))linkedLanding=project;
    if(entry||kind==='tour'){
      setMode('board');
      boardTour(kind==='tour');
    }
    else if(kind==='today'||kind==='timeline'||kind==='graph'||kind==='wiki')setMode(kind);
    else if(kind==='canvas'||kind==='workbench')setMode(kind);
    else if(kind==='p'&&['canvas','today','timeline','wiki','graph','workbench'].includes(parts[2]))setMode(parts[2],parts[2]==='wiki'?parts[3]:undefined);
    else if(kind==='plan'){
      const key=new Map([['assignment','Assignment'],['hackathon','Hackathon'],['startup','Startup launch']]).get(id);
      planner(window.BKPlanner.examples[key]||'');
    }
    else if(kind==='live'&&id){history.replaceState(null,'',location.pathname);liveRoom(id)}
    else if(kind==='board'||(kind==='p'&&!parts[2]))setMode('board');
    else if(kind==='map')await map();
    else if(kind==='p'&&parts[2]==='brain')notes();
    else if(kind==='t')editor(id);
    else if(kind==='n'&&wanted===project.id&&parts[2])window.BKNotes.open(api(),parts.slice(2).join('/'));
  }
  W.ready.then(async()=>{
    await route(true);
    window.addEventListener('hashchange',e=>{
      if(!e.newURL)return; // Settings dispatches a synthetic event even when the route is unchanged.
      if(!document.querySelector('dialog[open]'))route().catch(report);
    });
    // Keep the quick scheme selector in sync with the shared picker and other tabs.
    window.addEventListener('bengkel-themechange',()=>{
      for(const el of document.querySelectorAll('select.ws-scheme'))el.value=window.BengkelTheme.get();
    });
    window.addEventListener('bengkel:refresh',()=>{
      const d=document.querySelector('.ws-modal[open]');
      if(d){d.addEventListener('close',()=>route(true).catch(report),{once:true});return}
      route(true).catch(report);
    });
    document.addEventListener('keydown',e=>{
      if(homeView&&!document.querySelector('dialog[open]')&&(e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'){
        e.preventDefault();homeView.search();return;
      }
      if(!project||e.defaultPrevented||document.querySelector('dialog[open]')||e.target.closest('input,textarea,select,[contenteditable]'))return;
      if(e.key==='Escape'){
        if(root.querySelector('.ws-tour'))closeTour();
        else select([]);
      }
      if(!e.metaKey&&!e.ctrlKey)return;
      if(e.key.toLowerCase()==='k'){e.preventDefault();search()}
      if(e.key.toLowerCase()==='z'){e.preventDefault();Promise.resolve(applyHistory(e.shiftKey)).catch(report)}
    });
  }).catch(e=>fail(e.message));
})();
