  // The centre owns the records. Individual module views and child pages own
  // only their layout, widget preferences, and page text. IDs never use titles.
  let currentPage='';
  const isChild=id=>typeof id==='string'&&/^page-[a-f0-9]{32}$/.test(id);
  const pageKey=()=>screen==='records'?p.sources[p.active]||'all':screen==='page'?currentPage:'';
  const newPageDesk=()=>({panels:[[],[],[]],settings:{},layout:readLayout({type:'grid',background:'plain'},[])});
  function pageDesk(){
    const id=pageKey();
    return id?(p.pages[id]??=newPageDesk()):p;
  }
  function pageTitle(id){
    return !id?p.title:id==='all'?'All work':p.pages[id]?.title||modules.get(id)?.def[0]||'Page';
  }
  const pageTools={'@browse':'Kit gallery','@create':'Create kit','@packs':'Template packs','@studio':'Project studio','@runs':'Agent runs','@data':'Data & kits'};
  function checkPages(cfg){
    if(cfg.pages===undefined)return;
    const pages=cfg.pages,roots=new Set(['','all',...cfg.sources]);
    if(!pages||Array.isArray(pages)||typeof pages!=='object')throw Error('Invalid pages');
    // Follow each chain once. A corrupt backup cannot introduce recursive navigation.
    const checked=new Set(roots);
    for(const [id,desk] of Object.entries(pages)){
      if(!id||!roots.has(id)&&!isChild(id)||!Array.isArray(desk?.panels)||desk.panels.length!==3||
         !desk.panels.every(Array.isArray))throw Error('Invalid page layout');
      const keys=desk.panels.flat();
      if(new Set(keys).size!==keys.length||!keys.every(k=>typeof k==='string'&&cardFor(k)&&
        cardFor(k).sources.every(src=>roots.has(src))))throw Error('Invalid page widgets');
      if(!isChild(id))continue;
      if(!validCentreName(desk.title)||typeof desk.parent!=='string'||
         typeof desk.note!=='string'||desk.note.length>20000)throw Error('Invalid page');
      const path=new Set();
      for(let k=id;!checked.has(k);k=pages[k].parent){
        if(!isChild(k)||!Object.hasOwn(pages,k)||path.has(k))throw Error('Invalid page parent');
        path.add(k);
      }
      path.forEach(k=>checked.add(k));
    }
  }
  function loadPages(cfg){
    checkPages(cfg);
    for(const [id,desk] of Object.entries(cfg.pages||{})){
      const panels=desk.panels,settings={};
      for(const key of panels.flat())if(desk.settings?.[key])settings[key]=cleanSettings(desk.settings[key]);
      p.pages[id]={panels,settings,layout:readLayout(desk.layout,panels)};
      if(isChild(id)){
        Object.assign(p.pages[id],{parent:desk.parent,title:desk.title.trim(),note:desk.note});
        if(!desk.parent&&['@pinned','@more'].includes(desk.section))p.pages[id].section=desk.section;
      }
    }
    if(Array.isArray(cfg.railOrder))p.railOrder=railKeys(cfg.railOrder);
    for(const [id,glyph] of Object.entries(cfg.pageIcons||{})){
      if((id==='all'||p.sources.includes(id)||Object.hasOwn(pageTools,id)||Object.hasOwn(p.pages,id))&&
          badgePicker.has(glyph))p.pageIcons[id]=glyph;
    }
  }
  function pagePath(id){
    const parts=[];
    while(id){
      parts.push(id);
      id=p.pages[id]?.parent;
    }
    return parts.reverse();
  }
  function openPage(id){
    if(!id)return go('dashboard');
    if(isChild(id)&&p.pages[id])return go('page',-1,id);
    if(id==='all'||p.sources.includes(id))go('records',moduleIndex(id));
  }
  function updatePageHistory(to,index,child){
    if(lifeFollowingLink)return;
    const id=pageKey();
    const next=to==='page'?child:to==='records'?p.sources[index??p.active]||'all':'';
    // Keep the previous module in Back history when opening one of its children.
    // Fresh centre links and the gallery's own hash keep their original behaviour.
    const nested=location.hash.startsWith('#centre-')&&location.hash.includes('/');
    if(!nested&&!child&&!currentPage&&(!next||next==='all'))return;
    const address=key=>'#centre-'+p.key+(key?'/'+key:'');
    try{
      if(next&&id!==next&&location.hash!==address(id))history.replaceState(null,'',address(id));
      if(location.hash!==address(next))history.pushState(null,'',address(next));
    }catch{} // Some offline file viewers block history changes.
  }

  function updateRailCentre(){
    const name=person.options[person.selectedIndex].textContent;
    get('persona').innerHTML=centreBadge(p.appearance,true)+'<strong>'+esc(name)+'</strong>'+icon('switcher');
    const trigger=nav.querySelector('[data-rail-centre]');
    if(trigger)trigger.innerHTML=railCentreImage();
  }
  const railCentreImage=()=>p.appearance.glyph||p.appearance.logo||p.appearance.mark||p.appearance.emoji?
    centreBadge(p.appearance,true):icon('home');
  function pageImage(id){
    const glyph=p.pageIcons[id],m=modules.get(id);
    if(glyph)return badgePicker.image(glyph);
    return icon(m?moduleIcons[m.role][m.index]:({'@browse':'shop','@create':'plus','@packs':'templates','@studio':'board','@runs':'runFlow','@data':'box',all:'layers'})[id]||'file');
  }
  function pageIconButton(id){
    const name=id?pageTools[id]||pageTitle(id):'Command centre';
    const action=id?'data-page-icon="'+id+'"':'data-rail-centre';
    return '<button type="button" class="pg-icon" '+action+' aria-haspopup="dialog" aria-expanded="false" '+
      'title="'+(draft?'Finish editing the layout to change icons':'Change icon')+'" aria-label="Change icon for '+esc(name)+'" '+
      (draft?'disabled':'')+'>'+(id?pageImage(id):railCentreImage())+'</button>';
  }
  function changePageIcon(trigger){
    if(draft)return;
    const id=trigger.dataset.pageIcon,owner=p;
    badgePicker.open(trigger,{glyph:p.pageIcons[id]},glyph=>{
      if(p!==owner||!trigger.isConnected)return 'This page has changed. Reopen the picker.';
      const icons={...p.pageIcons};
      if(glyph)icons[id]=glyph;
      else delete icons[id];
      if(!storePages(p.pages,icons)){
        return lifeProblem||'Could not save this icon. Try again.';
      }
      // Do not re-render open record forms or in-progress widget controls.
      root.querySelectorAll('[data-page-icon="'+id+'"],[data-page-mark="'+id+'"]').forEach(el=>el.innerHTML=pageImage(id));
      announce(glyph?'Icon updated':'Original icon restored');
    },'Choose icon for '+(pageTools[id]||pageTitle(id)));
  }

  const foldedPages=new WeakMap();
  function folded(){
    if(!foldedPages.has(p))foldedPages.set(p,new Set());
    return foldedPages.get(p);
  }
  function pageMenu(){
    closeRailActions?.();
    const here=pageKey(),children=new Map();
    for(const key of railKeys()){
      if(p.paused.includes(key))continue;
      const parent=railGroup(key);
      if(!children.has(parent))children.set(parent,[]);
      children.get(parent).push(key);
    }
    function row(id,label,action,value,current=false,depth=0){
      const toggle=children.has(id)&&id?'<button type="button" class="pg-fold" data-page-fold="'+id+'" '+
        'aria-expanded="'+!folded().has(id)+'" aria-label="Subpages of '+esc(label)+'">'+icon('right')+'</button>':'';
      const grip=!draft&&(isChild(id)||modules.has(id))?railGrip(id,label):'';
      return '<div class="pg-row" data-rail-id="'+id+'" style="--pg-depth:'+Math.min(4,depth)+'">'+pageIconButton(id)+
        button(action,value,'<span>'+esc(label)+'</span>','entry',current)+toggle+(draft?'':railActions(id,label))+grip+'</div>';
    }
    function branch(parent,level=0){
      if(folded().has(parent))return '';
      const stack=[];
      function descend(key,depth){
        const next=children.get(key)||[];
        for(let i=next.length-1;i>=0;i--)stack.push({id:next[i],depth});
      }
      descend(parent,level);
      let html='';
      while(stack.length){
        const {id,depth}=stack.pop();
        html+=isChild(id)?row(id,pageTitle(id),'page-open',id,here===id,depth):
          row(id,id==='runs'?'Code agent runs':pageTitle(id),'module',moduleIndex(id),here===id,depth);
        if(!folded().has(id))descend(id,depth+1);
      }
      return html;
    }
    const section=id=>children.has(id)?'<div class="rail-heading" data-rail-group="'+id+'">'+railGroups[id]+'</div>'+branch(id):'';
    nav.innerHTML=row('','Command centre','desk','',screen==='dashboard')+
      row('all','All work','module',-1,here==='all')+branch('all',1)+
      (marketHosted?row('@browse',pageTools['@browse'],'market','browse')+row('@create',pageTools['@create'],'market','create'):'')+
      row('@packs',pageTools['@packs'],'pk-browse','',screen==='packs')+
      row('@studio',pageTools['@studio'],'life-studio','',screen==='studio')+
      row('@runs',pageTools['@runs'],'run','open')+row('@data',pageTools['@data'],'life-data','')+
      section('@pinned')+section('@more')+
      button('modules','',icon('plus')+'Add module','entry plus-module')+
      section('')+button('page-new','',icon('plus')+'New page','entry pg-add')+
      button('newdesk','',icon('addDesk')+'New workspace','entry');
    const place=get('place');
    place.classList.toggle('pg-breadcrumb',!!here);
    if(!here)return;
    const path=['',...pagePath(here)];
    place.innerHTML=path.map((id,i)=>{
      const title=esc(id?pageTitle(id):'Command centre');
      if(!id&&path.length>2)return '<button type="button" data-page-open="" class="pg-up pg-home" aria-label="Command centre" title="Command centre">'+icon('home')+'</button>'+icon('right');
      return i===path.length-1?'<span aria-current="page">'+title+'</span>':
        button('page-open',id,title,'pg-up')+icon('right');
    }).join('');
    place.scrollLeft=place.scrollWidth;
  }
  function newPageButton(id){
    return '<button type="button" data-page-new="'+id+'" class="cc-outline" title="'+
      (id?'New subpage':'New page')+'">'+icon('file')+'<span>'+(id?'New subpage':'New page')+'</span></button>';
  }
  function pageHeading(id){
    const title=esc(pageTitle(id)),child=isChild(id);
    if(draft)return '<div class="bk-identity"><div><h1>Edit layout</h1><p>'+title+'</p></div></div>';
    return '<div class="bk-identity pg-identity">'+pageIconButton(id)+'<div><h1>'+
      (child?button('page-edit',id,'<span>'+title+'</span>'+icon('pencil'),'pg-name'):title)+'</h1>'+
      (child?'':'<p>'+esc(p.title)+'</p>')+'</div></div>';
  }
  function pageLinks(id){
    const keys=railKeys().filter(k=>isChild(k)&&p.pages[k].parent===id);
    const note=p.pages[id]?.note;
    let html=note?'<div class="pg-note">'+esc(note)+'</div>':'';
    if(keys.length)html+='<nav class="pg-links" aria-label="Pages">'+keys.map(key=>
      button('page-open',key,'<i data-page-mark="'+key+'">'+pageImage(key)+'</i><span>'+esc(pageTitle(key))+'</span>'+icon('right'),'pg-link')
    ).join('')+'</nav>';
    if(isChild(id)&&!note&&!keys.length&&!visiblePanels().flat().length){
      html+='<div class="pg-empty"><h2>Start with a note, widget or subpage</h2>'+
        button('page-edit',id,icon('pencil')+'Write a note','plain')+'</div>';
    }
    return html;
  }

  function editPage(id,parent){
    if(draft){announce('Finish editing the layout first.');return}
    const previous=p.pages[id],owner=p;
    const current=previous?.parent??parent;
    const choices=['','all',...p.sources,...Object.keys(p.pages).filter(isChild)].filter(k=>
      (!p.paused.includes(k)||k===current)&&(!id||!pagePath(k).includes(id)));
    const locations=choices.map(k=>'<option value="'+k+'" '+(k===current?'selected':'')+'>'+
      esc(k?pagePath(k).map(pageTitle).join(' / '):'Command centre')+'</option>').join('');
    modal(previous?'Edit page':parent?'New subpage':'New page',
      '<form class="pg-editor">'+field('title','Page name',previous?.title||'',48,true)+
      '<label>Inside<select name="parent">'+locations+'</select></label>'+
      '<label>Note (optional)<textarea name="note" rows="4" maxlength="20000" placeholder="Write a note for this page">'+
      esc(previous?.note)+'</textarea></label><small role="alert"></small><div class="actions">'+
      (previous?button('page-remove',id,'Delete page','plain'):'')+button('close','','Cancel','plain')+
      '<button type="submit" class="cc-primary">'+(previous?'Save changes':'Create page')+'</button></div></form>');
    const form=dialog.querySelector('.pg-editor');
    form.elements.title.focus();
    form.onsubmit=event=>{
      event.preventDefault();
      const fields=new FormData(form),title=fields.get('title').trim(),target=fields.get('parent');
      const error=message=>form.querySelector('[role=alert]').textContent=message;
      if(!title){form.elements.title.focus();return error('Enter a page name.');}
      if(p!==owner||!choices.includes(target))return error('The workspace changed. Reopen this page.');
      const key=id||'page-'+lifeId();
      const next={...(previous||newPageDesk()),title,parent:target,note:fields.get('note').trim()};
      if(previous&&previous.parent!==target)delete next.section;
      if(!storePages({...p.pages,[key]:next}))return error(lifeProblem||'Could not save this page.');
      pagePath(target).forEach(k=>folded().delete(k));
      openPage(key);
      announce(previous?'Page updated':'Page created');
    };
  }
  function storePages(pages,pageIcons=p.pageIcons,railOrder=p.railOrder,pins=p.pins){
    const previous={pages:p.pages,pageIcons:p.pageIcons,railOrder:p.railOrder,pins:p.pins};
    Object.assign(p,{pages,pageIcons,railOrder,pins});
    if(save())return true;
    Object.assign(p,previous);
    if(lifeStore.desks[p.key])Object.assign(lifeStore.desks[p.key].config,previous,{pins:p.pins.map(i=>p.sources[i])});
    return false;
  }
  function removePage(id){
    const page=p.pages[id];
    if(!page||!isChild(id))return;
    modal('Delete this page?', '<p>The note and layout for <b>'+esc(page.title)+'</b> will be deleted. Its subpages will move up one level. Workspace records will stay in All work.</p>'+
      '<div class="actions">'+button('close','','Cancel','plain')+button('page-delete',id,'Delete page','cc-primary')+'</div>');
    dialog.querySelector('[data-page-delete]').onclick=()=>{
      const pages={...p.pages},icons={...p.pageIcons};
      for(const [key,desk] of Object.entries(pages))if(desk.parent===id)pages[key]={...desk,parent:page.parent,section:page.section};
      delete pages[id];delete icons[id];
      if(!storePages(pages,icons,p.railOrder.filter(key=>key!==id)))return modal('Could not delete page','<p>'+esc(lifeProblem)+'</p>');
      if(pageKey()===id)openPage(page.parent);
      else{
        dialog.close();
        pageMenu();
        refreshPageLinks();
        nav.querySelector('.entry[aria-pressed="true"]')?.focus({preventScroll:true});
      }
      announce('Page deleted');
    };
  }
  root.addEventListener('click',e=>{
    const trigger=e.target.closest('button');
    if(!trigger)return;
    const d=trigger.dataset;
    if('pageIcon' in d)return changePageIcon(trigger);
    if('pageNew' in d)return editPage('',d.pageNew);
    if(d.pageEdit)return editPage(d.pageEdit);
    if(d.pageRemove)return removePage(d.pageRemove);
    if('pageOpen' in d)return openPage(d.pageOpen);
    if(d.pageFold){
      const hidden=folded(),id=d.pageFold;
      if(hidden.has(id))hidden.delete(id);else hidden.add(id);
      pageMenu();
      nav.querySelector('[data-page-fold="'+id+'"]')?.focus({preventScroll:true});
    }
  });
