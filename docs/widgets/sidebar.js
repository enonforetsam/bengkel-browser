  // Sidebar order is presentation data. Module positions in p.sources and
  // p.modules are foreign keys used by records and must never be rearranged.
  const railGroups={'@pinned':'Pinned','@more':'More modules','':'Pages'};
  function railKeys(order=p.railOrder){
    const known=new Set([...p.sources,...Object.keys(p.pages).filter(isChild)]);
    const keys=[];
    for(const id of order)if(known.delete(id))keys.push(id);
    return keys.concat([...known]);
  }
  function railGroup(id){
    if(!isChild(id))return pinned(moduleIndex(id))?'@pinned':'@more';
    const desk=p.pages[id];
    // Keep a paused module's pages reachable until the module is resumed.
    return p.paused.includes(desk.parent)?'':desk.parent||desk.section||'';
  }
  function railGrip(id,label){
    return '<button type="button" data-rail-grip="'+id+'" aria-haspopup="dialog" aria-label="Move '+esc(label)+
      '" title="Drag to move or click for options" aria-keyshortcuts="ArrowUp ArrowDown'+
      (isChild(id)?' ArrowLeft ArrowRight':'')+'">'+icon('grip')+'</button>';
  }

  (()=>{
    const groupName=key=>railGroups[key]||pageTitle(key);
    const isSection=key=>Object.hasOwn(railGroups,key);
    const grip=id=>nav.querySelector('[data-rail-grip="'+id+'"]');
    const movable=id=>isChild(id)?!!p.pages[id]:p.sources.includes(id)&&!p.paused.includes(id);
    function accepts(id,group){
      if(!isChild(id))return group==='@pinned'||group==='@more';
      if(isSection(group))return true;
      return (group==='all'||movable(group))&&!pagePath(group).includes(id);
    }
    function beside(id,ref,side){
      if(!movable(ref)||ref===id)return;
      const group=railGroup(ref);
      if(accepts(id,group))return {group,ref,side};
    }
    function inside(id,group){
      if(accepts(id,group))return {group,side:'inside'};
    }
    function siblings(id){
      const group=railGroup(id);
      return railKeys().filter(k=>!p.paused.includes(k)&&railGroup(k)===group);
    }
    function arrows(id){
      const peers=siblings(id),i=peers.indexOf(id);
      const prev=peers[i-1],parent=railGroup(id);
      return {
        ArrowUp:beside(id,prev,'before'),ArrowDown:beside(id,peers[i+1],'after'),
        ArrowRight:prev&&isChild(id)?inside(id,prev):null,
        ArrowLeft:isChild(id)&&parent?(isChild(parent)?beside(id,parent,'after'):inside(id,'')):null
      };
    }
    function describeDrop({group,ref,side}){
      if(ref)return (side==='before'?'Before ':'After ')+pageTitle(ref);
      return (isSection(group)?'Move to ':'Inside ')+groupName(group);
    }
    function move(id,where){
      if(!where||draft||!movable(id))return;
      const {group,ref,side}=where;
      if(!accepts(id,group)||ref&&(!movable(ref)||ref===id||railGroup(ref)!==group))return;
      const order=railKeys().filter(k=>k!==id);
      const index=ref?order.indexOf(ref)+(side==='after'?1:0):order.length;
      order.splice(index,0,id);
      let pins=p.pins,pages=p.pages;
      if(isChild(id)){
        const desk={...pages[id],parent:isSection(group)?'':group};
        if(group&&isSection(group))desk.section=group;
        else delete desk.section;
        pages={...pages,[id]:desk};
      }else{
        const i=moduleIndex(id);
        if(pinned(i)!==(group==='@pinned'))pins=pinned(i)?pins.filter(n=>n!==i):pins.concat(i);
      }
      if(!storePages(pages,p.pageIcons,order,pins)){
        announce(lifeProblem||'Could not save sidebar changes.');
        return;
      }
      pagePath(id).forEach(key=>folded().delete(key));
      // Preserve the current URL, unsaved inputs, focus view and widget state.
      pageMenu();
      if(!isChild(id)){
        const pin=work.querySelector('[data-pin="'+moduleIndex(id)+'"]');
        if(pin)pin.innerHTML=icon('pin')+(pinned(p.active)?'Unpin':'Pin');
        const field=get('layout')?.elements.namedItem('pin'+moduleIndex(id));
        if(field)field.checked=pinned(moduleIndex(id));
        if(screen==='layers')assembly();
      }else refreshPageLinks();
      const control=grip(id);
      control?.focus({preventScroll:true});
      control?.scrollIntoView({block:'nearest'});
      announce(pageTitle(id)+' moved '+(ref?side+' '+pageTitle(ref):'to '+groupName(group)));
    }

    // The grip doubles as a single-click alternative to dragging.
    function options(id){
      const choices=arrows(id);
      const labels={ArrowUp:'Move up',ArrowDown:'Move down',ArrowLeft:'Move out',ArrowRight:'Nest under previous'};
      const symbols={ArrowUp:'up',ArrowDown:'down',ArrowLeft:'left',ArrowRight:'right'};
      const buttons=Object.entries(choices).filter(([,dest])=>dest).map(([key,dest])=>
        button('rail-step',key,icon(symbols[key])+labels[key],'cc-outline')).join('');
      const groups=Object.keys(railGroups);
      if(isChild(id))groups.push('all',...railKeys().filter(key=>movable(key)));
      const entries=groups.filter(key=>accepts(id,key)).map(key=>{
        const text=isSection(key)?groupName(key):pagePath(key).map(pageTitle).join(' / ');
        return '<option value="'+key+'" '+(key===railGroup(id)?'selected':'')+'>'+esc(text)+'</option>';
      }).join('');
      modal('Move '+pageTitle(id),'<div class="rail-options">'+(buttons?'<div class="rail-steps">'+buttons+'</div>':'')+
        '<label>Move to<select name="destination">'+entries+'</select></label><small>'+
        (isChild(id)?'The page and its subpages will move together.':'The module keeps its records and pages.')+
        '</small><div class="actions">'+button('close','','Cancel','plain')+
        button('rail-send','','Move to end','cc-primary')+'</div></div>');
      const box=dialog.querySelector('.rail-options');
      const destination=box.querySelector('select');
      destination.onchange=()=>{
        box.querySelector('[data-rail-send]').textContent=destination.value===railGroup(id)?'Move to end':'Move';
      };
      box.onclick=e=>{
        const action=e.target.closest('[data-rail-step],[data-rail-send]');
        if(!action)return;
        const dest=action.dataset.railStep?choices[action.dataset.railStep]:inside(id,destination.value);
        dialog.close();
        move(id,dest);
      };
    }
    nav.addEventListener('click',event=>{
      const handle=event.target.closest('[data-rail-grip]');
      if(handle)options(handle.dataset.railGrip);
    });
    nav.addEventListener('keydown',event=>{
      const id=event.target.dataset.railGrip;
      if(!id||event.ctrlKey||event.altKey||event.metaKey||!event.key.startsWith('Arrow'))return;
      event.preventDefault();
      const where=arrows(id)[event.key];
      if(where)move(id,where);
      else announce('No move in this direction. Press Enter for options.');
    });

    function hit(id,event){
      const el=document.elementFromPoint(event.clientX,event.clientY);
      if(!el||!nav.contains(el))return;
      const row=el.closest('[data-rail-id]');
      if(!row){
        const slot=el.closest('[data-rail-group],[data-page-new],[data-modules]');
        if(!slot)return;
        const group=slot.dataset.railGroup??(slot.hasAttribute('data-modules')?'@more':'');
        return {target:slot,where:inside(id,group)};
      }
      const ref=row.dataset.railId;
      if(id===ref)return;
      if(ref===''||ref==='all')return {target:row,where:inside(id,ref)};
      if(!movable(ref))return;
      const rect=row.getBoundingClientRect(),fraction=(event.clientY-rect.top)/rect.height;
      let where;
      if(isChild(id)&&fraction>=.26&&fraction<=.74)where=inside(id,ref);
      else{
        // Dropping module labels dead-centre swaps adjacent rows in either direction.
        const after=Math.abs(fraction-.5)<.08?
          !!(grip(id).compareDocumentPosition(row)&Node.DOCUMENT_POSITION_FOLLOWING):fraction>.5;
        where=beside(id,ref,after?'after':'before');
      }
      // After an open branch means after all of its visible descendants.
      let target=row;
      if(where?.side==='after'){
        while(target.nextElementSibling?.hasAttribute('data-rail-id')&&
          pagePath(target.nextElementSibling.dataset.railId).includes(ref))target=target.nextElementSibling;
      }
      return {target,where};
    }

    let dragging=false,skipClick=false;
    // A cancelled drag can finish on the same label or emoji where it started.
    nav.addEventListener('click',event=>{
      if(skipClick&&event.detail){event.preventDefault();event.stopImmediatePropagation()}
      skipClick=false;
    },true);
    nav.addEventListener('dragstart',event=>{
      if(event.target.closest('[data-rail-id]'))event.preventDefault();
    });
    nav.addEventListener('pointerdown',start=>{
      skipClick=false;
      const source=start.target.closest('[data-rail-id]');
      if(!source||draft||dragging||start.button!==0||!start.isPrimary||start.target.closest('.pg-fold,.rail-tools'))return;
      if(start.pointerType!=='mouse'&&!start.target.closest('[data-rail-grip]'))return;
      const id=source.dataset.railId;
      if(!movable(id))return;
      const owner=p,pointer=start.pointerId,rail=nav.closest('#rail');
      const controller=new AbortController(),listen={capture:true,signal:controller.signal};
      let preview,marked,frame,last;
      function track(event){
        last=event;
        if(!preview){
          if(Math.hypot(event.clientX-start.clientX,event.clientY-start.clientY)<6)return;
          dragging=true;skipClick=true;
          nav.setPointerCapture(pointer);
          preview=document.createElement('div');
          preview.className='rail-preview';
          preview.setAttribute('aria-hidden','true');
          preview.innerHTML=pageImage(id)+'<div><b>'+esc(pageTitle(id))+'</b><small></small></div>';
          root.append(preview);
          source.classList.add('rail-origin');
          nav.classList.add('rail-dragging');
        }
        return paint();
      }
      function paint(){
        cancelAnimationFrame(frame);
        if(!source.isConnected||owner!==p||draft)return finish();
        const {clientX:x,clientY:y}=last;
        const {target,where}=hit(id,last)||{};
        marked?.removeAttribute('data-rail-drop');
        marked=target;
        if(where)target.dataset.railDrop=where.side;
        preview.querySelector('small').textContent=where?describeDrop(where):'Release to cancel';
        preview.classList.toggle('rail-invalid',!where);
        const touch=start.pointerType!=='mouse';
        const left=touch?x-preview.offsetWidth/2:x+16;
        const top=touch?y-preview.offsetHeight-32:y+12;
        preview.style.left=Math.max(8,Math.min(left,innerWidth-preview.offsetWidth-8))+'px';
        preview.style.top=Math.max(8,Math.min(top,innerHeight-preview.offsetHeight-8))+'px';

        const bounds=rail.getBoundingClientRect();
        const distance=Math.min(innerHeight,bounds.bottom)-y,above=y-Math.max(0,bounds.top);
        const dy=above<48?-10:distance<48?10:0;
        if(dy&&x>=bounds.left&&x<=bounds.right&&y>=0&&y<=innerHeight){
          const scroll=rail.scrollHeight>rail.clientHeight+1?rail:document.scrollingElement;
          frame=requestAnimationFrame(()=>{
            const before=scroll.scrollTop;
            scroll.scrollTop+=dy;
            if(scroll.scrollTop!==before)paint();
          });
        }
        return where;
      }
      function finish(where){
        controller.abort();
        if(!preview)return;
        dragging=false;
        cancelAnimationFrame(frame);
        if(nav.hasPointerCapture(pointer))nav.releasePointerCapture(pointer);
        nav.classList.remove('rail-dragging');
        source.classList.remove('rail-origin');
        marked?.removeAttribute('data-rail-drop');
        preview.remove();
        if(where&&owner===p&&source.isConnected)move(id,where);
      }
      document.addEventListener('pointermove',event=>{
        if(event.pointerId===pointer)track(event);
      },listen);
      for(const name of ['pointerup','lostpointercapture','pointercancel']){
        document.addEventListener(name,event=>{
          if(name==='lostpointercapture'&&event.target!==nav)return;
          if(event.pointerId!==pointer)return;
          // Touch browsers can omit the synthetic click immediately after a drag.
          if(!preview&&name==='pointerup'&&start.pointerType==='touch'&&source.isConnected){
            finish();
            skipClick=true;
            options(id);
            return;
          }
          finish(preview&&name==='pointerup'?track(event):null);
        },listen);
      }
      document.addEventListener('keydown',event=>{
        if(event.key==='Escape'){event.preventDefault();event.stopPropagation();finish();}
      },listen);
      window.addEventListener('blur',()=>finish(),{signal:controller.signal});
    });
  })();
