  // Keep the page open while its sidebar entry or one of its neighbours changes.
  function refreshPageLinks(){
    const anchor=work.querySelector(':scope > .pk-strip')||work.querySelector(':scope > .headline');
    if(!anchor)return;
    work.querySelectorAll(':scope > :is(.pg-links,.pg-note,.pg-empty)').forEach(el=>el.remove());
    anchor.insertAdjacentHTML('afterend',pageLinks(pageKey()));
  }
  let closeRailActions;
  function railActions(id,label){
    if(!isChild(id)&&!modules.has(id)&&id!=='all')return '';
    const more=id==='all'?'':'<button type="button" data-rail-more="'+id+'" aria-haspopup="menu" aria-expanded="false" '+
      'aria-label="More actions for '+esc(label)+'" title="More actions">'+icon('more')+'</button>';
    return '<span class="rail-tools">'+more+'<button type="button" data-rail-add="'+id+
      '" aria-label="Add subpage inside '+esc(label)+'" title="Add subpage">'+icon('plus')+'</button></span>';
  }

  (()=>{
    paths.railCopy='M9 9h12v12H9zM15 6V3H3v12h3';
    paths.railDelete='M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15m-9 4v7m4-7v7';
    const focusMore=id=>nav.querySelector('[data-rail-more="'+id+'"]')?.focus({preventScroll:true});
    function changed(id,message){
      pageMenu();
      refreshPageLinks();
      focusMore(id);
      nav.querySelector('[data-rail-id="'+id+'"]')?.scrollIntoView({block:'nearest'});
      announce(message);
    }

    // Copy the page tree in sidebar order. Widgets still reference the same records.
    function duplicate(id){
      const order=railKeys(),children=new Map();
      for(const key of order)if(isChild(key)){
        const parent=p.pages[key].parent;
        if(!children.has(parent))children.set(parent,[]);
        children.get(parent).push(key);
      }
      const copies=new Map(),queue=[id];
      for(const key of queue){
        copies.set(key,'page-'+lifeId());
        for(const child of children.get(key)||[])queue.push(child);
      }
      const pages={...p.pages},icons={...p.pageIcons},copy=copies.get(id);
      for(const [key,next] of copies){
        pages[next]=structuredClone(p.pages[key]);
        if(key!==id)pages[next].parent=copies.get(p.pages[key].parent);
        if(p.pageIcons[key])icons[next]=p.pageIcons[key];
      }
      const titles=new Set(order.filter(k=>railGroup(k)===railGroup(id)).map(pageTitle));
      for(let n=1;;n++){
        const suffix=n===1?' (copy)':' (copy '+n+')';
        const name=pageTitle(id).slice(0,48-suffix.length).replace(/[\uD800-\uDBFF]$/,'').trimEnd()+suffix;
        if(!titles.has(name)){pages[copy].title=name;break;}
      }
      const at=order.indexOf(id)+1,railOrder=[...order.slice(0,at),...copies.values(),...order.slice(at)];
      const config={...lifeConfig(),pages,pageIcons:icons,railOrder};
      const desks={...lifeStore.desks,[p.key]:{title:p.title,starter:p.starter,config}};
      if(new Blob([JSON.stringify({...lifeStore,desks})]).size>lifeLimit-16384){
        return announce('Not enough workspace storage to duplicate this page.');
      }
      if(!storePages(pages,icons,railOrder))return announce(lifeProblem||'Could not duplicate this page.');
      changed(copy,'Page duplicated');
    }

    function showActions(trigger){
      const id=trigger.dataset.railMore,owner=p;
      const wasOpen=trigger.getAttribute('aria-expanded')==='true';
      closeRailActions?.();
      if(wasOpen||draft)return;
      const row=trigger.closest('.pg-row'),popup=document.createElement('div');
      const item=(action,symbol,label)=>'<button type="button" role="menuitem" tabindex="-1" data-rail-action="'+action+'">'+icon(symbol)+label+'</button>';
      const name=pageTitle(id);
      popup.className='rail-popup';
      popup.setAttribute('role','menu');
      popup.setAttribute('aria-label','Actions for '+name);
      popup.innerHTML='<strong>'+esc(name)+'</strong>'+
        (isChild(id)?item('rename','pencil','Rename')+item('duplicate','railCopy','Duplicate'):'')+
        item('icon','smile','Change icon')+item('move','arrow','Move to…')+
        (isChild(id)?item('delete','railDelete','Delete'):'');
      trigger.setAttribute('aria-expanded','true');
      root.append(popup);
      const controller=new AbortController(),opts={signal:controller.signal,capture:true};
      function close(restore=false){
        controller.abort();
        trigger.setAttribute('aria-expanded','false');
        popup.remove();
        closeRailActions=null;
        if(restore)trigger.focus({preventScroll:true});
      }
      closeRailActions=close;
      function position(){
        const r=trigger.getBoundingClientRect(),width=popup.offsetWidth,height=popup.offsetHeight;
        const edge=row.getBoundingClientRect().right;
        const beside=edge+width+16<=innerWidth;
        const x=beside?edge+8:r.right-width;
        const y=beside?r.top:r.bottom+height+14<=innerHeight?r.bottom+6:r.top-height-6;
        popup.style.left=Math.max(8,Math.min(x,innerWidth-width-8))+'px';
        popup.style.top=Math.max(8,Math.min(y,innerHeight-height-8))+'px';
      }
      function rename(){
        popup.setAttribute('role','dialog');
        popup.setAttribute('aria-label','Rename page');
        popup.innerHTML='<form><label for="rail-title">Rename page</label><div>'+
          '<input id="rail-title" data-rail-rename="'+id+'" maxlength="48" required autocomplete="off">'+
          '<button type="submit" class="cc-primary" aria-label="Save name">'+icon('tick')+'</button></div><small role="alert"></small></form>';
        const input=popup.querySelector('input');
        input.value=name;
        position();
        input.focus({preventScroll:true});
        input.select();
        popup.querySelector('form').onsubmit=e=>{
          e.preventDefault();
          const title=input.value.trim();
          if(owner!==p||!p.pages[id]||draft)return close();
          if(title===name)return close(true);
          const error=message=>{
            popup.querySelector('[role="alert"]').textContent=message;
            position();
            input.focus({preventScroll:true});
          };
          if(!validCentreName(title))return error('Enter a page name.');
          if(!storePages({...p.pages,[id]:{...p.pages[id],title}}))return error(lifeProblem||'Could not rename this page.');
          if(pageKey()===id){
            work.querySelector('h1 [data-page-edit] span').textContent=title;
            work.querySelector('.pg-identity .pg-icon').setAttribute('aria-label','Change icon for '+title);
          }
          changed(id,'Page renamed');
        };
      }
      popup.onclick=e=>{
        e.stopPropagation();
        const action=e.target.closest('[data-rail-action]')?.dataset.railAction;
        if(!action||owner!==p||draft)return;
        if(action==='rename')return rename();
        close(true);
        if(action==='icon')row.querySelector('[data-page-icon]').click();
        if(action==='move')row.querySelector('[data-rail-grip]').click();
        if(action==='delete')removePage(id);
        if(action==='duplicate')duplicate(id);
      };
      popup.onkeydown=e=>{
        e.stopPropagation();
        if(e.key==='Escape'){e.preventDefault();return close(true);}
        const items=[...popup.querySelectorAll('[role=menuitem]')];
        if(!items.length)return;
        if(e.key==='Tab')return close(true);
        const i=items.indexOf(document.activeElement),n=items.length;
        const next={ArrowDown:(i+1)%n,ArrowUp:(i+n-1)%n,Home:0,End:n-1}[e.key];
        if(next!==undefined){e.preventDefault();items[next].focus();}
      };
      const outside=e=>{
        if(!popup.contains(e.target)&&!trigger.contains(e.target))close();
      };
      document.addEventListener('pointerdown',outside,opts);
      document.addEventListener('focusin',outside,opts);
      document.addEventListener('scroll',e=>{
        if(e.target!==document&&!e.target.contains?.(trigger))return;
        const r=trigger.getBoundingClientRect();
        if(r.bottom<0||r.top>innerHeight)close();
        else position();
      },opts);
      window.addEventListener('resize',position,opts);
      position();
      popup.querySelector('button').focus({preventScroll:true});
    }
    nav.addEventListener('click',e=>{
      const trigger=e.target.closest('[data-rail-add],[data-rail-more]');
      if(!trigger||draft)return;
      e.stopPropagation();
      if(trigger.dataset.railAdd)editPage('',trigger.dataset.railAdd);
      else showActions(trigger);
    });
  })();
