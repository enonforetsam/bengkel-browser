'use strict';
// Separate local drafts avoid ever reading a workspace backup or private record.
const draftPrefix='bengkel.market.draft.';
const unsaved=new Map();
function readDrafts(){
  const items=new Map();
  try{
    for(const key of Object.keys(localStorage)){
      if(!key.startsWith(draftPrefix))continue;
      try{
        const d=JSON.parse(localStorage.getItem(key));
        if(key===draftPrefix+d.id&&d.kit?.format==='bengkel.kit/1')items.set(d.id,d);
      }catch{}
    }
  }catch{}
  for(const [id,d] of unsaved)items.set(id,d);
  return [...items.values()].sort((a,b)=>b.modified-a.modified);
}
function saveDraft(d){
  d.modified=Date.now();
  try{
    localStorage.setItem(draftPrefix+d.id,JSON.stringify(d));
    unsaved.delete(d.id);
    return 'Draft saved on this device';
  }catch{
    unsaved.set(d.id,d);
    return 'Storage unavailable. Download your kit before leaving.';
  }
}
function dropDraft(id){
  unsaved.delete(id);
  try{localStorage.removeItem(draftPrefix+id)}catch{}
}
function startDraft(example,replace=false){
  const original=example?checkKit(example.kit):null;
  const d={
    id:Array.from(crypto.getRandomValues(new Uint32Array(3)),n=>n.toString(36)).join('-'),
    kit:original||{format:'bengkel.kit/1',name:'',panels:[[],[],[]],actions:[]},
    author:'',
    category:example?.category||'business',cover:example?.cover||'shop',
    description:example?.description||'',step:0
  };
  if(original?.name==='Shared layout')d.kit.name='';
  saveDraft(d);navigate('draft/'+d.id,replace);
}
function newKit(layout){
  if(!layout){
    const untouched=readDrafts().find(d=>!d.kit.name&&!d.description&&!d.author&&!d.kit.actions.length&&!d.kit.panels.flat().length&&d.cover==='shop'&&d.category==='business');
    if(untouched){untouched.step=0;saveDraft(untouched);return navigate('draft/'+untouched.id,true)}
    return startDraft(null,true);
  }
  const key='bengkel.market.layout.v1';
  const raw=sessionStorage.getItem(key);
  if(!raw)throw Error('Open Create kit from layout in the workshop to send a fresh layout.');
  const kit=checkKit(JSON.parse(raw));
  sessionStorage.removeItem(key);
  kit.actions=[];kit.name='Shared layout';
  startDraft({kit},true);message('Only the widget layout was copied.');
}
function editKit(id){
  const draft=readDrafts().find(d=>d.id===id);
  if(!draft)throw Error('This draft is no longer available in this browser.');
  const d=draft,kit=d.kit;
  let step=d.step||0,query='',lane=0,dirty=false;
  const names=['Details','Widgets','Shortcuts','Preview'];
  const ids=()=>kit.panels.flat();
  const btn=(attr,label,style='')=>`<button type="button" ${attr} class="${style}">${label}</button>`;
  const moveButton=(key,index,change,what)=>btn(`data-move="${key}:${index}:${change}" aria-label="Move ${h(what)} ${change<0?'up':'down'}"`,change<0?'↑':'↓','square ghost');
  const field=(name,label,value,len,placeholder='',multiline=false)=>`<label>${h(label)}
    ${multiline?`<textarea data-field="${name}" rows="3" maxlength="${len}" placeholder="${h(placeholder)}">${h(value)}</textarea>`:
    `<input data-field="${name}" maxlength="${len}" value="${h(value)}" placeholder="${h(placeholder)}">`}</label>`;
  function stash(){
    d.step=step;
    const status=saveDraft(d);
    if($('#saved'))$('#saved').textContent=status;
  }
  function details(){
    return `<h2>Describe your kit</h2>
      <div class="row"><button type="button" id="starter">Start from an example</button><button type="button" id="import">Import kit file</button><input hidden id="kit-file" type="file" accept=".json,application/json"></div>
      ${field('name','Kit name',kit.name,48,'e.g. Weekend bakery')}
      ${field('description','Description (optional)',d.description,240,'Plan Saturday orders, ingredients and pickup times.',true)}
      <div class="pair">${field('author','Creator (optional)',d.author,40,'Name or studio')}
      <label>Category<select data-field="category">${Object.entries(cats).map(([v,n])=>option(v,n,d.category)).join('')}</select></label></div>
      <fieldset><legend>Cover illustration</legend><div class="swatches">${Object.entries(covers).map(([k,title])=>
        `<button type="button" data-cover="${k}" aria-pressed="${d.cover===k}"><img src="${k}.svg" alt="">${h(title)}</button>`).join('')}</div></fieldset>`;
  }
  function library(){
    const matching=kitCatalogue.widgets.filter(w=>[w.title,...w.sources.map(moduleTitle)].join(' ').toLowerCase().includes(query.toLowerCase().trim()));
    return matching.map(w=>{
      const selected=ids().includes(w.key);
      return `<button type="button" data-widget="${h(w.key)}" aria-pressed="${selected}"><span>${h(w.title)}</span><b aria-hidden="true">${selected?'✓':'＋'}</b></button>`;
    }).join('')||'<p>No widgets match. Try another search.</p>';
  }
  function arrangement(){
    return kit.panels.map((list,i)=>`<section class="lane"><h3>${lanes[i]}</h3>
      ${list.map((key,n)=>{
        const title=cards.get(key).title;
        return `<div class="line-item"><span>${h(title)}</span><div class="row">
        <select aria-label="Move ${h(title)} to section" data-lane="${key}">${lanes.map((val,l)=>option(l,val,i)).join('')}</select>
        ${n?moveButton(i,n,-1,title):''}${n<list.length-1?moveButton(i,n,1,title):''}
        ${btn(`data-remove="${key}" aria-label="Remove ${h(title)}"`,'×','square ghost')}</div></div>`;
      }).join('')||'<p class="sub">No widgets in this section.</p>'}</section>`).join('');
  }
  function widgets(){
    return `<h2>Pick your widgets</h2><p>Choose a section, then select the tools you want to use. You can move them afterwards.</p>
      <div class="widget-controls"><label>Add to<select id="lane">${lanes.map((v,n)=>option(n,v,lane)).join('')}</select></label>
      <label>Search widgets<input type="search" id="lookup" placeholder="Try stock or lesson" value="${h(query)}"></label></div>
      <div class="library" id="library">${library()}</div><h2>Layout</h2><div id="arrangement">${arrangement()}</div>`;
  }
  function shortcuts(){
    return `<h2>Draft shortcuts</h2><p>Turn a task you repeat into a reusable starting point. Each shortcut opens an editable draft in a tool you choose.</p>
      ${kit.actions.map((a,i)=>`<section class="action stack">
        <div class="spread"><h3>Shortcut ${i+1}</h3><div class="row">${i?moveButton('a',i,-1,'shortcut '+(i+1)):''}${i<kit.actions.length-1?moveButton('a',i,1,'shortcut '+(i+1)):''}${btn(`data-drop="${i}"`,'Remove','ghost')}</div></div>
        ${field(i+'.label','Shortcut name',a.label,60,'Confirm a collection time')}
        <div class="pair"><label>Opens in<select data-field="${i}.source">${kitCatalogue.modules.map(m=>option(m,moduleTitle(m),a.source)).join('')}</select></label>
        ${field(i+'.field','Starting value (optional)',a.field,70,'Weekend orders')}</div>
        ${field(i+'.note','Draft text (optional)',a.note,1600,'Customer reference →\nPickup time →\n[ ] Confirm the collection point.',true)}
      </section>`).join('')}
      ${kit.actions.length<12?btn('id="add-action"','＋ Add shortcut'):'<p>All 12 shortcuts are in use.</p>'}`;
  }
  function summary(){
    return `<div class="panel">${cover(d)}<div class="padded stack"><div class="label">Kit preview</div>
      <h2 id="kit-title">${h(kit.name||'Untitled kit')}</h2><span id="byline" class="sub">${d.author?'By '+h(d.author):'Private draft'}</span>
      <p class="preserve" id="pitch">${h(d.description||'Your description will appear here.')}</p>
      <p class="sub" id="counts">${plural(ids().length,'widget')} · ${plural(kit.actions.length,'shortcut')}</p>
      ${step===3?btn('id="try-kit"','Try in workshop'):''}${btn('id="export"','Download kit file')}${btn('id="discard"','Discard draft','ghost')}</div></div>`;
  }
  function confirm(){
    return `<h2>Check your kit</h2><p>Try the kit in your workshop or download a copy to share.</p>
      ${preview(kit)}<div class="notice">The file includes your kit name, widget layout and shortcut text. Check for private details before sharing. The cover, category, creator and description stay in this browser.</div>`;
  }
  function validate(){
    if(!kit.name.trim())return [0,'name','Give your kit a name.'];
    if(!ids().length&&!kit.actions.length)return [1,'','Choose a widget or add a draft shortcut.'];
    const missing=kit.actions.findIndex(a=>!a.label.trim());
    if(missing!==-1)return [2,missing+'.label','Name each shortcut or remove the empty one.'];
    try{checkKit(kit)}catch(e){return [step,'',e.message]}
  }
  function issue([n,field,why]){
    if(step!==n)draw(n);
    $$('[aria-invalid]').forEach(field=>field.removeAttribute('aria-invalid'));
    const target=field?$(`[data-field="${field}"]`):$('#lookup');
    if(target){
      target.setAttribute('aria-invalid','true');
      target.setAttribute('aria-describedby','issue');
      target.closest('label').after($('#issue'));target.focus();
    }
    showError($('#issue'),new Error(why));
  }
  function next(n){
    if(n===3){
      const problem=validate();
      if(problem)return issue(problem);
    }
    draw(n);main.focus({preventScroll:true});scrollTo(0,0);
  }
  function draw(newStep){
    step=newStep;
    document.title='Create kit · Bengkel';
    main.innerHTML=`<div class="spread editor-head"><h1>Create kit</h1><a class="crumb" href="#mine">My kits →</a></div>
      <div class="steps">${names.map((name,i)=>btn(`data-step="${i}" aria-current="${i===step?'step':'false'}"`,`<b>${i+1}</b> ${name}`)).join('')}</div>
      <div class="editor-grid"><form id="editor" class="editor stack">
      ${[details,widgets,shortcuts,confirm][step]()}
      <p id="issue" role="alert"></p>
      <div class="spread"><div class="row">${step?btn('id="back"','Back'):''}<span id="saved" class="sub"></span></div>
      <button type="submit" class="primary">${step===3?'Done':(step===2?'Preview kit':'Next · '+names[step+1])}</button></div>
      </form><aside id="summary">${summary()}</aside></div>`;
    stash();
    $('#editor').onsubmit=e=>{
      e.preventDefault();
      if(step!==3)return next(step+1);
      const problem=validate();
      if(problem)return issue(problem);
      stash();
      navigate('mine',true);
    };
    const root=$('.editor-grid');
    root.oninput=e=>{
      const el=e.target,key=el.dataset.field;
      if(el.id==='lookup'){query=el.value;$('#library').innerHTML=library();return}
      if(el.id==='lane'){lane=+el.value;return}
      if(!key)return;
      if(key.includes('.')){
        const [n,k]=key.split('.');kit.actions[n][k]=el.value;
      }else if(key==='name')kit.name=el.value;
      else d[key]=el.value;
      el.removeAttribute('aria-invalid');$('#issue').textContent='';
      if(step===0){
        if(key==='name')$('#kit-title').textContent=kit.name||'Untitled kit';
        else if(key==='description')$('#pitch').textContent=d.description||'Your description will appear here.';
        else if(key==='author')$('#byline').textContent=d.author?'By '+d.author:'Private draft';
        else $('#summary').innerHTML=summary();
      }
      dirty=true;stash();
    };
    root.onchange=e=>{
      const el=e.target;
      if(el.dataset.lane){
        const key=el.dataset.lane;
        const old=kit.panels.find(list=>list.includes(key));old.splice(old.indexOf(key),1);kit.panels[+el.value].push(key);
        syncLayout();$(`[data-lane="${key}"]`).focus();
      }
    };
    function syncLayout(){
      const scroll=$('#library').scrollTop;
      $('#library').innerHTML=library();$('#library').scrollTop=scroll;
      $('#arrangement').innerHTML=arrangement();$('#summary').innerHTML=summary();
      $('#issue').textContent='';dirty=true;stash();
    }
    root.onclick=e=>{
      const b=e.target.closest('button[type=button]');if(!b)return;
      const a=b.dataset;
      if(b.id==='back')return next(step-1);
      if(b.id==='discard')return ask('Discard this draft?','<p>This removes the draft from this browser. Downloaded files stay on your device.</p>','Discard',()=>{dropDraft(id);navigate('mine',true)},true);
      if(b.id==='try-kit')return install(kit);
      if(b.id==='export'){
        const problem=validate();
        if(problem)return issue(problem);
        return saveFile(kit);
      }
      if(a.cover){
        d.cover=a.cover;$$('[data-cover]').forEach(x=>x.setAttribute('aria-pressed',String(x===b)));
        $('#summary').innerHTML=summary();dirty=true;stash();return;
      }
      if(a.widget||a.remove){
        const key=a.widget||a.remove;
        const list=kit.panels.find(x=>x.includes(key));
        if(list)list.splice(list.indexOf(key),1);else kit.panels[lane].push(key);
        syncLayout();
        if(a.widget)$(`[data-widget="${key}"]`).focus({preventScroll:true});
        else $('#lookup').focus({preventScroll:true});
        return;
      }
      if(a.move){
        const [key,i,change]=a.move.split(':'),arr=key==='a'?kit.actions:kit.panels[+key],j=+i+Number(change);
        [arr[i],arr[j]]=[arr[j],arr[i]];
        if(key==='a')draw(step);else syncLayout();
        $(`[data-move="${key}:${j}:${-change}"]`)?.focus({preventScroll:true});return;
      }
      if(b.id==='add-action'){
        const source=ids().flatMap(x=>cards.get(x).sources)[0]||'quotes';
        kit.actions.push({label:'',source,field:'',note:''});
        draw(step);$(`[data-field="${kit.actions.length-1}.label"]`).focus();return;
      }
      if(a.drop!==undefined){
        const remove=()=>{kit.actions.splice(+a.drop,1);draw(step)};
        if(Object.values(kit.actions[a.drop]).filter(Boolean).length>1)
          return ask('Remove this shortcut?','<p>This removes its draft text from the kit.</p>','Remove',remove,true);
        return remove();
      }
      if(b.id==='starter'){
        ask('Start from an example',`<label>Example kit<select name="example">${starters.map(k=>option(k.id,k.kit.name)).join('')}</select></label>
          <p>This opens a separate draft. Your existing work stays in My kits.</p>`,'Create from example',data=>copyExample(starter(data.get('example'))));
      }
      if(b.id==='import')$('#kit-file').click();
    };
    function copyExample(example){
      if(!dirty&&!kit.name&&!ids().length&&!kit.actions.length&&!d.author&&!d.description)dropDraft(id);
      startDraft(example,true);
    }
    if($('#kit-file'))$('#kit-file').onchange=async e=>{
      const file=e.target.files[0];if(!file)return;
      const warning=$('#issue');
      try{
        if(file.size>160000)throw Error('Choose a kit under 160 KB.');
        const imported=checkKit(JSON.parse(await file.text()));
        if(warning.isConnected)copyExample({kit:imported});
      }catch{showError(warning,new Error('Choose a valid Bengkel kit. Private backups cannot be imported here.'))}
      e.target.value='';
    };
    $$('[data-step]').forEach(b=>b.onclick=()=>next(+b.dataset.step));
  }
  draw(step);
}
