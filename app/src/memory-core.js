'use strict';
// State is isolated by the workspace owner. Proposals are rebuilt from current
// activity so removing the underlying evidence also removes a stale proposal.
window.BKMemoryCore=(()=>{
  const W=BKWorkspace,rules=BKMemoryRules;
  const fields={offer:'What you sell',customers:'Your customers',channels:'Sales channels',goal:'Current priority'};
  const now=()=>new Date().toISOString(),id=()=>crypto.randomUUID();
  const clean=s=>BKSecrets.scrub(String(s??'')).text.trim();
  const match=s=>clean(s).normalize('NFKC').toLowerCase().replace(/\s+/g,' ');
  const date=at=>new Date(at).toLocaleDateString(undefined,{month:'short',day:'numeric',year:'numeric'});
  // Permission to preselect a note belongs to this browser and provider.
  // It never follows a shared backup, a newly edited note or another business.
  const reuseKey='bengkel.hermesNotes';
  const identity=(owner,state,n)=>JSON.stringify([owner,W.memoryScope(state),window.BKConnect?.plan||BKChat.provider,n.id,n.at]);
  function pinned(){
    try{
      const value=JSON.parse(localStorage.getItem(reuseKey));
      if(Array.isArray(value))return new Set(value);
    }catch{}
    return new Set();
  }
  function forAI(owner,state){
    const allowed=BKChat.hermes&&(window.BKConnect?.plan||BKChat.on)&&state.enabled?pinned():new Set();
    return state.notes.map(note=>({note,reuse:allowed.size>0&&allowed.has(identity(owner,state,note))}))
      .sort((a,b)=>Number(b.reuse)-Number(a.reuse)).slice(0,12);
  }
  function reuseNote(owner,state,note,enabled){
    const ids=pinned(),key=identity(owner,state,note);
    if(enabled){
      if(forAI(owner,state).filter(x=>x.reuse).length>=12)throw Error('Choose up to 12 notes to reuse.');
      ids.add(key);
    }else ids.delete(key);
    try{localStorage.setItem(reuseKey,JSON.stringify([...ids]))}
    catch{throw Error('This browser could not save your selection.')}
  }
  function snapshot(a,owner,items){
    const state=W.memory(owner.id);
    const tasks=state.enabled?[...a.cards,...owner.projects.flatMap(p=>a.read(p.id).cards)].filter(t=>!t.archived):[];
    const active=state.enabled?rules.suggest({profile:owner.profile,items,tasks,notes:state.notes,signals:state.signals}):[];
    const proposals=active.filter(s=>!state.dismissed.includes(s.key));
    return {state,owner,items,active,proposals,tasks};
  }
  // Store only coarse topic codes after an update was applied. No verbatim
  // prompt history or provider response log is kept.
  async function capture(ownerId,text,note){
    if(!ownerId||!text)return;
    const state=W.memory(ownerId);
    if(!state.enabled){if(note)throw Error('Memory is paused.');return}
    const next=note?addNote(state,note,'Approved update'):state;
    const at=now(),signals=rules.codes(text).map(code=>({code,at}));
    if(signals.length||note)await W.saveMemory(ownerId,{...next,signals:[...signals,...state.signals].slice(0,120)},state);
  }
  function addNote(state,text,source,editing){
    text=clean(text);
    if(!text||text.length>500)throw Error('Write a business fact in 500 characters or fewer.');
    if(!editing&&state.notes.length>=100)throw Error('Remove an older note before adding another.');
    if(state.notes.some(n=>n.id!==editing&&match(n.text)===match(text)))throw Error('This note is already in memory.');
    const note={id:editing||id(),text,source:clean(source).slice(0,240),at:now()};
    return {...state,notes:[note,...state.notes.filter(n=>n.id!==editing)]};
  }
  function dismiss(state,key){
    return {...state,dismissed:[key,...state.dismissed.filter(k=>k!==key)].slice(0,200)};
  }
  const log=(state,entry)=>({...state,history:[{id:id(),at:now(),field:'',before:'',after:'',...entry},...state.history].slice(0,100)});
  function available(s,snap){
    if(snap.state.dismissed.includes(s.key))return false;
    if(s.kind==='profile')return Object.hasOwn(fields,s.field)&&match(s.value)!==match(snap.owner.profile[s.field]);
    if(s.kind==='note')return !snap.state.notes.some(n=>match(n.text)===match(s.text));
    if(s.kind==='field')return snap.items.some(i=>i.id===s.crmId&&i.type==='crm'&&!i.data.fields.some(f=>match(f.label)===match(s.field)));
    return !snap.items.some(i=>i.type===s.kind&&match(i.title)===match(s.title));
  }
  async function apply(snap,s,value){
    const {owner,state,items}=snap;
    if(!state.enabled||!available(s,snap))throw Error('This suggestion is no longer available.');
    const changes={},entry={key:s.key,label:s.title,source:s.source};
    let next=state;
    if(s.kind==='profile'){
      const field=s.field,after=clean(value),before=owner.profile[field];
      if(!after||after.length>240||match(before)===match(after))throw Error('Enter a different value in up to 240 characters.');
      changes.profile={...owner.profile,[field]:after};changes.expectedBusiness=owner;
      Object.assign(entry,{field,before,after,label:'Updated '+fields[field].toLowerCase()});
    }else if(s.kind==='note'){
      next=addNote(state,value,s.source);
      entry.label='Saved a business note';
    }else{
      changes.expectedItems=items;
      const make=BKWorkbench.make;
      if(s.kind==='field'){
        const label=clean(s.field);
        if(!label||label.length>60)throw Error('Check the proposed field name.');
        changes.items=items.map(i=>{
          if(i.id!==s.crmId)return i;
          const data={...i.data,fields:[...i.data.fields,{id:id(),label}]};
          entry.label='Added '+label+' to '+i.title;
          return {...i,data,revision:i.revision+1,updated:now()};
        });
      }else if(s.kind==='sheet'){
        const header=s.columns;
        const rows=[header,...Array.from({length:6},(_,i)=>BKBenchEdit.starterRow(header,i+2))];
        changes.items=[make('sheet',s.title,{rows,businessSheet:true}),...items];
        entry.label='Created sheet · '+s.title;
      }else if(s.kind==='doc'){
        changes.items=[make('doc',s.title,{text:s.text}),...items];
        entry.label='Created document · '+s.title;
      }else throw Error('Unknown suggestion.');
    }
    if(s.kind==='profile')next=dismiss(next,s.key);
    await W.saveMemory(owner.id,log(next,entry),state,changes);
    return entry.label;
  }
  async function undo(snap,entry){
    const {owner,state}=snap;
    if(!entry.field||owner.profile[entry.field]!==entry.after)throw Error('This profile field has changed. Reopen the profile to review it.');
    const profile={...owner.profile,[entry.field]:entry.before};
    const history=log(dismiss(state,entry.key),{key:entry.key,label:'Undid '+fields[entry.field].toLowerCase()+' change',source:'Owner correction'});
    await W.saveMemory(owner.id,history,state,{profile,expectedBusiness:owner});
  }
  // Escape note content, including Obsidian embeds. Only our fixed filenames
  // are used for internal links. No customer rows or interview text are exported.
  function markdown(snap){
    const {owner,state,items}=snap;
    const safe=text=>clean(text).replace(/[\r\n]+/g,' ').replace(/[\\\x60*_{}[\]()<>#+.!|~=$^-]/g,'\\$&');
    const home='Business profile',notes='Business notes',activity='Change history',tools='Workbench';
    const link=name=>'[['+name+']]';
    const section=(name,body)=>({path:name+'.md',text:['# '+name,'',...body,'',name===home?
      [notes,tools,activity].map(link).join(' · '):link(home),''].join('\n')});
    return [
      section(home,['## '+safe(owner.name),'',...Object.entries(fields).map(([k,label])=>'- **'+label+'** · '+(safe(owner.profile[k])||'Unspecified'))]),
      section(notes,state.notes.map(n=>'- '+n.at.slice(0,10)+' · '+safe(n.text)+' ('+safe(n.source)+')')),
      section(tools,[...items.map(i=>'- '+safe(i.type)+' · '+safe(i.title)),
        ...owner.projects.map(p=>'- Project · '+safe(p.name)+' ('+p.done+'/'+p.total+' done)')]),
      section(activity,state.history.map(e=>'- '+e.at.slice(0,10)+' · '+safe(e.label)+(e.field?' · '+safe(e.before)+' → '+safe(e.after):'')+' · '+safe(e.source)))
    ];
  }
  return {fields,date,clean,forAI,reuseNote,snapshot,capture,addNote,dismiss,available,apply,undo,markdown};
})();
