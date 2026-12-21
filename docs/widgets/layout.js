  // Layout preferences belong to the workspace. The three portable kit lanes stay intact.
  // Existing pond desks follow the theme. A deliberate Koi pond choice can pin it.
  const backgrounds={pond:'Theme',koi:'Koi pond',lake:'KL lake',plain:'Plain',custom:'My photo'};
  function syncBackgroundChoices(){
    // Appearance can be changed while either background picker is open.
    for(const chooser of document.querySelectorAll('#cc-body select[data-background],#cc-dialog .pc-scenes')){
      const menu=chooser.matches('select');
      const option=key=>chooser.querySelector(menu?'option[value='+key+']':'[data-scene-choice='+key+']');
      const pinned=menu?chooser.value==='koi':option('koi').getAttribute('aria-pressed')==='true';
      const separate=pinned||document.documentElement.hasAttribute('data-motif');
      option('koi').hidden=!separate;
      option('pond').lastChild.textContent=separate?backgrounds.pond:backgrounds.koi;
    }
  }
  window.addEventListener('bengkel-themechange',syncBackgroundChoices);
  const layouts={left:'Wide left',even:'Equal',right:'Wide right',grid:'Free grid'};
  const spanNames={2:'One third',3:'Half',4:'Two thirds',6:'Full width'};
  const layoutDefaults={
    student:{type:'grid',top:true},
    teacher:{type:'even'},
    tutor:{type:'left'},
    builder:{type:'grid',spans:{review:4,tests:2,requests:3,usage:3}},
    shop:{type:'left'},
    small:{type:'right',top:true},
    entrepreneur:{type:'left',top:true},
    freelance:{type:'grid',top:true,spans:{scope:3,balance:3,hours:6}}
  };
  const customBodies={
    study:studentWidget,reading:studentWidget,due:studentWidget,revision:studentWidget,
    classroom:teacherWidget,handouts:teacherWidget,assessment:teacherWidget,catchup:teacherWidget,
    timetable:tutorWidget,lesson:tutorWidget,availability:tutorWidget,fees:tutorWidget,
    batches:commerceWidget,funnel:commerceWidget,orders:commerceWidget,dues:commerceWidget,
    supplies:commerceWidget,social:commerceWidget,brand:commerceWidget,leads:commerceWidget,
    review:studioWidget,proofs:studioWidget,scope:studioWidget,balance:studioWidget,hours:studioWidget,
    tests:studioWidget,requests:studioWidget,usage:studioWidget,
    pos:counterWidget,sales:counterWidget,stock:counterWidget,receipts:counterWidget,
    campaign:generalWidget,research:generalWidget,next:generalWidget,week:generalWidget
  };

  let draftLayout=null;
  function readLayout(raw,panels){
    const spans={};
    for(const k of panels.flat()){
      const span=raw?.spans?.[k];
      if(Number.isInteger(span)&&Object.hasOwn(spanNames,span))spans[k]=span;
    }
    const background=typeof raw?.background==='string'&&Object.hasOwn(backgrounds,raw.background)?raw.background:'pond';
    return {background:background==='custom'&&!p.appearance?.wallpaper?'pond':background,type:typeof raw?.type==='string'&&Object.hasOwn(layouts,raw.type)?raw.type:'left',top:raw?.top===true,spans};
  }
  const presetLayout=(role,panels)=>readLayout(layoutDefaults[role],panels);
  // Existing desks keep their saved positions. Upgrade unchanged example defaults only.
  function savedLayout(cfg){
    const original={
      student:[['study','reading'],['due','revision'],[]],
      teacher:[['classroom','handouts'],['assessment','catchup'],[]],
      tutor:[['timetable','lesson'],['availability','fees'],[]],
      entrepreneur:[['social','brand'],['leads','funnel'],[]],
      small:[['orders','batches'],['supplies','dues'],[]],
      freelance:[['proofs','scope'],['balance','hours'],[]]
    };
    if(!cfg.panels)return defaultLayout();
    if(!cfg.layout&&!p.live&&!p.profile&&!Object.keys(p.settings).length&&
      JSON.stringify(p.panels)===JSON.stringify(original[p.starter]||presets[p.starter])){
      p.panels=defaultPanels();
      return defaultLayout();
    }
    return readLayout(cfg.layout,p.panels);
  }
  function defaultLayout(){
    return presetLayout(p.profile?'blank':p.starter,defaultPanels());
  }
  const layoutNow=()=>draftLayout||pageDesk().layout;
  const laneOrder=layout=>layout.top?[2,0,1]:[0,1,2];
  const tileSpan=(layout,key,index)=>layout.spans[key]??(index===2?6:2);
  function placementLabel(layout,key,col){
    return layout.type==='grid'?spanNames[tileSpan(layout,key,col)]:['Left','Right',layout.top?'Top':'Bottom'][col];
  }
  function layoutEditor(){
    queueMicrotask(syncBackgroundChoices);
    const {type,top,background}=draftLayout;
    const scenes=Object.entries(backgrounds).filter(([id])=>id!=='custom'||p.appearance?.wallpaper).map(([id,label])=>
      '<option value="'+id+'"'+(id===background?' selected':'')+'>'+label+'</option>').join('');
    const choices=Object.entries(layouts).map(([id,label])=>
      button('composition',id,'<span class="wl-sketch wl-'+id+'" aria-hidden="true"><i></i><i></i><i></i></span>'+label,'wl-mode',type===id)
    ).join('');
    const placement=type==='grid'?'':`<label class="wl-position">Full width
      <select data-wide-position><option value="below">Below columns</option><option value="above" ${top?'selected':''}>Above columns</option></select></label>`;
    const hint=type==='grid'?'Drag the grips or use the arrows to reorder.<span class="wl-resize-hint"> Drag either bottom corner to resize.</span>':'Choose a column or full width. Drag the handles or use the arrows to reorder.';
    return `<div class="wl-tools">
      <div class="wl-modes" role="group" aria-label="Layout">${choices}</div>
      ${placement}
      <label class="wl-position">Background <select data-background>${scenes}</select></label>
      ${button('library','',icon('plus')+'Add widget','cc-outline')}
      <small>${hint}</small></div>`;
  }
  function widgetPosition(key,title,col){
    if(draftLayout.type!=='grid'){
      return `<select data-width="${key}" aria-label="Position of ${title}">${options(['Left','Right','Full width'],col)}</select>`;
    }
    const span=tileSpan(draftLayout,key,col);
    return `<select data-width="${key}" aria-label="Width of ${title}">${Object.entries(spanNames).map(([n,label])=>
      '<option value="'+n+'"'+(+n===span?' selected':'')+'>'+label+'</option>').join('')}</select>
      <span class="wl-resize" data-edge="left" aria-hidden="true" title="Drag to resize"></span>
      <span class="wl-resize" data-edge="right" aria-hidden="true" title="Drag to resize"></span>`;
  }
  function widgetDeck(cols,counter){
    const layout=layoutNow();
    if(layout.type==='grid'){
      const items=laneOrder(layout).flatMap(i=>cols[i].map(key=>({key,i})));
      return '<div class="wl-tiles">'+items.map(({key,i},n)=>widget(key,i,n,items.length,tileSpan(layout,key,i))).join('')+'</div>';
    }
    const area=col=>cols[col].length?'<div class="column">'+cols[col].map((id,i)=>widget(id,col,i,cols[col].length)).join('')+'</div>':'';
    const single=!cols[0].length||!cols[1].length;
    const split=`<div class="deck wl-${layout.type} ${counter?'counter':''} ${single?'single':''}">${area(0)}${area(1)}</div>`;
    return layout.top?area(2)+split:split+area(2);
  }
  // Order follows the DOM, including at phone widths. Keep widths with their widget on a move.
  function moveTile(key,where,after){
    const lanes=laneOrder(draftLayout);
    const items=lanes.flatMap(i=>draft[i]);
    const start=items.indexOf(key);
    const end=after?items.indexOf(after):start+(where==='earlier'?-1:1);
    if(start<0||end<0||end>=items.length||start===end)return;
    for(const i of lanes)for(const k of draft[i])draftLayout.spans[k]=tileSpan(draftLayout,k,i);
    items.splice(start,1);
    items.splice(end,0,key);
    for(const i of lanes)draft[i]=items.splice(0,draft[i].length);
  }
  function changePlacement(key,value){
    if(!draft)return;
    if(draftLayout.type!=='grid')return arrange(key,value);
    if(!Object.hasOwn(spanNames,value))return;
    draftLayout.spans[key]=+value;
    dashboard();
    work.querySelector('[data-width="'+key+'"]')?.focus({preventScroll:true});
  }
  // Native drag and drop handles mouse reordering. Pointer capture keeps touch
  // reordering and grid resizing active even when a widget wraps to another row.
  work.addEventListener('pointerdown',start=>{
    const handle=start.target.closest('.handles .grip,.wl-resize');
    if(!handle||!draft||!start.isPrimary||start.button!==0)return;
    const edge=handle.dataset.edge;
    if(!edge&&start.pointerType==='mouse')return;
    start.preventDefault();
    const tile=handle.closest('[data-widget]'),key=tile.dataset.widget;
    const select=tile.querySelector('[data-width]'),initial=select.value;
    const step=edge?(tile.parentElement.clientWidth+parseFloat(getComputedStyle(tile.parentElement).columnGap))/6:0;
    const hint=document.createElement('span');
    hint.className='wl-feedback';
    hint.setAttribute('aria-hidden','true');
    hint.textContent=edge?spanNames[initial]:tile.querySelector('h3').textContent.trim();
    root.append(hint);
    tile.classList.add(edge?'wl-sizing':'wl-moving');
    if(!edge)handle.draggable=false;
    handle.setPointerCapture(start.pointerId);
    const controller=new AbortController(),options={signal:controller.signal,capture:true};
    let frame,target;
    function preview(event){
      cancelAnimationFrame(frame);
      if(!tile.isConnected)return finish(false);
      const x=event.clientX,y=event.clientY;
      hint.style.left='clamp(68px,'+x+'px,100vw - 68px)';
      hint.style.top=Math.max(74,y)+'px';
      if(edge){
        const width=Number(initial)+(x-start.clientX)/step*(edge==='left'?-1:1);
        const span=width<2.5?2:width<3.5?3:width<5?4:6;
        // Preview only. Keep the saved layout and the edit draft intact until drop.
        if(span!==Number(select.value)){
          tile.dataset.span=select.value=String(span);
          hint.textContent=spanNames[span];
        }
      }else{
        const over=document.elementFromPoint(x,y)?.closest('[data-widget]');
        if(target!==over){
          target?.classList.remove('over');
          target=over;
          if(target&&target!==tile)target.classList.add('over');
        }
        // Scroll while holding at the edge so a finger can cross tall widgets.
        const dy=y<64?-10:y>innerHeight-64?10:0;
        if(dy&&event!==start)frame=requestAnimationFrame(()=>{
          const before=scrollY;
          window.scrollBy(0,dy);
          if(scrollY!==before)preview(event);
        });
      }
    }
    function finish(accept){
      controller.abort();
      cancelAnimationFrame(frame);
      hint.remove();
      tile.classList.remove('wl-sizing','wl-moving');
      target?.classList.remove('over');
      if(!edge)handle.draggable=true;
      if(handle.hasPointerCapture(start.pointerId))handle.releasePointerCapture(start.pointerId);
      if(!draft||!tile.isConnected)return;
      if(edge){
        if(!accept)tile.dataset.span=select.value=initial;
        else if(select.value!==initial)changePlacement(key,select.value);
      }else if(accept&&target&&target!==tile){
        const other=target.dataset.widget;
        arrange(key,draft.findIndex(col=>col.includes(other)),other);
      }
    }
    preview(start);
    document.addEventListener('pointermove',event=>{
      if(event.pointerId===start.pointerId)preview(event);
    },options);
    for(const name of ['pointerup','pointercancel','lostpointercapture']){
      document.addEventListener(name,event=>{
        if(event.pointerId!==start.pointerId)return;
        if(name==='pointerup'&&tile.isConnected)preview(event);
        finish(name==='pointerup');
      },options);
    }
    window.addEventListener('blur',()=>finish(false),{signal:controller.signal});
    document.addEventListener('keydown',event=>{
      if(event.key==='Escape'){event.stopPropagation();event.preventDefault();finish(false)}
    },options);
  });
  work.addEventListener('click',e=>{
    const type=e.target.closest('[data-composition]')?.dataset.composition;
    if(!draft||!type||!Object.hasOwn(layouts,type))return;
    draftLayout.type=type;
    dashboard();
    work.querySelector('[data-composition="'+type+'"]').focus({preventScroll:true});
  });
  work.addEventListener('change',e=>{
    if(!draft)return;
    if(e.target.matches('[data-background]')&&Object.hasOwn(backgrounds,e.target.value)){
      draftLayout.background=e.target.value;
      work.querySelector('.headline').dataset.scene=draftLayout.background;
      paintWallpaper(draftLayout.background);
      return;
    }
    if(!e.target.matches('[data-wide-position]'))return;
    draftLayout.top=e.target.value==='above';
    dashboard();
    work.querySelector('[data-wide-position]').focus({preventScroll:true});
  });
