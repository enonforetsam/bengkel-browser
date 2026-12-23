'use strict';
// Separate from workspace files: capturing a note doesn't materialize a sample,
// change the current project, or send the note to a connected folder.
window.BKInbox=(()=>{
  const table='captures';
  function transaction(mode,fn){
    return new Promise((resolve,reject)=>{
      const request=indexedDB.open('bengkel-local-inbox',1);
      request.onupgradeneeded=()=>request.result.createObjectStore(table,{keyPath:'id'});
      request.onerror=()=>reject(request.error);
      request.onsuccess=()=>{
        const db=request.result,tx=db.transaction(table,mode),store=tx.objectStore(table);
        const result=fn(store);
        tx.oncomplete=()=>{db.close();resolve(result.result)};
        tx.onabort=()=>{db.close();reject(tx.error||Error('Unable to update the inbox.'))};
      };
    });
  }
  const clear=()=>transaction('readwrite',s=>s.clear());
  const all=()=>transaction('readonly',s=>s.getAll());
  const remove=id=>transaction('readwrite',s=>s.delete(id));
  const supported=()=>!window.BKChat?.hermes&&window.isSecureContext&&'serviceWorker' in navigator&&'caches' in window;
  async function offlineReady(){
    if(!supported())return false;
    const reg=await navigator.serviceWorker.getRegistration('./');
    return !!reg?.active&&reg.scope===new URL('./',location.href).href&&reg.active.scriptURL===new URL('offline.js',location.href).href;
  }
  async function setup(){
    const reg=await navigator.serviceWorker.register('offline.js',{scope:'./',updateViaCache:'none'});
    if(!reg.active)await new Promise((resolve,reject)=>{
      const worker=reg.installing||reg.waiting;
      if(!worker)return reject(Error('Could not install. Check your connection and try again.'));
      const done=()=>{
        if(worker.state==='activated')resolve();
        if(worker.state==='redundant')reject(Error('The offline copy could not be saved. Check storage and reconnect.'));
      };
      worker.addEventListener('statechange',done);done();
    });
    return offlineReady();
  }
  function saved(a,id){
    const projects=a.projects();
    for(const project of projects){
      const read=a.read(project.id);
      const card=read.cards.find(c=>c.capture?.id===id);
      if(card||BengkelBrowser.store.io.get(project.id+'/inbox-'+id+'.md')!=null)return project.name;
    }
  }
  async function file(a,item,project,kind){
    const work=async()=>{
      if(!await transaction('readonly',s=>s.get(item.id)))throw Error('Already filed or removed in another window. Reopen the inbox.');
      const existing=saved(a,item.id);
      if(existing){await remove(item.id);return 'Already filed in '+existing+'.'}
      const api=project===a.project?.id?a:await a.openProject(project);
      const {text,source,image,id,at}=item;
      const title=(text.split('\n')[0]||source||'Screenshot').slice(0,200);
      const url=BKExtras.link(source)||BKExtras.link(text);
      const capture={id,at,source};
      const detail=[text,source&&'From '+source,'Captured '+at].filter(Boolean).join('\n\n');
      if(kind==='page'){
        const path='inbox-'+id+'.md';
        const media=image?[{title,image,project,id,status:'idea',wikiMediaId:id,notePaths:[path],capture,createdAt:at}]:[];
        const body=['# '+title,text.startsWith(title)?text.slice(title.length).trim():text,
          image&&'![Captured screenshot](bengkel-media:'+id+')',source&&'From '+source,'Captured '+at].filter(Boolean).join('\n\n');
        await api.commit({cards:[...api.cards,...media],canvas:api.canvas,newNote:{path,text:body}});
        await api.showNote(path);
      }else{
        const status=kind==='task'?'upcoming':'idea';
        await api.addCards([{title,id,status,detail,capture,image,url:url?.href||'',tag:'Inbox'}]);
        if(status==='idea')await api.locate(id);
        else await api.onBoard(id);
      }
      await remove(id);
      return 'Filed in '+api.project.name+'.';
    };
    return navigator.locks?navigator.locks.request('bengkel.inbox.'+item.id,work):work();
  }
  async function open(a){
    const {h,modal,button,field,input}=a,m=modal('Inbox','im-inbox');
    const text=h('textarea','ws-input');text.rows=3;text.maxLength=7400;text.placeholder='Paste a message, link or quick note';
    const source=input('','Example: team chat or a source link',300);
    const photo=h('input','ws-input');photo.type='file';photo.accept='image/png,image/jpeg,image/webp';
    const preview=h('img','im-thumb');preview.alt='Screenshot to save';preview.hidden=true;
    const empty=h('p','ws-hint'),items=h('div','im-captures');
    const state=h('p','ws-hint');state.setAttribute('role','status');
    const message=h('p','ws-hint');message.setAttribute('role','status');
    const projectStatus=h('p','ws-hint',a.project&&!a.sample?BKWorkspace.backupStatus(a.project.id):'An inbox entry stays separate until you file it.');
    let image=null,busy=false;
    const drop=button('Remove screenshot','x',()=>{photo.value='';image=null;preview.hidden=drop.hidden=true});
    drop.hidden=true;
    const save=button('Save to inbox','plus',()=>run(async()=>{
      const scrub=BKSecrets.scrub(text.value.trim()),origin=BKSecrets.scrub(source.value.trim());
      if(!image&&!scrub.text)throw Error('Add a note, a link or a screenshot first.');
      await transaction('readwrite',s=>s.add({id:crypto.randomUUID(),text:scrub.text,source:origin.text,image,at:new Date().toISOString()}));
      image=null;preview.hidden=drop.hidden=true;text.value=source.value=photo.value='';
      message.textContent='Saved on this device.'+(scrub.found.length||origin.found.length?' Possible secrets removed.':'');
      await paint();
    }),'ws-btn main');
    async function run(fn){
      if(busy)return;
      busy=true;m.error.textContent='';message.textContent='';m.body.inert=true;m.body.setAttribute('aria-busy','true');
      try{await fn()}catch(e){m.error.textContent=e.message}
      finally{busy=false;m.body.inert=false;m.body.removeAttribute('aria-busy')}
    }
    async function attach(file){
      if(!file)return;
      await run(async()=>{image=await a.cardImage(file);preview.src=image;preview.hidden=drop.hidden=false});
    }
    photo.onchange=()=>attach(photo.files[0]);
    m.d.addEventListener('paste',e=>{
      const f=e.clipboardData?.files[0];
      if(f){e.preventDefault();attach(f)}
    });
    const enable=button('Enable offline access','download',()=>run(async()=>{
      state.textContent='Saving the workshop for offline use…';
      try{if(!await setup())throw Error('Reopen online to finish setup.')}
      finally{await check()}
    }),'ws-btn outline');
    async function check(){
      const ready=await offlineReady();
      state.textContent=window.BKChat?.hermes?'Your local launcher includes the workbench. AI requests still need an internet connection.':
        ready?'Offline access ready. Reopen the workshop in this browser. AI and optional document tools may need a connection.':
        supported()?'Save the workshop here to reopen it without a connection.':'Offline setup needs a supported browser on HTTPS or localhost.';
      enable.hidden=ready||!supported();
    }
    m.body.append(h('p','ws-hint','Private to this browser. Unfiled items stay out of project backups and do not sync across devices.'),
      field('Capture',text),field('Source (optional)',source),field('Screenshot (optional)',photo),
      h('div','co-row',preview,drop),h('div','co-row',save,message),empty,items,
      h('div','co-divider',h('strong','','Storage & backup'),state,enable,projectStatus));
    async function paint(){
      const entries=(await all()).sort((x,y)=>y.at.localeCompare(x.at));
      items.replaceChildren();
      empty.textContent=entries.length?entries.length+' waiting to be filed':'No items waiting. Save something now and choose its project later.';
      for(const entry of entries){
        const box=h('section','im-capture',h('strong','',entry.text||'Screenshot'),h('small','ws-hint',[entry.source,new Date(entry.at).toLocaleString()].filter(Boolean).join(' · ')));
        if(entry.image){const img=h('img','im-thumb');img.src=entry.image;img.alt='Saved screenshot';box.append(img)}
        const project=h('select','ws-input'),kind=h('select','ws-input');
        project.setAttribute('aria-label','Project');kind.setAttribute('aria-label','Create');
        for(const p of a.projects())project.add(new Option(p.name,p.id,false,p.id===a.project?.id));
        for(const [v,k] of [['task','Board task'],['page','Wiki page'],['idea','Canvas idea']])kind.add(new Option(k,v));
        if(project.options.length){
          const apply=button('File item','arrow-right',()=>run(async()=>{
            const result=await file(a,entry,project.value,kind.value);
            m.close();a.toast(result);
          }),'ws-btn main');
          box.append(h('div','im-controls',field('Project',project),field('Create',kind),apply));
        }else box.append(h('p','ws-hint','Create a project before filing this item.'));
        const discard=button('Discard','trash-2',()=>run(async()=>{
          if(!discard.dataset.confirm){discard.dataset.confirm='yes';discard.lastChild.textContent='Confirm discard';return}
          await remove(entry.id);await paint();
        }),'ws-btn danger');
        box.append(discard);items.append(box);
      }
    }
    m.d.addEventListener('cancel',e=>{if(busy){e.preventDefault();e.stopImmediatePropagation()}},true);
    m.d.addEventListener('close',()=>a.inboxChanged?.(),{once:true});
    m.show(text);
    try{await Promise.all([check(),paint()])}catch(e){m.error.textContent=e.message}
  }
  return {open,clear,count:()=>transaction('readonly',s=>s.count())};
})();
