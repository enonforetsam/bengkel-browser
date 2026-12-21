'use strict';
// The only workspace data exchanged here is a validated kit, never a backup.
const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
const main=$('#main'), modal=$('#modal');
const cards=new Map(kitCatalogue.widgets.map(w=>[w.key,w]));
const checkKit=makeKitValidator(cards,new Set(kitCatalogue.modules));
const cats={business:'Business',education:'Education',creative:'Creative',productivity:'Productivity',software:'Software',other:'Other'};
const covers={student:'Study',teacher:'Classroom',tutor:'Tutoring',builder:'Software',shop:'Retail',small:'Orders',entrepreneur:'Marketing',freelance:'Client work'};
const lanes=['Main','Side','Full width'];
const escapeHTML=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
const h=escapeHTML;
const plural=(n,noun)=>`${n} ${noun}${n===1?'':'s'}`;
const option=(val,label,selected)=>`<option value="${h(val)}" ${val===selected?'selected':''}>${h(label)}</option>`;
const moduleTitle=id=>cards.get('tasks-'+id)?.title.replace(/ · tasks$/,'')||id;
const starter=id=>starters.find(k=>k.id===id);
const cover=k=>`<div class="cover ${Object.hasOwn(covers,k.cover)?k.cover:'student'}"><img src="${encodeURIComponent(k.cover)}.svg" alt=""><span>${h(cats[k.category])}</span></div>`;
const initialFilters=()=>({search:'',category:'',sort:'featured'});
let toastId,filters=initialFilters();
function message(text){
  const node=$('#message');
  node.textContent=text;
  clearTimeout(toastId);
  toastId=setTimeout(()=>node.textContent='',4000);
}
function navigate(hash,replace=false){
  if(replace)history.replaceState(null,'','#'+hash);
  if(location.hash==='#'+hash) route();
  else location.hash=hash;
}
function showError(target,err){
  target.textContent=err.message||'Something went wrong. Please try again.';
  target.scrollIntoView({block:'nearest'});
}
async function submit(form,work){
  if(form.getAttribute('aria-busy')==='true')return;
  const button=form.querySelector('[type=submit]'),error=form.querySelector('[role=alert]');
  error.textContent='';
  form.setAttribute('aria-busy','true');button.disabled=true;
  try{await work()}catch(e){showError(error,e)}
  finally{button.disabled=false;form.removeAttribute('aria-busy')}
}
function ask(title,body,label,callback,danger=false){
  modal.innerHTML=`<form><div class="spread"><h2 id="dialog-title">${h(title)}</h2><button type="button" class="ghost square" aria-label="Close">×</button></div>${body}
    <p role="alert"></p><div class="row end"><button type="button">Cancel</button><button class="${danger?'danger':'primary'}" type="submit">${h(label)}</button></div></form>`;
  const form=modal.querySelector('form');
  form.querySelectorAll('[type=button]').forEach(b=>b.onclick=()=>modal.close());
  form.onsubmit=e=>{
    e.preventDefault();submit(form,async()=>{await callback(new FormData(form));if(form.isConnected)modal.close()});
  };
  modal.showModal();
}
function saveFile(raw){
  const kit=checkKit(raw);
  const url=URL.createObjectURL(new Blob([JSON.stringify(kit,null,2)],{type:'application/json'}));
  const a=document.createElement('a');
  a.href=url;a.download=(kit.name.replace(/[^\p{L}\p{N}_-]+/gu,'-')||'Bengkel')+'.json';a.click();
  setTimeout(()=>URL.revokeObjectURL(url),3000);
}
function install(raw){
  try{sessionStorage.setItem('bengkel.market.install.v1',JSON.stringify(checkKit(raw)))}
  catch{message('Allow browser storage or download the kit to add it manually.');return}
  location.assign('/workshop/#add-kit');
}
function preview(kit){
  const tools=kit.panels.map((lane,i)=>lane.length?`<div><h3 class="label">${lanes[i]}</h3><div class="tags">${lane.map(id=>`<span>${h(cards.get(id).title)}</span>`).join('')}</div></div>`:'').join('');
  const actions=kit.actions.map((a,i)=>`<details ${i?'':'open'}><summary>${h(a.label)}</summary><div class="paper">
      <p class="label">${h(moduleTitle(a.source))}</p>${a.field?`<strong>${h(a.field)}</strong>`:''}
      ${a.note?`<p class="preserve">${h(a.note)}</p>`:''}</div></details>`).join('');
  return `${tools?`<section class="block"><h2>Workspace layout</h2>${tools}</section>`:''}
    ${actions?`<section class="block"><h2>Draft shortcuts</h2><p>Each shortcut opens an editable draft in your workshop.</p>${actions}</section>`:''}`;
}
function tile(k,draft=false){
  return `<a class="tile" href="#${draft?'draft':'kit'}/${encodeURIComponent(k.id)}">${cover(k)}
    <div class="tile-body"><div class="row sub">${draft?'Private draft':'Bengkel · Starter'}</div>
    <h2>${h(k.kit.name||'Untitled kit')}</h2><p>${h(k.description||'Continue editing your layout and shortcuts.')}</p>
    <div class="stats sub"><span>${plural(k.kit.panels.flat().length,'widget')} · ${plural(k.kit.actions.length,'shortcut')}</span><span>${draft?'Edit →':'Open →'}</span></div></div></a>`;
}
function discover(mine){
  main.innerHTML=`<div class="hero"><div class="row"><h1>${mine?'My kits':'Kit gallery'}</h1><span class="beta">Local</span></div>
    <p>${mine?'Your drafts stay in this browser. Download a kit to keep a copy.':'Choose a starter to try in your workshop, or customise it and download your own kit.'}</p></div>`;
  if(mine){
    main.insertAdjacentHTML('beforeend','<div id="drafts"></div>');
    const drafts=readDrafts();
    $('#drafts').innerHTML=`<div class="spread section-title"><h2>Drafts</h2><a href="#create" class="btn">New draft</a></div>
      ${drafts.length?`<div class="grid">${drafts.map(k=>tile(k,true)).join('')}</div>`:'<p>No saved drafts yet.</p>'}`;
    return;
  }
  main.insertAdjacentHTML('beforeend',`<div class="filters">
      <label class="search"><svg aria-hidden="true" width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="10" cy="10" r="7"/><path d="m15 15 6 6"/></svg><input aria-label="Search kits" type="search" placeholder="Search kits or tools" value="${h(filters.search)}"></label>
      <select aria-label="Category" id="category">${option('','All categories',filters.category)}${Object.entries(cats).map(([v,n])=>option(v,n,filters.category)).join('')}</select>
      <select aria-label="Sort kits" id="sort">${option('featured','Featured',filters.sort)}${option('name','Name (A–Z)',filters.sort)}${option('widgets','Most widgets',filters.sort)}</select>
    </div>
    <div class="sub" id="result-count" role="status"></div><div class="grid" id="results"></div>`);
  function display(){
    const terms=filters.search.toLowerCase().trim().split(/\s+/);
    const shown=starters.filter(k=>{
      if(filters.category&&k.category!==filters.category)return false;
      const haystack=[k.author,k.description,k.kit.name,cats[k.category],...k.kit.actions.map(a=>a.label),...k.kit.panels.flat().map(id=>cards.get(id)?.title)].join(' ').toLowerCase();
      return terms.every(t=>haystack.includes(t));
    });
    if(filters.sort==='name')shown.sort((a,b)=>a.kit.name.localeCompare(b.kit.name));
    if(filters.sort==='widgets')shown.sort((a,b)=>b.kit.panels.flat().length-a.kit.panels.flat().length);
    $('#result-count').textContent=plural(shown.length,'kit');
    $('#results').innerHTML=shown.length?shown.map(k=>tile(k)).join(''):
      '<div class="empty"><h2>No matches</h2><button id="clear">Clear search and filters</button></div>';
    if($('#clear'))$('#clear').onclick=()=>{filters=initialFilters();route()};
  }
  $('.search input').oninput=e=>{filters.search=e.target.value;display()};
  $('#category').onchange=e=>{filters.category=e.target.value;display()};
  $('#sort').onchange=e=>{filters.sort=e.target.value;display()};
  display();
}
function detail(id){
  const k=starter(id);
  if(!k)throw Error('This starter is unavailable. Choose another kit from the gallery.');
  checkKit(k.kit);
  document.title=k.kit.name+' · Bengkel';
  main.innerHTML=`<a class="crumb" href="#discover">← All kits</a><div class="columns">
    <aside class="panel">${cover(k)}<div class="stack padded">
    <h1>${h(k.kit.name)}</h1><div class="sub">Bengkel · Starter</div>
    <p class="preserve">${h(k.description)}</p>
    <button class="primary" id="install">Add to workshop</button>
    <div class="row equal"><button id="download">Download kit</button><button id="share">Copy link</button></div>
    <button id="remix">Use as starting point</button>
    </div></aside>
    <div class="stack"><p class="notice">These tools and drafts work locally. You can check the layout before adding it. Kits can’t run code or access accounts.</p>
    ${preview(k.kit)}</div></div>`;
  $('#install').onclick=()=>install(k.kit);
  $('#download').onclick=()=>saveFile(k.kit);
  $('#share').onclick=async()=>{
    try{await navigator.clipboard.writeText(location.href);message('Kit link copied.')}
    catch{ask('Share this kit',`<label>Kit link<input readonly value="${h(location.href)}"></label>`,'Done',()=>{});modal.querySelector('input').select()}
  };
  $('#remix').onclick=()=>startDraft(k);
}
function route(){
  if(modal.open)modal.close();
  const [page='discover',id='']=location.hash.slice(1).split('/');
  document.title='Kit gallery · Bengkel';
  $$('[data-nav]').forEach(a=>a.setAttribute('aria-current',a.dataset.nav===(page||'discover')?'page':'false'));
  $('#create').hidden=page==='draft'||page==='create';
  window.scrollTo(0,0);
  main.focus({preventScroll:true});
  try{
    if(page==='kit'&&/^[a-z0-9_-]+$/i.test(id))detail(id);
    else if(page==='create'||page==='layout')newKit(page==='layout');
    else if(page==='draft')editKit(id);
    else discover(page==='mine');
  }catch(e){
    main.innerHTML=`<div class="empty"><h2>Couldn’t open this kit</h2><p role="alert">${h(e.message)}</p>
      <div class="row"><button id="retry">Retry</button><a class="btn" href="#discover">Back to gallery</a></div></div>`;
    $('#retry').onclick=()=>route();
  }
}
$('#theme').onclick=()=>window.BengkelTheme.open();
window.addEventListener('hashchange',()=>route());
window.addEventListener('pageshow',e=>{if(e.persisted)route()});
route();
