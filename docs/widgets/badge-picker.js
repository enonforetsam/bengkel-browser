  // Offline artwork stays in the app. Workspace backups only need a stable style:id.
  const badgePicker=(()=>{
    const styles={professional:'Professional',fun:'Fun',pixel:'Pixel',plain:'Plain'};
    const catalog=__BADGE_CATALOG__;
    const entries=new Map(catalog.map(item=>[item.key,item]));
    const image=item=>'<img alt="" class="pc-glyph" data-ink="'+item.style+'" src="data:image/svg+xml;charset=utf-8,'+encodeURIComponent(item.svg)+'">';
    paths.pcSearch='M17 10.5a6.5 6.5 0 1 1-13 0 6.5 6.5 0 1 1 13 0ZM15 15l5 5';

    function open(trigger,appearance,choose,label='Choose command centre emoji'){
      const current=entries.get(appearance.glyph);
      let style=current?.style||'fun';
      const picker=document.createElement('dialog');
      picker.className='pc-picker';
      picker.setAttribute('aria-label',label);
      const tabs=Object.entries(styles).map(([key,title])=>
        '<button type="button" data-emoji-set="'+key+'">'+image(entries.get(key+':liftoff'))+title+'</button>').join('');
      picker.innerHTML=`
        <div class="pc-sets" role="group" aria-label="Emoji style">${tabs}</div>
        <div class="pc-search">${icon('pcSearch')}<input type="search" placeholder="Search emojis" aria-label="Search emojis" autocomplete="off" spellcheck="false"></div>
        <div class="pc-results"></div>
        <div class="pc-picker-foot">
          <button type="button" data-emoji-reset>${icon('undo')}Original artwork</button>
          <button type="button" data-emoji-close>Close</button>
        </div>
        <small role="alert"></small>`;
      const q=sel=>picker.querySelector(sel);
      const input=q('input'),results=q('.pc-results');
      const setButtons=[...picker.querySelectorAll('[data-emoji-set]')];
      const selectedSet=()=>setButtons.find(b=>b.dataset.emojiSet===style);
      const active=()=>results.querySelector('[data-glyph][tabindex="0"]');
      const hasBadge=!!(appearance.logo||appearance.mark||appearance.emoji||current);
      q('[data-emoji-reset]').disabled=!hasBadge;
      function fill(){
        const terms=input.value.toLowerCase().trim().split(/\s+/);
        const matches=catalog.filter(item=>terms.every(t=>item.search.includes(t)));
        const groups=new Map();
        for(const item of matches){
          if(item.style!==style)continue;
          if(!groups.has(item.pack))groups.set(item.pack,[]);
          groups.get(item.pack).push(item);
        }
        setButtons.forEach(b=>b.setAttribute('aria-pressed',String(b===selectedSet())));
        let html='';
        for(const [pack,items] of groups){
          const tiles=items.map(item=>'<button type="button" data-glyph="'+item.key+'" aria-label="'+esc(item.name)+
            '" title="'+esc(item.name)+'" aria-pressed="'+(item===current)+'" tabindex="-1">'+image(item)+'</button>').join('');
          html+='<div class="pc-pack" role="group" aria-label="'+esc(pack)+'"><strong>'+esc(pack)+'</strong><div>'+tiles+'</div></div>';
        }
        const alternative=matches[0]?.style;
        if(!html){
          const action=alternative?
            '<button type="button" data-emoji-set="'+alternative+'">View in '+styles[alternative]+'</button>':
            '<button type="button" data-emoji-clear>Clear search</button>';
          html='<div class="pc-no-emoji"><strong>No matches in '+styles[style]+'</strong>'+action+'</div>';
        }
        results.innerHTML=html;
        results.scrollTop=0;
        const pick=results.querySelector('[aria-pressed=true]')||results.querySelector('button[data-glyph]');
        if(pick){
          pick.tabIndex=0;
          if(pick.getAttribute('aria-pressed')==='true')results.scrollTop=Math.max(0,pick.offsetTop-results.clientHeight/2);
        }
      }
      // Anchor to the badge on desktop. Keep the sheet above a phone keyboard.
      function place(){
        const v=window.visualViewport;
        const width=v?.width||innerWidth,height=v?.height||innerHeight;
        const left=v?.offsetLeft||0,top=v?.offsetTop||0;
        const box=trigger.getBoundingClientRect();
        const phone=width<520;
        picker.classList.toggle('pc-sheet',phone);
        const below=height+top-box.bottom-20,above=box.top-top-20;
        const room=Math.max(above,below);
        const h=phone?Math.min(640,height-8):Math.min(584,room>=370?room:height-24);
        const x=phone?left:Math.max(left+12,Math.min(box.left,left+width-456));
        const y=phone?top+height-h:room<370?top+(height-h)/2:below>=above?box.bottom+8:box.top-h-8;
        Object.assign(picker.style,{width:(phone?width:444)+'px',height:h+'px',left:x+'px',top:y+'px'});
      }
      function apply(key){
        const problem=choose(key);
        if(problem){q('[role=alert]').textContent=problem;return}
        picker.close();
      }
      picker.addEventListener('click',event=>{
        event.stopPropagation();
        const button=event.target.closest('button');
        if(!button){
          const rect=picker.getBoundingClientRect();
          if(event.target===picker&&(event.clientX<rect.left||event.clientX>rect.right||event.clientY<rect.top||event.clientY>rect.bottom))picker.close();
          return;
        }
        const d=button.dataset;
        if('emojiClose' in d)return picker.close();
        if('emojiClear' in d){input.value='';input.focus();fill();return}
        if('emojiReset' in d)return apply('');
        if(d.emojiSet){style=d.emojiSet;fill();selectedSet().focus({preventScroll:true});return}
        if(entries.has(d.glyph))apply(d.glyph);
      });
      input.addEventListener('input',fill);
      picker.addEventListener('keydown',event=>{
        event.stopPropagation();
        const {key,target}=event;
        if(event.isComposing)return;
        if(key==='Escape'){event.preventDefault();picker.close();return}
        if(target===input){
          if(key==='ArrowDown'){event.preventDefault();active()?.focus()}
          if(key==='Enter'){event.preventDefault();active()?.click()}
          return;
        }
        const direction={ArrowLeft:-1,ArrowRight:1}[key];
        if(direction&&target.dataset.emojiSet){
          event.preventDefault();
          const next=setButtons[(setButtons.indexOf(target)+direction+setButtons.length)%setButtons.length];
          next.click();next.focus();return;
        }
        if(!target.dataset.glyph)return;
        const tiles=[...results.querySelectorAll('[data-glyph]')];
        const step=direction||({ArrowUp:-1,ArrowDown:1})[key];
        if(!step)return;
        event.preventDefault();
        let next=tiles[tiles.indexOf(target)+step];
        if(!direction){
          // Narrow screens wrap nine icons onto unequal rows. Use their real positions.
          const rows=tiles.filter(tile=>step*(tile.offsetTop-target.offsetTop)>0);
          const top=(step>0?rows[0]:rows.at(-1))?.offsetTop;
          next=rows.filter(tile=>tile.offsetTop===top).sort((a,b)=>
            Math.abs(a.offsetLeft-target.offsetLeft)-Math.abs(b.offsetLeft-target.offsetLeft))[0];
        }
        if(next){target.tabIndex=-1;next.tabIndex=0;next.focus()}
        else if(step<0)input.focus();
      });
      root.append(picker);
      trigger.setAttribute('aria-expanded','true');
      (matchMedia('(pointer:coarse)').matches||innerWidth<520?selectedSet():input).autofocus=true;
      picker.addEventListener('close',()=>{
        window.removeEventListener('resize',place);
        window.visualViewport?.removeEventListener('resize',place);
        window.visualViewport?.removeEventListener('scroll',place);
        trigger.setAttribute('aria-expanded','false');
        picker.remove();
      },{once:true});
      place();
      picker.showModal();
      fill();
      window.addEventListener('resize',place);
      window.visualViewport?.addEventListener('resize',place);
      window.visualViewport?.addEventListener('scroll',place);
    }
    return {open,has:key=>entries.has(key),image:key=>image(entries.get(key))};
  })();
