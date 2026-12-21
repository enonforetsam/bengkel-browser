  // Built-in packs share the workshop's module catalogue, native kit format and record store.
  const packUI=(()=>{
    const data=__PACK_DATA__;
    const art=__PACK_ART__;
    const entry=__PACK_ENTRY__;
    const keys=Object.keys(data);
    const bySource=new Map();
    const roleOf=new Map();
    const kitCache=new Map();
    const audience={student:'Students',teacher:'Teachers',tutor:'Student tutors',builder:'Vibe coders',shop:'Shop owners',small:'Small businesses',entrepreneur:'Entrepreneurs',freelance:'Freelancers'};
    const categories={study:'Study & teach',business:'Business',build:'Software'};
    const cat=k=>['student','tutor','teacher'].includes(k)?'study':k==='builder'?'build':'business';
    const btn=(action,value,label,style='cc-outline',pressed)=>button('pk-'+action,value,label,style,pressed);
    const symbol=src=>{const m=modules.get(src);return icon(moduleIcons[m.role][m.index]);};
    for(const key of keys){
      const pack=data[key];
      const actions=pack.templates.map(t=>{
        bySource.set(t.module,t);roleOf.set(t.module,key);
        const prompts=t.fields.filter(f=>!f[2]).map(f=>f[0]+' →');
        return {label:t.title,source:t.module,field:'',note:[t.outcome,...prompts,'',...t.steps.map(s=>'[ ] '+s)].join('\n')};
      });
      kitCache.set(key,checkedKit({format:'bengkel.kit/1',name:pack.name,panels:clone(presets[key]),actions}));
    }
    const canStart=src=>p.live&&bySource.has(src)&&(installed(roleOf.get(src))||
      visiblePanels().flat().some(k=>customBodies[k]&&cardFor(k).sources.includes(src)));
    const templateOf=k=>data[k].templates;
    const manifest=k=>structuredClone(kitCache.get(k));
    const sameKit=(kit,key)=>kit.name===data[key].name&&JSON.stringify(kit.actions)===JSON.stringify(kitCache.get(key).actions);
    const isPack=kit=>keys.some(key=>sameKit(kit,key));
    const installed=key=>p.kits.some(kit=>sameKit(kit,key));
    const defaultTitle=key=>{
      const name=data[key].name;
      let title=name,i=2;
      while(taken(title))title=name+' '+i++;
      return title;
    };
    let selection='',filter='',query='',returnFocus='';
    const artFor=k=>'<span class="pk-art pk-'+k+'" aria-hidden="true">'+art[k]+'</span>';
    const badge=()=>keys.includes(p.starter)?artFor(p.starter):'<span class="bk-scenery" aria-hidden="true"></span>';
    const clearHash=()=>{if(location.hash)try{history.replaceState(null,'',location.href.split('#')[0]);}catch{}};
    function open(key=''){
      if(welcome.open)closeSetup();
      if(!key&&screen!=='packs'){filter='';query='';}
      selection=key;
      go('packs');
      (returnFocus&&!key&&work.querySelector('[data-pk-detail="'+returnFocus+'"]')||work.querySelector('h1')).focus({preventScroll:!!key});
      returnFocus='';
    }
    function list(){
      const items=keys.filter(k=>{
        const pack=data[k];
        const terms=[audience[k],roles[k],pack.name,pack.pitch,...pack.templates.flatMap(t=>[t.title,t.outcome,modules.get(t.module).def[0]])].join(' ').toLowerCase();
        return (!filter||cat(k)===filter)&&query.toLowerCase().trim().split(/\s+/).every(s=>terms.includes(s));
      });
      get('status').textContent=items.length+' template packs';
      return items.map(k=>{
        const pack=data[k];
        return btn('detail',k,artFor(k)+`<span class="pk-copy"><span class="pk-eyebrow">${audience[k]}</span>
          <strong>${esc(pack.name)}${icon('arrow')}</strong><span>${esc(pack.pitch)}</span></span>`,'pk-card');
      }).join('')||'<div class="empty"><h2>No matching packs</h2><p>Try a different task or audience.</p>'+btn('clear','','Clear filters','plain')+'</div>';
    }
    function draw(){
      const brand=root.querySelector('#rail .brand').outerHTML;
      const head='<div class="pk-head">'+brand+themeButton()+(p.live?btn('home','',icon('left')+esc(p.title),'plain'):btn('blank','',icon('plus')+'Start blank'))+'</div>';
      work.innerHTML=head+(selection?detail(selection):`
        <div class="pk-hero"><h1 tabindex="-1">Template packs</h1>
          <p>Each pack opens its own command centre with four widgets and six reusable templates.</p>
        </div>
        <div class="pk-tools"><div role="group" aria-label="Filter packs">${Object.entries({'':'All packs',...categories}).map(([k,name])=>btn('filter',k,name,'pk-filter',filter===k)).join('')}</div>
          <input type="search" id="pk-search" placeholder="Search packs or tasks" aria-label="Search packs or tasks" value="${esc(query)}">
        </div>
        <div class="pk-grid" id="pk-grid">${list()}</div>`);
    }
    function detail(key){
      const pack=data[key],kit=kitCache.get(key);
      const layout=presetLayout(key,kit.panels);
      const widget=(key,zone)=>{
        const card=cards.get(key);
        return `<li>${icon(card.symbol)}<span>${esc(card.title)}</span><small>${placementLabel(layout,key,zone)}</small></li>`;
      };
      get('status').textContent=pack.name+' pack';
      return `<div class="pk-back">${btn('all','',icon('left')+'All packs','plain')}</div>
        <div class="pk-intro">${artFor(key)}<div><span class="pk-eyebrow">${audience[key]}</span>
          <h1 tabindex="-1">${esc(pack.name)}</h1><p>${esc(pack.pitch)}</p></div></div>
        <div class="pk-split"><div class="pk-panel">
          <h2>Command centre</h2><p>${layouts[layout.type]} layout · ${views[templates[key].view]} view · 3 pinned modules</p>
          <ul>${laneOrder(layout).map(i=>kit.panels[i].map(id=>widget(id,i)).join('')).join('')}</ul>
          <label>Workspace name<input type="text" id="pk-title" required maxlength="48" value="${esc(defaultTitle(key))}"></label>
          ${btn('create',key,'Create command centre '+icon('arrow'),'cc-primary')}
          <small>Starts empty. Examples stay separate from your work.</small>
          <div class="pk-links">${btn('demo',key,'Explore example','plain')}${btn('download',key,'Download kit','plain')}</div>
          ${p.live?btn('mix',key,installed(key)?'Review installed kit':'Add to '+esc(p.title),'cc-outline'):''}
        </div><div class="pk-panel"><h2>Six work templates</h2>
          <p>Preview the questions, example answers and checklist for each task.</p>
          <div class="pk-items">${templateOf(key).map(t=>templateButton(t,'preview')).join('')}</div>
        </div></div>`;
    }
    function templateButton(t,action){
      return btn(action,t.module,symbol(t.module)+info(t.title,t.outcome)+icon('right'),'pk-option');
    }
    function preview(src){
      const t=bySource.get(src),key=roleOf.get(src);
      modal(t.title,`<div class="pk-example"><p>${esc(t.outcome)}</p>
        <dl>${t.fields.map(([a,b,privateField])=>'<dt>'+esc(a)+(privateField?' · Private':'')+'</dt><dd>'+esc(b)+'</dd>').join('')}</dl>
        <h3>Checklist</h3><ol>${t.steps.map(s=>'<li>'+esc(s)+'</li>').join('')}</ol>
        <div class="actions">${button('close','','Back','cc-outline')}${p.live?btn('use',src,'Use in '+esc(p.title),'cc-primary'):btn('first',src,'Create '+esc(data[key].name),'cc-primary')}</div></div>`);
    }
    function create(key,name){
      const input=work.querySelector('#pk-title');
      if(!name&&input){
        name=input.value.trim();
        input.setCustomValidity(!name?'Enter a workspace name.':taken(name)?'Choose another name.':'');
        if(!input.reportValidity())return false;
      }
      let n=Date.now();while(plans['desk-'+n])n++;
      const id='desk-'+n;
      register(id,key,name||defaultTitle(key));
      const desk=plans[id];
      desk.kits=[manifest(key)];
      clearHash();screen='dashboard';choose(id);
      announce(save()?'Command centre ready':'Available for this visit only');
      return true;
    }
    function launch(hash,remembered){
      if(hash==='packs'||hash.startsWith('pack-')&&keys.includes(hash.slice(5))){
        open(hash.slice(5));return true;
      }
      if(hash||plans[remembered]||!entry)return false;
      if(entry==='gallery')open();else create(entry,defaultTitle(entry));
      return true;
    }
    function available(){
      const sources=new Set(p.sources.filter(src=>!p.paused.includes(src)));
      return Array.from(sources,s=>bySource.get(s)).filter(Boolean);
    }
    function shortcuts(actions){
      if(!p.live)return '';
      const items=available();
      if(!items.length)return '';
      const active=p.rows.filter(r=>r.sheet&&r.stage!==2&&!p.paused.includes(p.sources[r.mod])).sort(byDay);
      const quick=active[0];
      const progress=quick?'<small>'+quick.sheet.done.filter(Boolean).length+' of '+quick.sheet.done.length+' steps</small>':'';
      const start=quick?btn('resume',quick.id,icon('clock')+'<span>Resume '+esc(quick.title)+'</span>','pk-resume'):
        btn('use',items[0].module,icon('file')+'<span>'+esc(items[0].title)+'</span>','pk-resume');
      return `<div class="pk-strip" role="group" aria-label="Command centre actions">
        <div class="pk-quick">${start}${progress}
          <button type="button" data-pk-pick="" title="All templates" aria-label="All templates (${items.length})">${icon('layers')}<b>Templates<span> (${items.length})</span></b></button>
        </div>
        <div class="pk-manage">${actions}</div>
      </div>`;
    }
    function picker(){
      modal('Work templates','<p>Choose a template for '+esc(p.title)+'. Each use starts a fresh draft.</p><div class="pk-items">'+
        available().map(t=>templateButton(t,'use')).join('')+'</div>'+btn('browse','','Browse all packs '+icon('arrow'),'wide-link'));
    }
    function moduleButton(){
      if(!p.live)return '';
      const t=bySource.get(p.sources[p.active]);
      return t?btn('use',t.module,icon('file')+esc(t.title)):available().length?btn('pick','',icon('file')+'Templates'):'';
    }
    function cleanSheet(sheet,src){
      const t=bySource.get(src);
      if(!sheet||!t||!Array.isArray(sheet.values)||sheet.values.length!==t.fields.length||
        !sheet.values.every(v=>typeof v==='string'&&v.length<=1500)||!Array.isArray(sheet.done)||sheet.done.length!==3||
        !sheet.done.every(v=>typeof v==='boolean'))return;
      return {values:sheet.values.slice(),done:sheet.done.slice()};
    }
    const notice={checkout:'This record is a worksheet. To count a sale and update stock, use Point of sale.',
      inventory:'This draft leaves stock unchanged. Receive goods in Inventory when they arrive.',
      pipeline:'This follow-up is a draft. Manage active leads in Leads.'};
    function editor(src,row){
      const t=bySource.get(src),m=modules.get(src);
      const values=row?.sheet.values||[],done=row?.sheet.done||[];
      const isPrivate=t.fields.some(f=>!!f[2]);
      const canShare=t.fields.some(f=>!f[2]);
      const context=lifeNumericSources[src]||p.custom;
      const other=p.rows.filter(r=>r!==row);
      dialog.classList.add('pk-editor');
      modal(t.title,`<form id="pk-form" data-source="${src}" data-record="${row?.id||''}">
        <div class="pk-form-intro"><div><span class="pk-eyebrow">${esc(m.def[0])} · ${esc(p.title)}</span><p>${esc(t.outcome)}</p></div>
        ${row?'':btn('fill','','Fill example','cc-outline')}</div>
        ${notice[src]?'<small class="pk-notice">'+esc(notice[src])+'</small>':''}
        <div class="cc-pair">${field('title','Work item',row?.title??t.title,180,true)}
        <label>Due date<input type="date" name="date" min="1000-01-01" max="9999-12-31" value="${row?.date||lifeDate()}" required></label></div>
        <div class="pk-fields">${t.fields.map(([label,example,priv],i)=>`<label><span>${esc(label)} ${priv?'<span class="pk-private">'+icon('lock')+'Private</span>':''}</span>
          <textarea name="v${i}" rows="2" maxlength="1500" placeholder="${esc(example)}">${esc(values[i])}</textarea></label>`).join('')}</div>
        ${isPrivate?'<small>Private answers stay out of share copies. Your workspace backups include them.</small>':''}
        <fieldset><legend>Checklist</legend>${t.steps.map((s,i)=>tick('c'+i,s,done[i])).join('')}</fieldset>
        <div class="cc-pair">${field('field',m.field,row?.field||'',200)}
        ${context?field('extra',context,row?.extra||'',200):''}
        ${other.length?linkPicker(other,row?.link):''}</div>
        <small>Tick all three steps to mark this item done.</small>
        <div class="pk-foot">${row?button('life-remove',row.id,'Delete item','plain'):button('close','','Cancel','plain')}
          ${canShare?btn('share','','Preview share copy'):'<small>Private worksheet</small>'}
          <button type="submit" class="cc-primary">Save item</button>
        </div></form>`);
      filterLinks(dialog.querySelector('#pk-form'),other);
      dialog.querySelector('[name=title]').focus({preventScroll:true});
    }
    function formData(form){
      const t=bySource.get(form.dataset.source);
      const payload=new FormData(form);
      return {t,payload,sheet:{values:t.fields.map((_,i)=>payload.get('v'+i).trim()),done:t.steps.map((_,i)=>payload.has('c'+i))}};
    }
    const publicFields=(t,sheet)=>t.fields.flatMap(([name,,priv],i)=>priv||!sheet.values[i]?[]:[name+'\n'+sheet.values[i]]);
    function submit(form){
      const {t,payload,sheet}=formData(form);
      const title=payload.get('title').trim();
      if(!title){form.elements.title.value='';form.reportValidity();return;}
      const src=t.module;
      const row=find(form.dataset.record)||addLifeRow(src,title);
      const date=payload.get('date');
      const complete=sheet.done.filter(Boolean).length;
      const note=publicFields(t,sheet).join('\n\n')+'\n\n'+t.steps.map((s,i)=>(sheet.done[i]?'[x] ':'[ ] ')+s).join('\n');
      Object.assign(row,{title,field:payload.get('field').trim(),date,day:lifeDay(date),note:note.trim(),sheet,
        stage:complete===3?2:complete||sheet.values.some(Boolean)?1:0,extra:payload.get('extra')?.trim()||'',link:payload.get('link')||''});
      p.paused=p.paused.filter(k=>k!==src);
      dialog.close();
      const saved=save();
      if(screen==='packs'){clearHash();go('dashboard');}else render();
      announce(saved?'Saved in '+modules.get(src).def[0]:'Available for this visit only');
    }
    function share(form){previewPublic(formData(form))}
    function learnerCopy(sheet){previewPublic({t:bySource.get('resources'),sheet})}
    function previewPublic({t,sheet}){
      const lines=publicFields(t,sheet);
      const content=[t.title,...lines].join('\n\n');
      // Construct the handout only from public fields, never from the record or DOM.
      function printable(){
        const blocks=lines.map(line=>{
          const [heading,...rest]=line.split('\n');
          return '<section><h2>'+esc(heading)+'</h2><p>'+esc(rest.join('\n'))+'</p></section>';
        });
        const practice=['resources','worksheets','revision','assessment','objectives'].includes(t.module);
        const mark=root.querySelector('#rail .brand img').outerHTML;
        const html='<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">'+
          '<meta http-equiv="Content-Security-Policy" content="default-src &apos;none&apos;;img-src data:;style-src &apos;unsafe-inline&apos;;base-uri &apos;none&apos;"><title>'+esc(t.title)+'</title>'+
          '<style>@page{margin:18mm}body{max-width:42rem;margin:2rem auto;padding:0 1.3rem;color:#171e2d;font:16px/1.48 system-ui;overflow-wrap:anywhere}header{display:flex;align-items:center;gap:8px;font-size:18px;font-weight:700}img{width:21px;height:21px}h1{margin:.6em 0;font-size:2em;line-height:1.2;letter-spacing:-.03em}h2{font-size:.88em;margin:0 0 .25rem}section{border-top:1px solid #ced4df;padding:.85rem 0;break-inside:avoid}p{margin:0;white-space:pre-wrap}hr{margin:2.1rem 0 0;border:0;border-top:1px solid #aeb8cb}@media print{body{margin:0;padding:0;font-size:11pt}}</style>'+
          '<header>'+mark+'Bengkel</header><h1>'+esc(t.title)+'</h1>'+blocks.join('')+
          (practice?'<section><h2>Working space</h2><hr><hr><hr><hr></section>':'')+'</html>';
        lifeDownload(t.module+'.html',html,'text/html');
      }
      const preview=document.createElement('dialog');
      preview.className='pk-share';
      preview.setAttribute('aria-label','Share copy');
      preview.innerHTML='<div class="dialog-head"><h2>Share copy</h2></div><p>Review the answers below. The printable page includes the Bengkel logo.</p><pre class="ob-file">'+
        esc(lines.length?content:'Fill in at least one public field first.')+'</pre><div class="actions"><button type="button" class="cc-outline">Back</button><button type="button" class="cc-primary" '+(!lines.length?'disabled':'')+'>Download text</button><button type="button" class="cc-outline pk-print" '+(!lines.length?'disabled':'')+'>Printable page</button></div>';
      preview.querySelector('.cc-outline').onclick=()=>preview.close();
      preview.querySelector('.cc-primary').onclick=()=>lifeDownload(t.module+'.txt',content+'\n','text/plain');
      preview.querySelector('.pk-print').onclick=printable;
      preview.onclose=()=>preview.remove();root.append(preview);preview.showModal();
    }
    function action(d){
      if('pkBrowse' in d){if(draft)return announce('Finish editing the layout first.');return open();}
      if('pkDetail' in d)return open(d.pkDetail);
      if('pkAll' in d){returnFocus=selection;return open();}
      if('pkHome' in d){clearHash();return go('dashboard');}
      if('pkBlank' in d){
        clearHash();
        modal('Start blank',field('pkName','Workspace name','',48,true)+'<div class="actions">'+
          button('close','','Cancel','cc-outline')+btn('empty','','Create workspace','cc-primary')+'</div>');
        dialog.querySelector('input').focus();return;
      }
      if('pkEmpty' in d){
        const input=dialog.querySelector('[name=pkName]'),name=input.value.trim();
        input.setCustomValidity(!name?'Enter a workspace name.':taken(name)?'Choose another name.':'');
        if(input.reportValidity()){register('desk-'+Date.now(),'blank',name);choose(customGroup.lastElementChild.value);save();}
        return;
      }
      if('pkCreate' in d)return create(d.pkCreate);
      if('pkFirst' in d){dialog.close();if(create(selection))editor(d.pkFirst);return;}
      if('pkDemo' in d){clearHash();screen='dashboard';return choose(d.pkDemo);}
      if('pkDownload' in d)return lifeDownload(d.pkDownload+'.kit.json',manifest(d.pkDownload));
      if('pkMix' in d){clearHash();return lifeInspect(manifest(d.pkMix));}
      if('pkFilter' in d||'pkClear' in d){
        filter=d.pkFilter||'';
        if('pkClear' in d){query='';work.querySelector('#pk-search').value='';}
        work.querySelectorAll('[data-pk-filter]').forEach(el=>el.setAttribute('aria-pressed',String(filter===el.dataset.pkFilter)));
        work.querySelector('#pk-grid').innerHTML=list();return;
      }
      if('pkPreview' in d)return preview(d.pkPreview);
      if('pkPick' in d)return picker();
      if('pkUse' in d)return editor(d.pkUse);
      if('pkResume' in d){const row=find(d.pkResume);return editor(p.sources[row.mod],row);}
      const form=dialog.querySelector('#pk-form');
      if('pkFill' in d){
        const t=bySource.get(form.dataset.source);
        t.fields.forEach(([,value],i)=>{const el=form.elements['v'+i];if(!el.value.trim())el.value=value;});
        form.elements.title.focus();return;
      }
      if('pkShare' in d)return share(form);
    }
    dialog.addEventListener('close',()=>{if(!dialog.open)dialog.classList.remove('pk-editor');});
    root.addEventListener('input',e=>{
      if(e.target.id==='pk-search'){query=e.target.value;work.querySelector('#pk-grid').innerHTML=list();}
    });
    root.addEventListener('keydown',e=>{
      if(e.target.name==='pkName'&&e.key==='Enter'&&!e.isComposing){e.preventDefault();action({pkEmpty:''});}
      if(e.target.id==='pk-title'&&e.key==='Enter'&&!e.isComposing){e.preventDefault();create(selection);}
    });
    root.addEventListener('click',e=>{
      const el=e.target.closest('button');if(el&&Object.keys(el.dataset).some(k=>k.startsWith('pk')))action(el.dataset);
    });
    root.addEventListener('submit',e=>{if(e.target.id==='pk-form'){e.preventDefault();submit(e.target);}});
    return {open,badge,canStart,draw,launch,shortcuts,editor,cleanSheet,moduleButton,manifest,isPack,learnerCopy};
  })();
