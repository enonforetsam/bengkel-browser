'use strict';
window.BKMemory=(()=>{
  const W=BKWorkspace,C=BKMemoryCore;
  const count=(n,label)=>n+' '+label+(n===1?'':'s');
  function strip(a,owner,items,input){
    const {h,icon,button}=a;
    const {state,proposals}=C.snapshot(a,owner,items);
    const n=proposals.length;
    const subtitle=!state.enabled?'Suggestions paused':n?proposals[0].source:
      state.notes.length?count(state.notes.length,'saved note')+' · No new suggestions':'Save what changes. Get suggestions as you work.';
    const summary=button('',null,()=>open(a,owner.id),'ws-btn bm-summary');
    summary.setAttribute('aria-label','Business memory');
    summary.append(h('span','bm-mark',icon('notebook-pen')),h('span','bm-label',
      h('strong','','Business memory'),h('small','',subtitle)));
    const add=button('Remember','plus',()=>open(a,owner.id,'add',input.value));
    const review=button(n?count(n,'suggestion'):'Open memory',n?'sparkles':null,()=>open(a,owner.id),'ws-btn bm-link');
    review.append(icon('chevron-right'));
    return h('section','bm-strip'+(n?' has-ideas':''),summary,h('div','bm-op',add,review));
  }
  function open(a,ownerId,start,initial=''){
    const {h,button,icon,tool,field}=a,m=a.modal('Business memory','bm-dialog');
    const bar=h('nav','bm-bar');bar.setAttribute('aria-label','Business memory sections');
    const content=h('div','bm-content');
    const feedback=h('div','bm-feedback');feedback.setAttribute('role','status');
    const box=h('div','bm-pane',bar,feedback,content);
    let snap,tab,writing=false,ai=[],asking=null;
    function load(){
      const owner=W.business(ownerId);
      if(!owner||owner.id!==ownerId)throw Error('Open this business again to continue.');
      snap=C.snapshot(a,owner,W.items(owner.id));
    }
    load();
    const buttons=[['ideas','Suggestions','sparkles'],['notes','Notes','notebook-pen'],['history','History','clock-3'],['settings','Settings','settings']];
    const hint=text=>h('p','bm-hint',text);
    const row=(...nodes)=>h('div','bm-row',...nodes);
    const empty=(glyph,title,copy)=>h('div','bm-empty',h('span','bm-mark',icon(glyph)),h('h3','',title),hint(copy));
    const noteButton=()=>button('Add note','plus',()=>editNote(),'ws-btn outline');
    const askButton=()=>button('Ask AI','sparkles',askAI,'ws-btn main');
    m.body.append(box);
    m.d.addEventListener('cancel',e=>{if(writing){e.preventDefault();e.stopImmediatePropagation()}},true);
    m.d.addEventListener('close',()=>asking?.abort());
    function draw(key=tab,msg=''){
      tab=key;feedback.textContent=msg;m.error.textContent='';
      bar.replaceChildren();content.replaceChildren();m.footer.replaceChildren();
      for(const [id,label,glyph] of buttons){
        const b=button(label,glyph,()=>draw(id));
        b.setAttribute('aria-pressed',String(id===key));bar.append(b);
      }
      const {state,owner}=snap;
      const footer=h('div','bm-actions',noteButton(),state.enabled&&askButton());
      m.footer.append(h('span','bm-owner',icon('lock-keyhole'),owner.name),footer);
      if(key==='ideas')ideas();
      if(key==='notes')notes();
      if(key==='history')history();
      if(key==='settings')settings();
      m.body.scrollTop=0;
    }
    async function write(fn,key,message){
      if(writing)return;
      writing=true;m.d.inert=true;m.error.textContent='';
      try{
        const result=await fn();
        if(!m.d.open)return;
        load();a.drawAlternate();
        if(!snap.state.enabled)ai=[];
        draw(key,typeof result==='string'?result:message);
        m.d.inert=false;
        bar.querySelector('[aria-pressed=true]')?.focus({preventScroll:true});
      }catch(e){m.error.textContent=e.message}
      finally{writing=false;m.d.inert=false}
    }
    const save=(state,tab,message)=>write(()=>W.saveMemory(ownerId,state,snap.state),tab,message);

    function editNote(note,preload=''){
      const e=a.modal(note?'Edit note':'Remember a business detail','bm-edit');
      const input=h('textarea','ws-input');input.rows=4;input.maxLength=500;
      input.value=note?.text||preload.slice(0,500);
      input.placeholder='We now sell wholesale to cafés through Shopee. Our minimum order is 12 boxes.';
      let source=note?.source||'Owner note';
      const example=button('Try wholesale example',null,()=>{input.value=input.placeholder;input.focus()});
      e.body.append(hint('Save a fact or decision for '+snap.owner.name+'. Keep customer details out of shared notes.'),
        field('Business detail',input));
      if(!note){
        const file=h('input');file.type='file';file.accept='.md,.markdown,.txt';file.hidden=true;
        const paste=button('Open Markdown','file-text',()=>file.click());
        file.onchange=async()=>{
          const f=file.files?.[0];if(!f)return;
          if(f.size>128*1024){e.error.textContent='Choose a text file under 128 KB.';return}
          try{
            input.value=C.clean(await f.text()).slice(0,500);source='Markdown import';
            input.focus();e.error.textContent='Review the first 500 characters before saving.';
          }catch{e.error.textContent='Could not read that note.'}
        };
        e.body.append(row(example,paste,file));
      }
      if(preload.length>500)e.body.append(hint('Only the first 500 characters are shown. Edit before saving.'));
      e.footer.append(button('Cancel',null,e.close));
      a.submit(e,'Save note',async()=>{
        const next=C.addNote(snap.state,input.value,source,note?.id);
        await W.saveMemory(ownerId,next,snap.state);
        e.close();load();a.drawAlternate();ai=[];
        draw(snap.proposals.length?'ideas':'notes',note?'Note updated.':'Saved to this business.');
      });
      e.show(input);
    }
    function confirm(title,copy,label,fn){
      const q=a.modal(title,'bm-edit');
      q.body.append(hint(copy));q.footer.append(button('Cancel',null,q.close));
      a.submit(q,label,()=>{q.close();return fn()},'ws-btn danger');q.show();
    }
    function ideas(){
      const {owner,state}=snap;
      if(!state.enabled){
        content.append(empty('cloud-off','Suggestions paused','Your notes and previous changes are still here.'),
          button('Resume suggestions',null,()=>save({...state,enabled:true},'ideas','Suggestions resumed.'),'ws-btn outline'));
        return;
      }
      const proposals=[...ai.filter(s=>C.available(s,snap))];
      for(const s of snap.proposals){
        if(!C.available(s,snap)||proposals.some(p=>p.kind===s.kind&&
          (s.kind==='profile'?p.field===s.field:p.title.toLowerCase()===s.title.toLowerCase())))continue;
        proposals.push(s);
      }
      if(!proposals.length){
        content.append(empty('circle-check','You’re up to date','I look for changes in your saved work and notes. For example, repeat wholesale enquiries can suggest a new order sheet.'));
        return;
      }
      const shared=proposals.length>1&&proposals.every(p=>p.source===proposals[0].source)&&!proposals.some(p=>ai.includes(p));
      if(shared)content.append(h('div','bm-reason',icon('lightbulb'),h('div','',
        h('strong','',proposals[0].source),hint('Choose what to change for '+owner.name+'.'))));
      else content.append(hint('Review each change for '+owner.name+'. Your existing records stay in place.'));
      for(const s of proposals){
        const header={profile:['Profile','user-round'],field:['CRM field','users'],sheet:['Sheet','columns-3'],doc:['Document','file-text'],note:['Note','notebook-pen']}[s.kind];
        const isAI=ai.includes(s),label=isAI?'AI · '+header[0]:header[0];
        const title=s.kind==='profile'?C.fields[s.field]:s.kind==='field'?'Add “'+s.field+'” to '+snap.items.find(x=>x.id===s.crmId)?.title:s.title;
        const card=h('article','bm-card bm-'+s.kind);
        const body=h('div','bm-detail',h('span','bm-kicker',label),h('h3','',title),!shared&&hint(s.source));
        let value;
        if(s.kind==='profile'){
          const old=owner.profile[s.field];
          value=a.input(s.value,'Updated profile',240);value.setAttribute('aria-label','New '+C.fields[s.field].toLowerCase());
          body.append(h('div','bm-before','Current · '+(old||'Not specified')),value);
        }else if(s.kind==='sheet'){
          const calc=BKBenchEdit.calculation(s.columns);
          body.append(h('div','bm-columns',s.columns.map(c=>h('span','',c))),calc?h('small','',calc.label):'');
        }else if(s.kind==='doc'){
          body.append(h('details','bs-original',h('summary','','Read draft'),h('pre','bm-draft',s.text)));
        }else if(s.kind==='note'){
          value=h('textarea','ws-input');value.value=s.text;value.maxLength=500;
          value.setAttribute('aria-label','Suggested note');body.append(value);
        }
        const labelApply={profile:'Update profile',field:'Add field',sheet:'Create sheet',doc:'Create document',note:'Save note'}[s.kind];
        const apply=button(labelApply,'check',()=>write(async()=>{
          const msg=await C.apply(snap,s,value?.value);
          ai=ai.filter(p=>p!==s&&(s.kind!=='profile'||s.field!==p.field));return msg;
        },'ideas'),'ws-btn bm-accept');
        const dismiss=button('Dismiss',null,()=>save(C.dismiss(state,s.key),'ideas','Dismissed. You can restore suggestions in Settings.'));
        const buttons=row(dismiss,apply);buttons.classList.add('bm-choose');
        card.append(h('span','bm-mark',icon(header[1])),body,buttons);
        content.append(card);
      }
    }
    function notes(){
      if(!snap.state.notes.length){
        content.append(empty('notebook-pen','What should Bengkel remember?','Add policies, decisions or changes to your business. You choose which notes your AI can see.'));
      }
      const provider=BKChat.hermes&&snap.state.enabled&&BKBenchAI.connected();
      const chosen=new Set(C.forAI(ownerId,snap.state).filter(x=>x.reuse).map(x=>x.note.id));
      if(provider&&snap.state.notes.length)content.append(hint('Choose up to 12 notes to include when you use Organise or Ask AI with '+provider+'. Review or uncheck them before sending. Editing a note resets this choice.'));
      for(const n of snap.state.notes){
        let reuse;
        if(provider){
          const box=h('input');box.type='checkbox';box.checked=chosen.has(n.id);
          box.onchange=()=>{
            try{C.reuseNote(ownerId,snap.state,n,box.checked);m.error.textContent=''}
            catch(err){box.checked=!box.checked;m.error.textContent=err.message}
          };
          reuse=h('label','bm-check',box,'Reuse with '+provider);
        }
        const remove=tool('Forget note','trash-2',()=>confirm('Forget this note?','This removes the note and its suggestions. Applied changes and earlier exports stay in place.','Forget',()=>{
          ai=[];
          return save({...snap.state,notes:snap.state.notes.filter(x=>x.id!==n.id)},'notes','Note forgotten.');
        }));
        content.append(h('article','bm-note',h('div','',hint(n.source+' · '+C.date(n.at)),h('p','',n.text),reuse||null),
          row(tool('Edit note','pencil',()=>editNote(n)),remove)));
      }
      content.append(button('Export for Obsidian','download',exportNotes,'ws-btn outline'));
    }
    function history(){
      const latest=new Set();
      if(!snap.state.history.length)content.append(empty('clock-3','No changes yet','Approved profile changes and new tools will appear here with their sources.'));
      for(const entry of snap.state.history){
        const line=h('article','bm-note',h('div','',hint(C.date(entry.at)+' · '+entry.source),h('h3','',entry.label),
          entry.field?h('p','',(entry.before||'Not specified')+' → '+entry.after):null));
        if(entry.field&&!latest.has(entry.field)&&snap.owner.profile[entry.field]===entry.after){
          line.append(button('Undo','undo-2',()=>write(()=>C.undo(snap,entry),'history','Previous value restored.')));
        }
        if(entry.field)latest.add(entry.field);
        content.append(line);
      }
    }
    function exportNotes(){
      const e=a.modal('Export for Obsidian','bm-edit');
      e.body.append(hint('Download four linked Markdown files with your profile summary, business notes, tool and project names, and change history.'),
        hint('Extract the ZIP into its own folder and open that folder as a vault. Changes in Obsidian stay in that copy. Keep the export private.'));
      e.footer.append(button('Cancel',null,e.close),button('Download Markdown','download',()=>{
        const blob=new Blob([BKZip.makeZip(C.markdown(snap))],{type:'application/zip'});
        const link=h('a');link.href=URL.createObjectURL(blob);link.download='Bengkel-memory.zip';link.click();
        setTimeout(()=>URL.revokeObjectURL(link.href),15000);e.close();
      },'ws-btn main'));e.show();
    }
    function settings(){
      const s=snap.state;
      if(window.BKConnect?.plan)content.append(BKConnect.usage(a));
      else if(BKChat.hermes){
        content.append(h('h3','','Hermes is included'),hint('When you ask, Hermes runs on this computer with your chosen AI. In Notes, choose which decisions to reuse. Nothing runs in the background.'));
      }
      content.append(h('h3','','Learning on this device'),hint('Bengkel checks saved work for patterns and keeps topic labels from applied updates. It stores no extra copy of the full update. AI requests are separate and manual.'),
        row(button(s.enabled?'Pause suggestions':'Resume suggestions',null,()=>save({...s,enabled:!s.enabled},'settings',s.enabled?'Suggestions paused.':'Suggestions resumed.'),'ws-btn outline'),
          button('Export for Obsidian','download',exportNotes,'ws-btn outline')));
      const topics=[...new Set(s.signals.map(s=>s.code))];
      if(topics.length)content.append(h('h3','','Recorded topics'),hint(topics.join(' · ')),
        button('Clear topics','trash-2',()=>confirm('Clear recorded topics?','Bengkel may still find patterns in existing items and notes.','Clear topics',()=>{
          ai=[];return save({...s,signals:[]},'settings','Cleared recorded topics.');
        })));
      if(s.dismissed.length)content.append(button('Restore dismissed suggestions','rotate-ccw',()=>save({...s,dismissed:[]},'ideas','Relevant suggestions restored.')));
      if(s.history.length)content.append(button('Clear change history','trash-2',()=>confirm('Clear history?','Existing changes stay in place. This also removes the option to undo past profile changes.','Clear history',()=>save({...s,history:[]},'settings','Cleared change history.'))));
    }
    function askAI(){
      const e=a.modal('Review with AI','bm-edit bm-ai'),checked=[];
      const provider=BKBenchAI.connected();
      const pick=(label,read,reuse=false)=>{
        const input=h('input');input.type='checkbox';input.checked=reuse;input.onchange=update;
        if(reuse)input.dataset.reused='true';
        checked.push(ctx=>{if(input.checked)read(ctx)});
        return h('label','bm-check',input,h('span','',label));
      };
      const choices=h('div','bm-picks');
      const summaries=snap.active.map(s=>s.source);
      for(const i of snap.items){
        if(i.type==='crm'&&i.data.records.length)summaries.push(i.title+' · '+count(i.data.records.length,'contact'));
        if(i.type==='sheet'){
          const rows=i.data.rows.slice(1).filter(r=>r.some(v=>v&&!String(v).startsWith('=')));
          if(rows.length)summaries.push(i.title+' · '+count(rows.length,'filled row'));
        }
      }
      for(const t of snap.tasks.filter(t=>t.status==='built'||t.status==='running').slice(0,5))
        summaries.push((t.status==='built'?'Completed task · ':'Active task · ')+t.title);
      const evidence=[...new Set(summaries.map(s=>C.clean(s).slice(0,180)))].slice(0,16);
      const notes=C.forAI(ownerId,snap.state);
      const sub=h('p','bm-hint','Choose the context for this request. Select at least one note or activity summary. Customer records and interview transcripts stay out.');
      if(evidence.length){
        choices.append(h('strong','','Activity summaries'));
        for(const source of evidence)choices.append(pick(source,c=>(c.evidence??=[]).push(source)));
      }
      if(notes.length){
        choices.append(h('strong','','Recent notes'));
        for(const {note:n,reuse} of notes)choices.append(pick(n.text,c=>(c.notes??=[]).push(n.text),reuse));
      }
      choices.append(h('strong','','Optional context'),
        pick('Business profile · offer, customers, channels and priority',c=>{
          c.profile=Object.fromEntries(Object.keys(C.fields).map(k=>[k,snap.owner.profile[k]]));
        }),pick('Tool names and headings · up to 24 tools',c=>{
          c.tools=snap.items.slice(0,24).map(i=>({type:i.type,title:i.title,
            fields:i.data.fields?.slice(0,26).map(f=>f.label),
            columns:i.type==='sheet'?i.data.rows[0].slice(0,26):undefined}));
        }));
      const preview=h('pre','bm-draft'),details=h('details','bs-original',h('summary','','Review exact prompt'),preview);
      const output=h('textarea','ws-input');output.rows=4;output.maxLength=32000;
      const copy=button('Copy prompt','copy',async()=>{
        try{await navigator.clipboard.writeText(preview.textContent);output.focus()}
        catch{
          details.open=true;
          const range=document.createRange();range.selectNodeContents(preview);
          const selection=getSelection();selection.removeAllRanges();selection.addRange(range);
          e.error.textContent='Prompt selected. Use Copy on this device.';
        }
      });
      const other=h('details','bs-original',h('summary','','Use another AI'),copy,field('AI reply',output),
        button('Review reply',null,()=>accept(BKMemoryAI.parse(output.value,context))));
      const originalHint=sub.textContent;
      other.ontoggle=()=>{
        if(!other.open){sub.textContent=originalHint;return}
        const auto=choices.querySelectorAll('[data-reused]:checked');
        if(!auto.length)return;
        for(const box of auto)box.checked=false;
        update();
        sub.textContent='Select any saved notes again before copying them to another AI.';
      };
      let context;
      function update(){
        context={};checked.forEach(fn=>fn(context));output.value='';e.error.textContent='';
        preview.textContent=BKMemoryAI.instructions(context);
        const enabled=!!(context.notes?.length||context.evidence?.length);
        copy.disabled=!enabled;
        if(provider)run.disabled=!enabled;
      }
      function accept(result){
        const selected=notes.map(x=>x.note).filter(n=>context.notes?.includes(n.text));
        ai=result.map(s=>{
          const ref=/^Note (\d+)$/.exec(s.source);
          const note=ref&&selected[Number(ref[1])-1];
          return {...s,source:note?'Saved note · '+C.date(note.at):s.source};
        });
        e.close();draw('ideas',ai.some(s=>C.available(s,snap))?'AI suggestions are ready for review.':'No additional changes suggested.');
      }
      const setup=button('Connect AI','sparkles',()=>{
        const modal=BKBenchAI.settings(a);
        modal.addEventListener('close',()=>{
          if(modal.returnValue==='changed'&&e.d.open){e.close();askAI()}
        },{once:true});
      },'ws-btn main');
      const run=button('Send to '+provider,'send',async()=>{
        if(asking)return;
        const req=new AbortController();asking=req;
        e.body.inert=true;run.disabled=true;e.error.textContent='';run.textContent='Reviewing…';
        try{
          const result=await BKMemoryAI.ask(context,req.signal);
          if(e.d.open&&!req.signal.aborted)accept(result);
        }catch(err){if(!req.signal.aborted)e.error.textContent=err.message}
        finally{asking=null;e.body.inert=false;run.disabled=false;run.textContent='Send to '+provider}
      },'ws-btn main');
      if(!notes.length&&!evidence.length){
        e.body.append(empty('notebook-pen','Add a note first','Save something that changed in your business so your AI has evidence to work with.'));
        e.footer.append(button('Add note','plus',()=>{e.close();editNote()},'ws-btn main'));
      }else{
        if(window.BKConnect?.plan)e.body.append(BKConnect.usage(a));
        else if(BKChat.hermes)e.body.append(h('div','bm-reason',icon('sparkles'),h('div','',
          h('strong','',provider?'Hermes with '+provider:'Hermes is included'),
          hint('Hermes runs on this computer. Only checked items go to your AI.'))));
        e.body.append(sub,choices,details,other,hint('AI suggestions last until you close memory. Only approved changes are saved.'+(window.BKConnect?.plan?'':' Provider charges may apply.')));
        e.footer.append(button('Cancel',null,e.close),provider?run:setup);
        update();
      }
      e.d.addEventListener('close',()=>asking?.abort());e.show();
    }
    draw(start==='add'?'notes':start||(snap.proposals.length?'ideas':snap.state.notes.length?'notes':'ideas'));
    m.show(bar.querySelector('[aria-pressed=true]'));
    if(start==='add')editNote(null,initial);
  }
  return {strip,open};
})();
