// The wiki edits the same Markdown files as Project notes. A view owns no copy
// of a board task, media file or link graph. It resolves those as it renders.
'use strict';
window.BKWiki=(()=>{
  const views=new WeakMap();
  const titles={'context.md':'Context','decisions.md':'Decisions','log.md':'Log'};
  const templates={
    'Blank':'',
    'Project brief':'## Outcome\n\nWho is this for, and what should change?\n\n## Deliverables\n\n- [ ] \n\n## Constraints\n\n> [!NOTE] Deadline\n> Confirm the time and time zone against the original brief.\n\n## Work in progress\n\n{{tasks:open}}',
    'Meeting notes':'## Agenda\n\n- \n\n## Decisions\n\n| Decision | Reason |\n| --- | --- |\n|  |  |\n\n## Next steps\n\n{{tasks:linked}}',
    'Research notes':'## Question\n\n## Findings\n\n> [!TIP] Evidence\n> Record the source, quotation and page number.\n\n## Related pages\n\n[[context]]\n\n## Follow-up\n\n{{tasks:linked}}',
    'Launch checklist':'## Before launch\n\n- [ ] Check links as a visitor\n- [ ] Rehearse the demo\n- [ ] Confirm who submits\n\n## Open work\n\n{{tasks:open}}\n\n> [!NOTE]- After launch\n> Record the outcome and the next decision.'
  };
  const blocks=[
    ['Heading','## Section heading','Section heading'],
    ['Subheading','### Subheading','Subheading'],
    ['Bullet list','- List item','List item'],
    ['Numbered list','1. List item','List item'],
    ['Checklist','- [ ] To do','To do'],
    ['Quote','> Quotation','Quotation'],
    ['Table','| Item | Owner | Status |\n| --- | --- | --- |\n| Item one |  |  |','Item one'],
    ['Callout','> [!NOTE] Note\n> Important detail','Important detail'],
    ['Toggle','> [!NOTE]- Details\n> Hidden until opened','Details'],
    ['Divider','---'],
    ['Code','~~~\nCode\n~~~','Code'],
    ['Live tasks','{{tasks:open}}'],
    ['Linked tasks','{{tasks:linked}}'],
    ['All tasks','{{tasks:all}}'],
    ['Page link','[['],
    ['Embed media',null]
  ];
  const normal=s=>String(s||'').replace(/\r\n?/g,'\n');
  const key=s=>String(s||'').replace(/\.md$/i,'').toLowerCase();
  const validPath=s=>typeof s==='string'&&window.BKBrain.safeRel(s)&&/\.md$/i.test(s)&&!s.split('/').some(p=>p.startsWith('.'));
  const front=s=>/^---\n([\s\S]*?)\n---(?:\n|$)/.exec(normal(s));
  function parentOf(text){
    const value=/^parent:[ \t]*(.+)$/mi.exec(front(text)?.[1]||'')?.[1]?.trim();
    if(!value)return '';
    const path=value.replace(/^['"]|['"]$/g,'');
    return validPath(path)?path:'';
  }
  function setParent(text,path){
    const original=front(text);
    const lines=original?original[1].split('\n').filter(s=>!/^parent:/i.test(s)):[];
    if(path)lines.push('parent: '+JSON.stringify(path));
    return (lines.length?'---\n'+lines.join('\n')+'\n---\n':'')+text.slice(original?.[0].length||0);
  }
  const mediaPattern=/!\[([^\]\n]*)\]\(bengkel-media:([a-zA-Z0-9_-]{1,100})\)/g;
  const mediaIn=text=>[...new Set([...String(text||'').matchAll(mediaPattern)].map(m=>m[2]))];
  const taskLink=(card,path)=>card.notePath===path||
    (Array.isArray(card.notePaths)&&card.notePaths.includes(path));
  const titleOf=(p,text)=>titles[p]||/^#\s+([^\n]+)/m.exec(text)?.[1]?.trim().slice(0,100)||p.replace(/\.md$/i,'');
  const pageSlug=s=>s.trim().replace(/\.md$/i,'').toLowerCase().replace(/[^\p{L}\p{N}\p{M}]+/gu,'-').replace(/^-|-$/g,'');
  function wiki(api,surface,path,source){
    // Board edits call paint() too. Keep the textarea, caret, selection and
    // scroll positions alive rather than reconstructing them from disk.
    const view=views.get(surface);
    if(view&&view.project===api.project.id&&view.root.parentNode===surface){
      view.refresh(api,path);
      return;
    }
    if(view&&!view.leave())return;
    const {button,h,tool,icon,input,field,project,modal}=api;
    const {brain,store}=window.BengkelBrowser;
    const B=window.BKBrain,X=window.BKExtras,P=window.BKPassages;
    const pre=project.id+'/';
    const relative=s=>s?.startsWith(pre)?s.slice(pre.length):s;
    const read=p=>source(api).get(pre+p);
    const pages=()=>source(api).list().filter(p=>p.startsWith(pre)).map(relative).filter(validPath);
    // Resolve an imported folder path before falling back to the base filename.
    // Build these maps once per tree refresh, never once per backlink.
    const index=new Map(),incoming=new Map();
    let lookup,searchIndex;
    const name=p=>index.get(p)?.title||titleOf(p,read(p)||'');
    function indexPages(others){
      const all=pages(),keep=new Set(all);
      for(const p of index.keys())if(!keep.has(p))index.delete(p);
      if(others||!lookup){
        lookup=BKLinks.catalog(api);
        searchIndex=null;
      }
      for(const p of all){
        const text=read(p)||'';
        if(index.get(p)?.text!==text)index.set(p,{
          text,title:titleOf(p,text),parent:parentOf(text),links:B.linksIn(normal(text))
        });
      }
      if(others)indexProjects();
      return all;
    }
    // Only index paths in other visible projects. A backlink keeps the source
    // file's address, never its contents, and nothing is copied between files.
    function indexProjects(){
      incoming.clear();
      if(api.sample||typeof api.projects!=='function'||typeof api.openProject!=='function')return;
      const projects=new Map(api.projects().filter(p=>p.id!==project.id).map(p=>[p.id,p.name]));
      if(!projects.size)return;
      for(const full of store.io.list()){
        const i=full.indexOf('/'),id=full.slice(0,i),path=full.slice(i+1);
        if(i<1||!projects.has(id)||!validPath(path))continue;
        const ref={id,path,label:projects.get(id)+' / '+path.replace(/\.md$/i,'')};
        const raw=store.io.get(full);
        if(!raw?.toLowerCase().includes(pre.toLowerCase()))continue;
        for(const link of B.linksIn(normal(raw))){
          const target=lookup(id,link);
          if(target?.id!==project.id)continue;
          const dest=target.path;
          if(!incoming.has(dest))incoming.set(dest,new Set());
          incoming.get(dest).add(ref);
        }
      }
    }
    const root=h('div','wk-shell');
    const tree=h('nav','wk-tree'),needle=input('','Find pages and cards',140);
    tree.setAttribute('aria-label','Wiki pages');
    needle.setAttribute('aria-label','Find a page');needle.type='search';
    const newPage=button('New page','plus',()=>create(''),'ws-btn outline');
    const rail=h('aside','wk-rail',h('div','wk-row',h('h1','','Wiki'),newPage),needle,tree);
    const toggle=tool('Show pages','panel-left',()=>{
      const open=rail.classList.toggle('wk-expanded');
      toggle.setAttribute('aria-expanded',String(open));
      if(open)needle.focus();
    });
    toggle.classList.add('wk-mobile');toggle.setAttribute('aria-expanded','false');
    const breadcrumb=h('nav','wk-crumbs');
    breadcrumb.setAttribute('aria-label','Page hierarchy');
    const editor=h('textarea','ws-input wk-editor');
    editor.setAttribute('aria-label','Page Markdown');
    editor.placeholder='Type / for a block or [[ for a page link.';
    const documentView=h('article','wk-prose');
    const outline=h('nav','wk-outline'),connections=h('div','wk-connections');
    outline.setAttribute('aria-label','Table of contents');
    const side=h('aside','wk-side',outline,connections);
    const message=h('p','ws-hint wk-message');
    message.setAttribute('role','status');
    const save=button('Save page','save',()=>savePage(),'ws-btn main');
    const edit=button('Edit','pencil',()=>setEditing(!editing),'ws-btn outline');
    const subpage=button('New subpage','file-plus-2',()=>create(current));
    const pin=button('Pin to canvas','pin',async()=>{
      if(dirty()&&!await savePage())return;
      await api.pinNote(current);
    });
    const graph=button('Related graph','network',()=>api.graph({path:current}));
    const impact=button('Show impact','network',async()=>{
      if(dirty()&&!await savePage())return;
      api.showImpact({path:current});
    });
    const revisions=button('History','rotate-ccw',()=>historyDialog());
    const recovery=h('div','pg-recovery');
    const createTask=button('Make task','square-check',async()=>{
      const text=window.BKSecrets.scrub(selected).text.trim();
      if(!text)return;
      if(dirty()&&!await savePage())return;
      await api.taskFromNote(current,text,selectedStart);
      selected='';createTask.disabled=true;
    },'ws-btn outline');
    createTask.disabled=true;createTask.title='Select text on this page to turn it into a linked task';
    const insert=button('Insert block','plus',()=>showPicker('block','',editor.selectionStart));
    const pickPage=button('Link page','link-2',()=>showPicker('page','',editor.selectionStart));
    const attach=button('Embed media','paperclip',()=>media(editor.selectionStart,editor.selectionEnd));
    const picker=h('div','wk-picker');picker.hidden=true;
    const reuse=button('Reuse passage','copy',()=>reuseDialog());
    const markPassage=button('Mark passage','pin',()=>{
      const start=editor.value.lastIndexOf('\n',editor.selectionStart-1)+1;
      const next=editor.value.indexOf('\n',editor.selectionStart);
      const end=next<0?editor.value.length:next;
      const line=editor.value.slice(start,end);
      if(!line.trim()||editor.selectionEnd>end||/^(?:\s*[#|>~-]|\s*\{\{)/.test(line))
        return status('Place the cursor in a single paragraph. Headings can already be reused.',true);
      if(!/\s+\^[\w-]+\s*$/.test(line))replace(end,end,' ^bk-'+crypto.randomUUID().slice(0,12));
      status('Save this page, then choose Reuse passage on another page. Keep the marker when editing.');
    });
    const savedFilter=button('Board filter','list-filter',()=>embedFilter());
    const writing=h('div','wk-writing',h('div','wk-row wk-toolbar',insert,pickPage,attach,markPassage,reuse,savedFilter),picker,editor,
      h('p','ws-hint','Type / for blocks or [[ for pages. Use Ctrl or ⌘ + S to save.'));
    const route=h('div','wk-row wk-head',toggle,breadcrumb,revisions,edit,save);
    const actions=h('div','wk-row wk-actions',createTask,pin,graph,subpage,api.showImpact&&impact);
    const paper=h('section','wk-paper',route,message,recovery,actions,writing,documentView);
    root.append(rail,paper,side);
    surface.replaceChildren(root);
    let current='',baseline='',original,busy=false,editing=false,selected='',options=[],option=0,disposeAudio=[];
    let timer,draftTimer,local,selectedStart=-1;
    const fold=new Set();
    const dirty=()=>editor.value!==baseline;
    let approvedDraft=null;
    const canLeave=()=>!busy&&(!dirty()||approvedDraft===editor.value||
      confirm(saveDraft()?'Leave unsaved changes on this device? You can recover the draft in History.':
        'Draft storage is unavailable. Discard unsaved changes?'));
    function unload(e){if(dirty()||busy){saveDraft();e.preventDefault();e.returnValue='';}}
    function onHide(){if(document.hidden&&dirty())saveDraft()}
    function cleanup(){
      for(const url of disposeAudio)URL.revokeObjectURL(url);
      disposeAudio=[];
    }
    const leave=()=>{
      if(!canLeave())return false;
      window.removeEventListener('beforeunload',unload);
      document.removeEventListener('selectionchange',selection);
      document.removeEventListener('visibilitychange',onHide);
      clearTimeout(timer);clearTimeout(draftTimer);cleanup();
      views.delete(surface);delete surface.leaveWiki;
      delete surface.wikiReveal;
      return true;
    };
    views.set(surface,{project:project.id,root,refresh,leave});
    surface.leaveWiki=leave;
    surface.wikiReveal=reveal;
    window.addEventListener('beforeunload',unload);
    document.addEventListener('selectionchange',selection);
    document.addEventListener('visibilitychange',onHide);
    // A drop inside the editor belongs to the page, not the canvas behind it.
    root.ondragover=root.ondrop=e=>{
      e.stopPropagation();
      if(e.dataTransfer?.types?.includes('Files'))e.preventDefault();
    };
    needle.oninput=()=>drawTree(false);
    editor.onselect=()=>selection(true);
    createTask.onpointerdown=e=>{if(selected)e.preventDefault();};
    function selection(inEditor){
      if(!root.isConnected||document.querySelector('dialog[open]'))return;
      if(editing){
        if(inEditor!==true&&document.activeElement!==editor)return;
        selected=editor.value.slice(editor.selectionStart,editor.selectionEnd).trim();
        selectedStart=editor.value.indexOf(selected,editor.selectionStart);
      }else{
        const s=window.getSelection();
        if(!s?.rangeCount||!documentView.contains(s.anchorNode)||!documentView.contains(s.focusNode)){
          if(document.activeElement===createTask)return;
          selected='';
        }else{
          selected=s.toString().trim();
          const range=s.getRangeAt(0),node=range.startContainer;
          const block=(node.parentElement||node).closest?.('.wk-block');
          selectedStart=editor.value.indexOf(selected,Number(block?.dataset.start)||0);
        }
      }
      createTask.disabled=!selected;
      createTask.classList.toggle('main',!!selected);
    }
    function status(text='',error=false){
      message.textContent=text||(dirty()?'Unsaved changes':'');
      message.classList.toggle('wk-error',error);
      save.disabled=busy||!dirty();save.hidden=!editing&&!dirty();
    }
    function saveDraft(){
      clearTimeout(draftTimer);
      if(!dirty())return true;
      const saved=local?.draft(editor.value);
      if(!saved)status('Draft storage unavailable. Save this page before leaving.',true);
      return saved;
    }
    function showRecovery(){
      const draft=local.read().draft;
      recovery.replaceChildren();
      if(draft&&draft.text!==baseline)recovery.append(h('small','','Unsaved draft · '+new Date(draft.at).toLocaleString()),
        button('Recover draft','rotate-ccw',()=>historyDialog(true)),
        button('Discard draft',null,()=>{if(confirm('Remove this local draft?')){local.draft(null);showRecovery()}}));
    }
    function historyDialog(recover=false){
      if(dirty())saveDraft();
      const {versions=[],draft}=local.read();
      const rows=[...(draft?[draft]:[]),...versions];
      const m=modal('Page history','pg-history');
      m.body.append(h('p','ws-hint','Up to eight earlier saves and the latest draft in this browser. These local copies stay outside project backups.'));
      if(!rows.length){m.body.append(h('p','','No earlier saves on this device.'));m.show();return}
      const choose=h('select','ws-input'),content=h('div');
      rows.forEach(({at},i)=>choose.add(new Option((draft&&i===0?'Draft':'Saved')+' · '+new Date(at).toLocaleString(),String(i))));
      const restore=button('Restore to editor','rotate-ccw',()=>{
        const row=rows[Number(choose.value)];
        if(dirty()&&!confirm('Replace the unsaved editor text with this version?'))return;
        m.close();editor.value=row.text;recovery.replaceChildren();
        setEditing(true);changed();status('Restored to editor. Save page to keep this version.');
      },'ws-btn main');
      choose.onchange=()=>{
        const row=rows[Number(choose.value)];
        content.replaceChildren(P.diff(api,row.text,baseline,row===draft?'Draft':'Earlier version','Saved page'));
        restore.disabled=row.text===editor.value;
      };
      choose.onchange();
      m.body.append(field('Compare with saved page',choose),content);
      m.footer.append(button('Cancel',null,m.close),restore);
      m.show(recover?restore:choose);
    }
    function resolve(target){
      const ref=lookup(project.id,target);
      return ref?.id===project.id?ref.path:null;
    }
    function linkButton(target,label,heading){
      const ref=target?lookup(project.id,target):{id:project.id,path:current};
      if(ref?.choices)return button(label||target,'link-2',()=>{
        const m=modal('Choose a matching page','pg-choice');
        m.body.append(h('p','ws-hint','More than one page matches this name. Use its full path to make the link specific.'));
        for(const item of ref.choices){
          const option=pageLink(item,item.label,heading);
          option.addEventListener('click',()=>m.close(),{capture:true,once:true});
          m.body.append(option);
        }
        m.show();
      },label?'ws-btn wk-wikilink':'ws-btn wk-page');
      if(ref)return pageLink(ref,label,heading);
      return button(label||'Create '+target,label?null:'plus',()=>create('',target),label?'ws-btn wk-wikilink wk-missing':'ws-btn wk-page');
    }
    function pageLink(ref,label,heading){
      if(ref.id!==project.id)return externalButton(ref,label,heading);
      const p=ref.path;
      const result=button(label||name(p),label?null:'file-text',()=>{
        if(p!==current)navigate(p);
        if(heading&&current===p)scrollToHeading(documentView,heading);
      },label?'ws-btn wk-wikilink':'ws-btn wk-page');
      result.title=p;
      return result;
    }
    function externalButton(ref,label,heading){
      const {id,path}=ref;
      const open=async()=>{
        if(api.sample||!api.projects().some(p=>p.id===id)||store.io.get(id+'/'+path)==null)
          return status('This page is unavailable. Check the original link.',true);
        if(!canLeave())return;
        // The workspace also calls leaveWiki on switch. Reuse confirmation only
        // for this exact draft and keep the text intact if opening fails.
        approvedDraft=editor.value;root.inert=true;
        try{
          const next=await api.openProject(id,true);
          if(!next)return;
          if(next.sample||next.project&&next.project.id!==id)throw Error('The linked project is unavailable.');
          await next.showNote(path);
          if(heading)scrollToHeading(document.querySelector('.wk-shell .wk-prose'),heading);
        }finally{root.inert=false;approvedDraft=null;}
      };
      const b=label?button(label,null,open,'ws-btn wk-wikilink wk-cross'):
        button(ref.label,'arrow-up-right',open,'ws-btn wk-page wk-cross');
      b.title='Open '+ref.label;b.dataset.project=id;b.dataset.path=path;
      return b;
    }
    function scrollToHeading(view,heading){
      const hit=view&&[...view.querySelectorAll('[data-heading]')].find(el=>pageSlug(el.textContent)===pageSlug(heading));
      hit?.scrollIntoView({block:'center'});
    }
    function ancestors(start){
      const result=[],seen=new Set([start]);
      let p=parentOf(read(start));
      while(p&&!seen.has(p)&&read(p)!=null){
        result.unshift(p);seen.add(p);p=parentOf(read(p));
      }
      return result;
    }
    function drawTree(others=true){
      const all=indexPages(others).sort((a,b)=>name(a).localeCompare(name(b)));
      const children=new Map(),shown=new Set(),query=needle.value.trim().toLowerCase();
      const roots=[];
      for(const p of all){
        const up=index.get(p).parent;
        if(!up||!index.has(up)||up===p)roots.push(p);
        else if(children.has(up))children.get(up).push(p);
        else children.set(up,[p]);
      }
      function item(p){
        if(shown.has(p))return null;
        shown.add(p);
        const kids=children.get(p);
        const row=button(name(p),'file-text',()=>navigate(p),'ws-btn wk-page');
        row.title=p;row.dataset.path=p;
        if(p===current)row.setAttribute('aria-current','page');
        const box=h('div','wk-branch');
        if(!kids||query){box.append(row);return box;}
        const hidden=fold.has(p);
        const expand=tool((hidden?'Expand ':'Collapse ')+name(p),hidden?'chevron-right':'chevron-down',()=>{
          if(hidden)fold.delete(p);else fold.add(p);drawTree(false);
        });
        expand.setAttribute('aria-expanded',String(!hidden));
        const nested=h('div','wk-children',kids.map(item));nested.hidden=hidden;
        box.append(h('div','wk-row',expand,row),nested);
        return box;
      }
      if(query){
        const hits=P.search(api,query,searchIndex??=P.index(api));
        tree.replaceChildren();
        let group=null;
        for(const hit of hits.slice(0,100)){
          if(hit.project!==group)tree.append(h('strong','pg-group',hit.projectName));
          group=hit.project;
          const row=button(hit.title,hit.path?'file-text':'square-check',async()=>{
            rail.classList.remove('wk-expanded');toggle.setAttribute('aria-expanded','false');
            if(hit.path&&hit.project===project.id){
              if(current!==hit.path)navigate(hit.path);
              if(current===hit.path&&hit.offset>=0)reveal(hit.offset);
            }else await P.open(api,hit);
          },'ws-btn wk-page pg-hit');
          if(hit.path)row.dataset.path=hit.path;
          row.append(h('small','',hit.snippet));
          tree.append(row);
        }
        if(!hits.length)tree.append(h('p','ws-hint','No matching pages or cards.'));
        if(hits.length>100)tree.append(h('p','ws-hint','Showing the first 100 results. Refine the search for more.'));
      }else{
        const ordered=[...new Set(['context.md','decisions.md','log.md',...roots])].filter(p=>roots.includes(p));
        tree.replaceChildren(...ordered.map(item));
        for(const p of all)if(!shown.has(p))tree.append(item(p)); // imported cycles remain reachable
      }
    }
    function load(p){
      clearTimeout(draftTimer);
      local=P.local(api,p);
      current=surface.wikiPath=p;
      original=read(p);
      editor.value=baseline=normal(original);
      editor.setSelectionRange(0,0);
      editor.scrollTop=0;
      needle.value='';
      for(const up of ancestors(p))fold.delete(up);
      rail.classList.remove('wk-expanded');toggle.setAttribute('aria-expanded','false');
      drawTree();drawBreadcrumb();setEditing(false);
      status();showRecovery();
    }
    function navigate(p){
      if(current===p||!canLeave())return;
      if(read(p)==null)return status('This page is unavailable. Check the original link.',true);
      load(p);
      api.showNote(p);
      root.scrollIntoView({block:'start'});
    }
    function drawBreadcrumb(){
      const list=ancestors(current);
      breadcrumb.replaceChildren();
      for(const up of list)breadcrumb.append(button(name(up),null,()=>navigate(up)),icon('chevron-right'));
      breadcrumb.append(h('span','',current));
    }
    function refresh(next,path){
      api=next;
      const p=path&&relative(path);
      if(p&&p!==current&&read(p)!=null){
        if(canLeave())load(p);
        return;
      }
      const stored=read(current);
      if(original!==stored){
        if(!dirty()){
          original=stored;editor.value=baseline=normal(stored);status();
        }else status('This page changed elsewhere. Copy your edits before reopening it.',true);
      }
      drawTree();drawBreadcrumb();
      if(!editing)render();
      else drawConnections();
    }
    function pageParents(value,omit){
      const parent=h('select','ws-input');
      parent.add(new Option('Top level',''));
      for(const p of index.keys()){
        if(omit){
          const seen=new Set();
          let up=p;
          while(up&&up!==omit&&!seen.has(up)){seen.add(up);up=index.get(up)?.parent;}
          if(up===omit)continue;
        }
        parent.add(new Option(name(p),p,false,p===value));
      }
      return parent;
    }
    function create(parent,initial=''){
      if(busy)return;
      const m=modal(parent?'New subpage':'New page','wk-create');
      const title=input(initial,'Launch plan',80);
      const choices=h('select','ws-input');
      const up=pageParents(parent);
      const example=h('pre','wk-example');
      Object.keys(templates).forEach(k=>choices.add(new Option(k,k)));
      function sample(){
        example.hidden=!templates[choices.value];
        example.textContent=templates[choices.value];
      }
      choices.onchange=sample;sample();
      m.body.append(field('Page title',title),field('Parent page',up),field('Template',choices),example);
      const start=button('Create page','plus',async()=>{
        const slug=pageSlug(title.value),dest=slug+'.md';
        if(!slug)throw Error('Enter a page title with a letter or number.');
        if(pages().some(p=>key(p)===slug))throw Error('A page with this file name already exists.');
        if(!canLeave())return;
        busy=m.d.inert=true;
        try{
          await api.materialize();
          if(store.io.get(pre+dest)!=null)throw Error('A page with this file name already exists.');
          const body='# '+title.value.trim()+'\n\n'+templates[choices.value]+'\n';
          const redacted=await brain.writeNote(project,pre+dest,setParent(body,up.value));
          m.close();
          load(dest);
          api.showNote(dest);
          setEditing(true);
          editor.focus();editor.setSelectionRange(editor.value.length,editor.value.length);
          status(redacted.length?'Page saved with possible secrets removed.':'Page created');
        }finally{busy=m.d.inert=false;}
      },'ws-btn main');
      title.onkeydown=e=>{if(!e.isComposing&&e.key==='Enter'){e.preventDefault();start.click();}};
      m.d.addEventListener('cancel',e=>{if(busy){e.preventDefault();e.stopImmediatePropagation();}},true);
      m.footer.append(button('Cancel',null,m.close),start);
      m.show(title);
    }
    async function savePage(){
      if(busy)return false;
      if(!dirty())return true;
      const raw=editor.value;
      const up=parentOf(raw);
      if(up&&(up===current||ancestors(up).includes(current))){
        status('Choose a parent outside this page’s own subpages.',true);return false;
      }
      busy=true;root.inert=true;status('Saving…');
      try{
        await api.materialize();
        const file=pre+current;
        if(store.io.get(file)!==original)throw Error('This page changed elsewhere. Copy your edits before reopening it.');
        const start=editor.selectionStart,end=editor.selectionEnd;
        const text=original?.includes('\r\n')?raw.replace(/\n/g,'\r\n'):raw;
        const removed=await brain.writeNote(project,file,text);
        clearTimeout(draftTimer);
        local.draft(null);
        local=P.local(api,current);
        const kept=local.save(baseline);
        recovery.replaceChildren();
        original=store.io.get(file);baseline=normal(original);
        if(editor.value!==baseline)editor.value=baseline;
        editor.setSelectionRange(start,end);
        const stale=await P.recheck(api);
        drawTree();drawBreadcrumb();render();
        const result=removed.length?'Saved. Redacted '+removed.length+' possible secrets.':'Saved';
        status(result+(stale?' · Evidence changed. Recheck affected tasks.':'')+
          (kept?'':' · Local history unavailable.'));
        return true;
      }catch(e){status(e.message,true);return false;}
      finally{root.inert=false;busy=false;save.disabled=!dirty();}
    }
    function setEditing(value){
      editing=value;
      selected='';createTask.disabled=true;createTask.classList.remove('main');
      closePicker();
      edit.replaceChildren(icon(value?'book-open':'pencil'),value?'Preview':'Edit');
      writing.hidden=!value;documentView.hidden=value;
      root.classList.toggle('wk-editing',value);
      if(value){
        drawOutline();drawConnections();editor.focus({preventScroll:true});
      }else render();
      status();
    }
    function drawConnections(){
      const linked=api.cards.filter(c=>taskLink(c,current));
      const pinned=api.cards.find(c=>c.notePath===current);
      pin.replaceChildren(icon(pinned?'panels-top-left':'pin'),pinned?'Show on canvas':'Pin to canvas');
      const section=(title,links,empty)=>h('section','wk-related',
        h('h3','',title),links.length?links:h('p','ws-hint',empty));
      const pageButton=p=>button(name(p),'file-text',()=>navigate(p),'ws-btn wk-page');
      const backlinks=[],children=[];
      for(const [p,info] of index)if(p!==current){
        if(info.links.some(t=>resolve(t)===current))backlinks.push(p);
        if(info.parent===current)children.push(p);
      }
      const pathLinks=B.linksIn(editor.value).map(target=>linkButton(target));
      const tasks=section('Linked cards',linked.map(c=>h('div','wk-row wk-task',
        button(c.title,c.status==='idea'?'sticky-note':c.status==='built'?'circle-check':'circle-dashed',()=>api.openCard(c.id),'ws-btn wk-page'),
        tool('Locate '+c.title,'focus',()=>api.locate(c.id)))),'Select text and choose Make task to connect this page to your board.');
      const choose=button('Link existing task','link-2',()=>{
        const m=modal('Link existing task','wk-link');
        const select=h('select','ws-input');
        for(const c of api.cards.filter(c=>!taskLink(c,current)))
          select.add(new Option(c.title+' · '+api.names[c.status],c.id));
        if(select.options.length)m.body.append(field('Card',select));
        else m.body.append(h('p','ws-hint','There are no more cards to link.'));
        const link=button('Link task','link-2',async()=>{
          if(!select.value)return;
          link.disabled=true;
          try{await api.linkNote(current,select.value);m.close();drawConnections();}
          finally{link.disabled=false;}
        },'ws-btn main');
        link.disabled=!select.options.length;
        m.footer.append(button('Cancel',null,m.close),link);
        m.show(select.options.length?select:null);
      },'ws-btn wk-connect');
      tasks.append(choose);
      connections.replaceChildren(tasks);
      if(children.length)connections.append(section('Subpages',children.map(pageButton)));
      if(pathLinks.length)connections.append(section('Links',pathLinks));
      const back=backlinks.map(pageButton);
      for(const ref of incoming.get(current)||[])back.push(externalButton(ref));
      connections.append(section('Backlinks',back,'Pages linking here will appear here.'));
      if(editing){
        const parent=pageParents(parentOf(editor.value),current);
        parent.onchange=()=>{
          editor.value=setParent(editor.value,parent.value);
          changed();
        };
        connections.append(field('Parent page',parent));
      }
    }
    function linkedTasks(mode){
      const filter=mode.startsWith('filter:')&&BKBoard.config(api.canvas).filters.find(f=>f.id===mode.slice(7));
      if(mode.startsWith('filter:')&&!filter)return h('p','fn-alert','This Board filter is unavailable. Insert another saved filter.');
      const tasks=filter?BKBoard.filtered(api,filter):api.cards.filter(c=>c.status!=='idea'&&(mode==='all'||
        (mode==='linked'?taskLink(c,current):c.status!=='built')));
      const name=filter?filter.name:mode==='linked'?'Linked tasks':mode==='all'?'All tasks':'Open tasks';
      const map=new Map(api.cards.map(c=>[c.id,c]));
      const blocked=tasks.filter(c=>BKFinish.waiting(c,map)).length;
      const done=tasks.filter(c=>c.status==='built').length,checked=tasks.filter(c=>c.checkedAt).length;
      const block=h('section','wk-live',h('div','wk-row',icon('list-checks'),
        h('strong','',name),h('small','',String(tasks.length))),
        h('small','pg-totals',blocked+' blocked · '+done+' completed · '+checked+' reviewed'));
      block.dataset.scope=mode;
      for(const c of tasks){
        const check=h('input');check.type='checkbox';check.checked=c.status==='built';
        check.setAttribute('aria-label',(check.checked?'Reopen ':'Complete ')+c.title);
        check.onchange=async()=>{
          check.disabled=true;
          try{
            await api.patch(c.id,{status:check.checked?'built':'upcoming'});
            if(root.isConnected&&!editing)render();
          }catch(e){status(e.message,true);}
          finally{check.checked=api.cards.find(t=>t.id===c.id)?.status==='built';check.disabled=false;}
        };
        const details=[BKBoard.columnLabel?.(api,c)||api.names[c.status],c.assignee,c.due,
          c.checkedAt?'Reviewed':BKFinish.waiting(c,map)].filter(Boolean).join(' · ');
        block.append(h('div','wk-row wk-live-task',check,
          button(c.title,null,()=>api.openCard(c.id),'ws-btn wk-page'),h('small','',details)));
      }
      if(!tasks.length)block.append(h('p','ws-hint',mode==='linked'?'Link a task to see its current status here.':'No matching tasks.'));
      return block;
    }
    function embed(id,caption){
      const card=api.cards.find(c=>c.wikiMediaId===id);
      const box=h('figure','wk-embed');
      if(!card||(!card.image&&!card.attachment)){
        box.append(h('span','ws-hint','Missing attachment · '+caption));return box;
      }
      if(typeof card.image==='string'&&/^data:image\/(?:jpeg|png|webp);base64,[a-z0-9+/=]+$/i.test(card.image)){
        const img=h('img');img.src=card.image;img.alt=caption||card.title;img.loading='lazy';
        box.append(img);
      }
      const file=card.attachment;
      if(typeof file?.name==='string'&&typeof file.data==='string'){
        const mime={wav:'wav',m4a:'mp4',mp3:'mpeg',ogg:'ogg',webm:'webm'}[file.name.split('.').pop().toLowerCase()];
        if(mime&&file.data.length<=2900000){
          try{
            const bytes=Uint8Array.from(atob(file.data),c=>c.charCodeAt(0));
            const url=URL.createObjectURL(new Blob([bytes],{type:'audio/'+mime}));
            disposeAudio.push(url);
            const audio=h('audio');audio.controls=true;audio.preload='none';audio.src=url;box.append(audio);
          }catch{box.append(h('p','ws-hint','Audio unavailable.'));}
        }
        box.append(button(file.name,'download',()=>X.download(file),'ws-btn outline'));
      }
      box.append(h('figcaption','',button(caption||card.title,'arrow-up-right',()=>api.openCard(card.id),'ws-btn wk-page')));
      return box;
    }
    function media(start,end){
      const m=modal('Embed media','wk-media');
      const select=h('select','ws-input');
      select.add(new Option('Choose an attachment…',''));
      for(const c of api.cards)if(c.image||c.attachment)select.add(new Option(c.title,c.id));
      const file=h('input','ws-input');file.type='file';file.accept=X.accept;
      const caption=input('','Optional caption',140);
      m.body.append(field('Existing media',select),field('Or choose a local file',file),
        h('p','ws-hint','A new file adds an idea to this project. Images and audio appear here. Documents open as downloads. Removing the card removes the source.'),
        field('Caption',caption));
      file.onchange=()=>{if(file.files.length)select.value='';};
      select.onchange=()=>{if(select.value)file.value='';};
      const add=button('Embed','paperclip',async()=>{
        let c=api.cards.find(t=>t.id===select.value);
        const f=file.files[0];
        if(!c&&!f)throw Error('Choose an attachment or file.');
        busy=m.d.inert=true;
        try{
          const id=c?.wikiMediaId||crypto.randomUUID();
          if(f){
            const item=await X.read(f,api.cardImage);
            [c]=await api.addCards([{...item,title:f.name.slice(0,200)||'Attachment',status:'idea',wikiMediaId:id}]);
          }else if(!c.wikiMediaId)await api.patch(c.id,{wikiMediaId:id});
          m.close();
          const label=(caption.value.trim()||c.title).replace(/[\[\]\r\n]/g,' ');
          replace(start,end,'!['+label+'](bengkel-media:'+id+')\n');
        }finally{busy=m.d.inert=false;status();}
      },'ws-btn main');
      m.d.addEventListener('cancel',e=>{if(busy){e.preventDefault();e.stopImmediatePropagation();}},true);
      m.footer.append(button('Cancel',null,m.close),add);m.show(select);
    }
    // A small, explicit Markdown subset. Unrecognised markup stays text, which
    // also means raw HTML and remote image URLs can never execute or auto-load.
    function inline(text){
      const nodes=[];
      let i=0;
      const tokens=/\[\[([^\]\n]{1,300})\]\]|\*\*([^*\n]+)\*\*|\x60([^\x60\n]+)\x60|(?<!!)\[([^\]\n]{1,300})\]\((https?:\/\/[^\s)]{1,2048})\)|!\[([^\]\n]*)\]\(bengkel-media:([\w-]{1,100})\)/gi;
      for(const m of text.matchAll(tokens)){
        nodes.push(text.slice(i,m.index));i=m.index+m[0].length;
        if(m[1]){
          const [address,alias]=m[1].split('|');
          const [target,heading]=address.split('#');
          nodes.push(linkButton(target.trim(),alias||target||heading,heading));
        }else if(m[2])nodes.push(h('strong','',m[2]));
        else if(m[3])nodes.push(h('code','',m[3]));
        else if(m[5]&&X.link(m[5])){
          const a=h('a','',m[4]);a.href=m[5];a.target='_blank';a.rel='noopener noreferrer';nodes.push(a);
        }else if(m[7])nodes.push(embed(m[7],m[6]));
        else nodes.push(m[0]);
      }
      nodes.push(text.slice(i));return nodes;
    }
    const isFence=s=>s.match(/^\s*(~{3,}|\x60{3,})/);
    function linesOf(text){
      let cursor=0,fence='';
      const content=front(text)?.[0].length||0;
      return text.split('\n').map(s=>{
        const start=cursor;cursor+=s.length+1;
        const marker=isFence(s)?.[1]||'';
        const heading=!fence&&start>=content&&s.match(/^(#{1,6})\s+(.+)/);
        if(start>=content&&marker)fence=fence?marker.startsWith(fence)?'':fence:marker;
        return {s,start,heading};
      }).filter(x=>x.start>=content);
    }
    function jump(start){
      if(editing){
        editor.blur();
        editor.focus();
        editor.setSelectionRange(start,start);
        // Keep the caret visible in browsers that do not scroll on selection.
        const ratio=editor.value.slice(0,start).split('\n').length/editor.value.split('\n').length;
        editor.scrollTop=Math.max(0,editor.scrollHeight*ratio-80);
        editor.scrollIntoView({block:'nearest'});
      }else documentView.querySelector('[data-heading="'+start+'"]')?.scrollIntoView({block:'center'});
    }
    function reveal(offset){
      if(editing){jump(offset);return}
      const rows=[...documentView.querySelectorAll('.wk-block')];
      const block=rows.findLast(row=>Number(row.dataset.start)<=offset)||rows[0];
      if(!block)return;
      for(const row of rows)row.classList.toggle('pg-match',row===block);
      const details=block.querySelector('.wk-toggle');
      if(details)details.open=true;
      block.scrollIntoView({block:'center'});
    }
    function insertLine(text){
      const start=editor.selectionStart,end=editor.selectionEnd;
      replace(start,end,(start&&editor.value[start-1]!=='\n'?'\n':'')+text+'\n');
    }
    function embedFilter(){
      const m=modal('Embed Board filter','pg-choice');
      const filters=BKBoard.config(api.canvas).filters;
      if(!filters.length)m.body.append(h('p','ws-hint','Save a filter in Board first. Its matching tasks and totals will update here.'));
      for(const f of filters)m.body.append(button(f.name,'list-filter',()=>{
        m.close();insertLine('{{tasks:filter:'+f.id+'}}');
      }));
      m.show();
    }
    function reuseDialog(){
      const m=modal('Reuse passage','pg-choice');
      const page=h('select','ws-input'),sections=h('select','ws-input'),preview=h('pre','pg-read');
      const insert=button('Insert live passage','link-2',()=>{
        if(!sections.value)return;
        m.close();insertLine('![['+page.value+'#'+sections.value+']]');
      },'ws-btn main');
      const choices=new Map();
      for(const [path,info] of index){
        if(path===current||/[#\]|]/.test(path))continue;
        const raw=normal(info.text),anchors=new Map();
        for(const {s,heading} of linesOf(raw)){
          const key=heading?heading[2].trim():s.match(/\s+(\^[\w-]+)\s*$/)?.[1];
          if(!key||/[\]|]/.test(key)||key.length>220)continue;
          anchors.set(key,anchors.has(key)?null:(heading?key:s.replace(/\s+\^[\w-]+\s*$/,'').trim()));
        }
        const available=[...anchors].filter(([,name])=>name);
        if(!available.length)continue;
        choices.set(path,available);
        page.add(new Option(name(path)+' · '+path,path));
      }
      page.onchange=()=>{
        sections.replaceChildren();
        for(const [key,label] of choices.get(page.value)||[])sections.add(new Option(label.slice(0,100),key));
        sections.onchange();
      };
      sections.onchange=()=>{
        const cut=sections.value&&P.excerpt(read(page.value),sections.value);
        preview.textContent=cut?.text||'No matching passage.';
        insert.disabled=!cut;
      };
      page.onchange();
      m.body.append(h('p','ws-hint','Reuse a section or marked paragraph from another saved page. Editing the original updates the excerpt here.'),
        field('Source page',page),field('Passage or heading',sections),preview);
      m.footer.append(button('Cancel',null,m.close),insert);
      m.show(page);
    }
    function included(path,anchor){
      const cut=path!==current&&validPath(path)&&P.excerpt(read(path),anchor);
      if(!cut)return h('p','fn-alert','Passage unavailable · '+path+' · '+anchor);
      return h('aside','pg-include',button(name(path),'book-open',()=>{
        navigate(path);if(current===path)reveal(cut.offset);
      }),h('div','wk-text',cut.text));
    }
    function editInline(block,start,end){
      const old=editor.value;
      const input=h('textarea','ws-input pg-inline');
      input.setAttribute('aria-label','Edit passage');
      input.value=old.slice(start,end);
      input.rows=Math.max(3,Math.min(9,input.value.split('\n').length+1));
      // Until the preview is rebuilt, offsets below this block are obsolete.
      for(const row of documentView.children)row.inert=row!==block;
      input.oninput=()=>{
        editor.value=old.slice(0,start)+input.value+old.slice(end);
        changed();
      };
      block.replaceChildren(input,h('div','wk-row',
        button('Cancel',null,()=>{editor.value=old;changed();render();reveal(start)}),
        button('Apply edit','check',()=>{render();reveal(start);status('Edited. Save page to keep changes.')},'ws-btn outline')));
      input.focus();
    }
    function drawOutline(lines=linesOf(editor.value)){
      outline.replaceChildren(h('h3','','On this page'));
      for(const {start,heading} of lines)if(heading){
        const btn=button(heading[2],null,()=>jump(start),'ws-btn wk-page');
        btn.dataset.level=heading[1].length;outline.append(btn);
      }
      outline.hidden=outline.children.length<=2;
    }
    function render(){
      cleanup();closePicker();
      const lines=linesOf(editor.value);
      drawOutline(lines);
      drawConnections();
      documentView.replaceChildren();
      const cells=s=>s.trim().replace(/^\||\|$/g,'').split('|').map(t=>t.trim());
      for(let i=0;i<lines.length;i++){
        const {s,start,heading}=lines[i];
        if(!s.trim())continue;
        let el;
        const task=s.trim().match(/^\{\{tasks:(all|open|linked|filter:[\w-]{1,80})\}\}$/);
        const includedPage=s.trim().match(P.include);
        const bullet=s.match(/^\s*(?:[-+*]|\d+\.)\s+(.*)$/),fence=isFence(s);
        const quote=s.match(/^>\s?(.*)$/);
        if(fence){
          const content=[];
          while(++i<lines.length&&!lines[i].s.trimStart().startsWith(fence[1]))content.push(lines[i].s);
          el=h('pre','',h('code','',content.join('\n')));
        }else if(heading){
          el=h('h'+heading[1].length,'',inline(heading[2]));
          el.dataset.heading=start;
        }else if(task)el=linkedTasks(task[1]);
        else if(includedPage)el=included(includedPage[1],includedPage[2]);
        else if(/^-{3,}\s*$/.test(s))el=h('hr');
        else if(s.includes('|')&&lines[i+1]?.s.includes('|')&&cells(lines[i+1].s).every(c=>/^:?-{3,}:?$/.test(c))){
          const row=(line,tag)=>h('tr','',cells(line).map(cell=>h(tag,'',inline(cell))));
          const body=h('tbody');
          el=h('div','wk-table',h('table','',h('thead','',row(s,'th')),body));
          i++;
          while(lines[i+1]?.s.includes('|'))body.append(row(lines[++i].s,'td'));
        }else if(quote){
          const call=quote[1].match(/^\[!([\w-]+)\]([+-]?)\s*(.*)$/);
          const content=[];
          if(!call)content.push(quote[1]);
          while(lines[i+1]?.s.startsWith('>'))content.push(lines[++i].s.replace(/^>\s?/,''));
          const inside=content.map(t=>h('p','',inline(t)));
          if(!call)el=h('blockquote','',inside);
          else if(call[2]){
            el=h('details','wk-toggle',h('summary','',call[3]||call[1]),inside);
            el.open=call[2]==='+';
          }else el=h('aside','wk-callout',h('strong','',call[3]||call[1]),inside);
        }else if(bullet){
          const boxes=bullet[1].match(/^\[([ xX])\]\s*(.*)$/);
          if(boxes){
            const tick=h('input');tick.type='checkbox';tick.checked=boxes[1]!==' ';
            tick.onchange=()=>{
              const offset=start+s.indexOf('[')+1;
              editor.setRangeText(tick.checked?'x':' ',offset,offset+1);
              changed();
              status('Checklist changed. Save page to keep it.');
            };
            el=h('label','wk-tick',tick,h('span','',inline(boxes[2])));
          }else el=h('p','wk-bullet',h('span','',/^\s*(\d+\.)/.exec(s)?.[1]||'•'),h('span','',inline(bullet[1])));
        }else el=h('div','wk-text',inline(s.replace(/\s+\^[\w-]+\s*$/,'')));
        const end=lines[i+1]?lines[i+1].start-1:editor.value.length;
        const editBlock=tool('Edit block at line '+(i+1),'pencil',()=>{
          if(matchMedia('(max-width:760px), (pointer:coarse)').matches)return editInline(block,start,end);
          setEditing(true);jump(start);editor.setSelectionRange(start,end);
        });
        const block=h('div','wk-block',el,editBlock);
        block.dataset.start=start;documentView.append(block);
      }
      if(!documentView.childElementCount)documentView.append(button('Start writing','pencil',()=>setEditing(true)));
    }
    function closePicker(){
      options=[];picker.replaceChildren();picker.hidden=true;
      editor.removeAttribute('aria-activedescendant');
    }
    function replace(start,end,text,select=''){
      const mark=text.indexOf(select);
      editor.setRangeText(text,start,end,'end');
      editor.focus();
      if(select&&mark>=0)editor.setSelectionRange(start+mark,start+mark+select.length);
      changed();if(text==='[[')suggest();
    }
    function showPicker(type,query,start){
      closePicker();
      const end=editor.selectionEnd;
      const candidates=type==='page'?pages().filter(p=>p!==current).map(p=>[name(p),p]):blocks;
      const show=candidates.filter(([label,path])=>(label+' '+(type==='page'?path:'')).toLowerCase().includes(query.toLowerCase()));
      if(!show.length)return;
      option=0;
      const pick=(entry)=>{
        closePicker();
        const [title,text,selection]=entry;
        if(type==='page'){
          const extension=editor.value.slice(end,end+2)===']]'?2:0;
          replace(start,end+extension,'[['+text.replace(/\.md$/i,'')+']]');
        }else if(text==null)media(start,end);
        else{
          const nl=text!=='[['&&start>0&&editor.value[start-1]!=='\n'?'\n':'';
          replace(start,end,nl+text+(text==='[['?'':'\n'),selection);
        }
      };
      for(const entry of show){
        const item=button(entry[0],type==='page'?'file-text':'plus',()=>pick(entry),'ws-btn wk-page');
        item.id='wk-pick-'+options.length;
        item.title=entry[1]||entry[0];item.onpointerdown=e=>e.preventDefault();
        picker.append(item);options.push(item);
      }
      picker.hidden=false;editor.focus({preventScroll:true});highlight();
    }
    function highlight(){
      for(const [i,el] of options.entries())el.setAttribute('aria-pressed',String(option===i));
      editor.setAttribute('aria-activedescendant',options[option].id);
      options[option].scrollIntoView({block:'nearest'});
    }
    function suggest(){
      const tail=editor.value.slice(Math.max(0,editor.selectionStart-110),editor.selectionStart);
      const link=tail.match(/\[\[([^\[\]\n]*)$/);
      const slash=tail.match(/(?:^|\s)\/([a-z ]*)$/i);
      if(link)showPicker('page',link[1],editor.selectionStart-link[0].length);
      else if(slash)showPicker('block',slash[1],editor.selectionStart-slash[1].length-1);
      else closePicker();
    }
    function changed(){
      closePicker();status();selection(true);clearTimeout(timer);
      clearTimeout(draftTimer);recovery.replaceChildren();
      if(dirty())draftTimer=setTimeout(saveDraft,300);
      else local.draft(null);
      timer=setTimeout(()=>{if(editing){drawOutline();drawConnections();}},220);
    }
    root.onkeydown=e=>{
      if(e.isComposing)return;
      if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='s'){
        e.preventDefault();savePage();return;
      }
      if(!options.length||e.target!==editor)return;
      if(['ArrowLeft','ArrowRight','Home','End','Tab'].includes(e.key))return closePicker();
      if(e.key==='Escape'){e.preventDefault();closePicker();}
      if(e.key==='Enter'){e.preventDefault();options[option].click();}
      if(e.key==='ArrowUp'||e.key==='ArrowDown'){
        e.preventDefault();
        option=(option+(e.key==='ArrowUp'?-1:1)+options.length)%options.length;highlight();
      }
    };
    editor.oninput=()=>{changed();suggest();};
    editor.onclick=closePicker;
    root.addEventListener('pointerdown',e=>{if(!picker.contains(e.target)&&e.target!==editor)closePicker();});
    const requested=relative(path);
    const target=requested&&pages().includes(requested)?requested:'context.md';
    load(target);
    if(requested&&requested!==target)status('This page could not be found. Showing Context.',true);
  }
  return {wiki,parentOf,mediaIn};
})();
