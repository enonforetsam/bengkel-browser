  // Per-workspace appearance. Theme images are rasterised before they enter a backup.
  const photoPositions={center:'Centre',top:'Top',bottom:'Bottom',left:'Left',right:'Right'};
  const centreIcons=["Book", "Ideas", "Team", "Work", "Code", "Star"];
  const photoLimit=590000,logoLimit=95000;
  const validCentreName=name=>typeof name==='string'&&name.length<=48&&!!name.trim();
  function setCentreName(desk,title){
    desk.title=title;
    const option=[...person.options].find(o=>o.value===desk.key);
    if(option)option.textContent=title;
  }
  function readAppearance(raw){
    const picture=(value,limit)=>typeof value==='string'&&value.length<=limit&&
      /^data:image\/(?:jpeg;base64,\/9j\/|png;base64,iVBORw0KGgo|webp;base64,UklGR)[A-Za-z0-9+/]+={0,2}$/.test(value)?value:'';
    const logo=picture(raw?.logo,logoLimit);
    const emoji=logo?'':whEmoji(raw?.emoji);
    const mark=!logo&&!emoji&&typeof raw?.mark==='string'&&centreIcons.includes(raw.mark)?raw.mark:'';
    const glyph=!logo&&!emoji&&!mark&&badgePicker.has(raw?.glyph)?raw.glyph:'';
    return {logo,emoji,mark,glyph,wallpaper:picture(raw?.wallpaper,photoLimit),
      position:typeof raw?.position==='string'&&Object.hasOwn(photoPositions,raw.position)?raw.position:'center',
      dim:Number.isInteger(raw?.dim)&&raw.dim>=0&&raw.dim<=70?raw.dim:20,texture:raw?.texture===true};
  }
  function centreMark(mark){
    return '<svg class="pc-icon" aria-hidden="true" viewBox="0 0 256 256">'+whMarks[mark]+'</svg>';
  }
  function centreBadge(style,rail=false){
    const badge=style.glyph?badgePicker.image(style.glyph):style.logo?'<img alt="" src="'+style.logo+'">':style.emoji?whEmojiMark(style.emoji):style.mark?centreMark(style.mark):'';
    if(!badge)return rail?icon(roleIcons[p.starter]||'layers'):packUI.badge();
    return '<span class="pc-badge" aria-hidden="true">'+badge+'</span>';
  }
  paths.smile='M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0M8.5 9h.1m6.8 0h.1M8 14a4.5 4.5 0 0 0 8 0';
  paths.upload='M12 16V3m-4.5 4.5L12 3l4.5 4.5M4 14v5a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-5';
  paths.pencil='M4 16L16.5 3.5a2.8 2.8 0 0 1 4 4L8 20l-5 1zM14 6l4 4';
  function centreHeading(subtitle){
    if(draft)return '<div class="bk-identity"><div><h1>Edit layout</h1><p>Choose a layout, then arrange your widgets.</p></div></div>';
    const title=esc(p.title);
    return '<div class="bk-identity"><button type="button" data-choose-emoji aria-haspopup="dialog" aria-expanded="false" '+
      'title="Change emoji" aria-label="Change command centre emoji">'+centreBadge(p.appearance)+'</button>'+
      '<div><h1><button type="button" data-personalise title="Personalise command centre" aria-label="Personalise '+title+'"><span>'+
      title+'</span>'+icon('pencil')+'</button></h1><p>'+esc(subtitle)+'</p></div></div>';
  }
  function setPhotoStyle(el,style){
    el.style.setProperty('--pc-photo',style?.wallpaper?'url("'+style.wallpaper+'")':'none');
    el.style.setProperty('--pc-position',style?.position||'center');
    el.style.setProperty('--pc-dim',(style?.dim||0)+'%');
    el.style.setProperty('--pc-dots',style?.texture?'rgb(0 12 24 / .16)':'transparent');
  }
  function paintWallpaper(scene){
    const main=work.closest('main');
    if(scene==='custom')setPhotoStyle(main,p.appearance);
    else if(main.style.getPropertyValue('--pc-photo'))setPhotoStyle(main,null);
  }

  async function centreImage(file,logo){
    if(!['image/jpeg','image/png','image/webp'].includes(file.type))throw Error('Choose a JPG, PNG or WebP image.');
    if(file.size>16*1024*1024)throw Error('Choose an image smaller than 16 MB.');
    const image=new Image();
    // Use data URLs so offline editions can keep the same restrictive image policy.
    image.src=await new Promise((resolve,reject)=>{
      const reader=new FileReader();
      reader.onload=()=>resolve(reader.result);
      reader.onerror=()=>reject(Error('Could not read this file. Try another image.'));
      reader.readAsDataURL(file);
    });
    try{await image.decode()}catch{throw Error('This image could not be opened. Try a different JPG, PNG or WebP.')}
    const w=image.naturalWidth,h=image.naturalHeight;
    if(!w||!h||w*h>50000000)throw Error('Choose a smaller image, up to 50 megapixels.');
    const canvas=document.createElement('canvas');
    const ctx=canvas.getContext('2d');
    // Keep the original aspect ratio. Render once per size and discard source metadata.
    for(let edge=logo?224:1920;edge>=(logo?80:600);edge=Math.floor(edge*.8)){
      const ratio=Math.min(1,edge/Math.max(w,h));
      canvas.width=Math.max(1,Math.round(w*ratio));canvas.height=Math.max(1,Math.round(h*ratio));
      ctx.imageSmoothingQuality='high';
      if(!logo){ctx.fillStyle='#14233d';ctx.fillRect(0,0,canvas.width,canvas.height)}
      ctx.drawImage(image,0,0,canvas.width,canvas.height);
      const url=canvas.toDataURL(logo?'image/png':'image/jpeg',.84);
      if(url!=='data:,'&&url.length<=(logo?logoLimit:photoLimit))return url;
    }
    throw Error('Could not fit this image in the workspace. Try a smaller file.');
  }

  // Both the quick picker and Personalise commit through the workspace journal.
  function storeCentre(title,layout,style){
    if(lifeProblem)return lifeProblem;
    const config={...lifeConfig(),layout,appearance:style};
    const desks={...lifeStore.desks,[p.key]:{title,starter:p.starter,config}};
    if(new Blob([JSON.stringify({...lifeStore,desks})]).size>lifeLimit-16384){
      return 'This would exceed the 64 MiB library limit. Remove the photo or choose a smaller one.';
    }
    const previous={title:p.title,layout:p.layout,appearance:p.appearance};
    Object.assign(p,{title,layout,appearance:style});
    if(!save()){
      Object.assign(p,previous);
      lifeStore.desks[p.key]={title:p.title,starter:p.starter,config:lifeConfig()};
      return lifeProblem||'Changes could not be saved. Try again.';
    }
    if(previous.title!==title)setCentreName(p,title);
  }
  root.addEventListener('click',event=>{
    const trigger=event.target.closest('[data-choose-emoji],[data-rail-centre]');
    if(!trigger||draft)return;
    const owner=p;
    badgePicker.open(trigger,p.appearance,glyph=>{
      if(owner!==p||!trigger.isConnected)return 'This command centre has changed. Close and reopen the picker.';
      const style={...p.appearance,glyph,logo:'',emoji:'',mark:''};
      const problem=storeCentre(p.title,p.layout,style);
      if(problem)return problem;
      // Update both badges without disturbing in-progress work inside a widget.
      const badge=work.querySelector('[data-choose-emoji]');
      if(badge)badge.innerHTML=centreBadge(style);
      updateRailCentre();
      announce(glyph?'Command centre emoji updated':'Original artwork restored');
    });
  });

  function personaliseCentre(){
    const owner=p,style={...p.appearance};
    let scene=p.layout.background;
    const badges=centreIcons.map(mark=>
      '<button type="button" data-centre-mark="'+mark+'" aria-label="'+mark+'" title="'+mark+'">'+centreMark(mark)+'</button>').join('');
    const scenes=Object.entries(backgrounds).map(([key,name])=>
      '<button type="button" data-scene-choice="'+key+'"><span aria-hidden="true">'+icon('tick')+'</span>'+name+'</button>').join('');
    const upload=(id,label)=>'<input hidden id="cc-'+id+'-file" type="file" accept="image/jpeg,image/png,image/webp">'+
      button('picture',id,icon('upload')+label,'plain');
    const positions=Object.entries(photoPositions).map(([key,name])=>
      '<option value="'+key+'"'+(style.position===key?' selected':'')+'>'+name+'</option>').join('');
    const original='<button type="button" data-original-badge aria-label="Original artwork" title="Original artwork">'+packUI.badge()+'</button>';
    const subtitle=work.querySelector('.bk-identity p').textContent;
    modal('Personalise',`
      <div class="pc-editor">
        <div class="pc-preview">
          <div class="pc-identity"><button type="button" class="pc-preview-badge" data-browse-emoji aria-haspopup="dialog" aria-label="Change preview emoji" title="Change emoji"></button>
            <div><b></b><span>${esc(subtitle)}</span></div>
          </div>
        </div>
        <div class="pc-form">
          <div class="pc-fields">${field('centreName','Command centre name',p.title,48,true)}
            <label>Emoji<span class="pc-emoji"><input type="text" name="centreEmoji" autocomplete="off" spellcheck="false" placeholder=" " value="${esc(style.emoji)}">${icon('smile')}</span></label>
          </div>
          <div class="pc-label"><button type="button" data-browse-emoji aria-haspopup="dialog">${icon('smile')}Bengkel emojis</button>${upload('logo','Upload logo')}</div>
          <div class="pc-badges" role="group" aria-label="Command centre icon">${original}${badges}</div>
          <div class="pc-label pc-wall"><strong>Background</strong>${upload('wallpaper','Upload photo')}</div>
          <div class="pc-scenes" role="group" aria-label="Background">${scenes}</div>
          <div class="pc-adjust">
            <label>Position<select name="photoPosition">${positions}</select></label>
            <label>Dim <output for="pc-dim"></output><input id="pc-dim" type="range" min="0" max="70" step="5" value="${style.dim}"></label>
          </div>
          <div class="pc-details">
            <label><input type="checkbox" name="texture" role="switch" ${style.texture?'checked':''}>Pixel texture</label>
            ${button('remove-wallpaper','','Remove photo','plain')}
          </div>
          <small class="pc-hint">JPG, PNG or WebP up to 16 MB. Images are included in backups.</small>
        </div>
        <div class="pc-foot"><small role="status"></small><small role="alert"></small>
          <div class="actions">${themeButton()}${button('close','','Cancel','plain')}${button('save-centre','','Save changes','cc-primary')}</div>
        </div>
      </div>`);
    const editor=dialog.querySelector('.pc-editor');
    const q=selector=>editor.querySelector(selector);
    const name=q('[name=centreName]'),emoji=q('[name=centreEmoji]'),preview=q('.pc-preview');
    const alert=q('[role=alert]'),status=q('[role=status]'),apply=q('[data-save-centre]');
    function updateBadge(){
      q('.pc-preview-badge').innerHTML=centreBadge(style);
      q('[data-original-badge]').setAttribute('aria-pressed',String(!style.mark&&!style.emoji&&!style.logo&&!style.glyph));
      q('.pc-label [data-browse-emoji]').setAttribute('aria-pressed',String(!!style.glyph));
      q('[data-picture=logo]').setAttribute('aria-pressed',String(!!style.logo));
      editor.querySelectorAll('[data-centre-mark]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.centreMark===style.mark)));
    }
    function updateScene(){
      preview.dataset.preview=scene;
      q('[data-scene-choice=custom]').hidden=!style.wallpaper;
      q('.pc-adjust').hidden=scene!=='custom';
      q('.pc-details').hidden=!style.wallpaper;
      q('.pc-details label').hidden=scene!=='custom';
      q('output').textContent=style.dim+'%';
      q('#pc-dim').setAttribute('aria-valuetext',style.dim+'%');
      q('#pc-dim').style.setProperty('--pc-level',(100*style.dim/70)+'%');
      editor.querySelectorAll('[data-scene-choice]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.sceneChoice===scene)));
      syncBackgroundChoices();
    }
    function updateName(){q('.pc-preview b').textContent=name.value.trim()||owner.title}
    function selectBadge(mark,logo='',glyph=''){
      style.glyph=glyph;style.mark=mark;style.logo=logo;style.emoji=emoji.value='';emoji.removeAttribute('aria-invalid');
      updateBadge();
    }
    function fail(message,field){
      alert.textContent=message;
      if(field){field.setAttribute('aria-invalid','true');field.focus()}
      if(field)field.scrollIntoView({block:'nearest'});
    }
    function commit(){
      if(apply.disabled||!active())return;
      const title=name.value.trim();
      if(!validCentreName(title))return fail('Enter a name of up to 48 characters.',name);
      if(title.toLowerCase()!==p.title.toLowerCase()&&taken(title))return fail('A workspace already has this name. Choose another.',name);
      if(emoji.value.trim()&&!style.emoji)return fail('Enter a single emoji or choose an icon.',emoji);
      const problem=storeCentre(title,{...p.layout,background:scene},style);
      if(problem)return fail(problem);
      dialog.close();render();
      work.querySelector('[data-personalise]')?.focus({preventScroll:true});
      announce('Command centre updated');
    }
    const active=()=>dialog.open&&editor.isConnected&&owner===p;
    editor.addEventListener('input',e=>{
      const el=e.target;
      el.removeAttribute('aria-invalid');alert.textContent='';
      if(el===name)updateName();
      if(el===emoji){
        style.emoji=whEmoji(el.value);style.glyph=style.mark=style.logo='';updateBadge();
      }
      if(el.id==='pc-dim'||el.name==='photoPosition'||el.name==='texture'){
        style.dim=+q('#pc-dim').value;style.position=q('[name=photoPosition]').value;style.texture=q('[name=texture]').checked;
        setPhotoStyle(editor,style);updateScene();
      }
    });
    editor.addEventListener('change',async e=>{
      const input=e.target,file=input.files?.[0];
      if(!file||apply.disabled)return;
      input.value='';
      const logo=input.id==='cc-logo-file';
      alert.textContent='';status.textContent=logo?'Preparing logo…':'Preparing photo…';
      editor.setAttribute('aria-busy','true');
      const controls=editor.querySelectorAll('input,select,button:not([data-close])');
      controls.forEach(el=>el.disabled=true);
      try{
        const image=await centreImage(file,logo);
        if(!active())return;
        if(logo)selectBadge('',image);
        else{
          style.wallpaper=image;scene='custom';
          setPhotoStyle(editor,style);updateScene();
        }
      }catch(error){if(active())fail(error.message)}
      finally{editor.removeAttribute('aria-busy');controls.forEach(el=>el.disabled=false);status.textContent=''}
    });
    editor.addEventListener('click',e=>{
      const b=e.target.closest('button');
      if(!b)return;
      const d=b.dataset;
      if('saveCentre' in d)return commit();
      alert.textContent='';
      if('browseEmoji' in d)return badgePicker.open(b,style,glyph=>{
        if(active())selectBadge('','',glyph);
      });
      if(d.picture)return q('#cc-'+d.picture+'-file').click();
      if('originalBadge' in d||d.centreMark)return selectBadge(d.centreMark||'');
      if(d.sceneChoice){scene=d.sceneChoice;updateScene()}
      if('removeWallpaper' in d){
        if(scene==='custom')scene='pond';
        style.wallpaper='';setPhotoStyle(editor,null);updateScene();
        q('[data-picture=wallpaper]').focus();
      }
    });
    editor.addEventListener('keydown',e=>{
      if(e.key==='Enter'&&!e.isComposing&&(e.target===name||e.target===emoji)){e.preventDefault();commit()}
    });
    emoji.addEventListener('focus',()=>emoji.select());
    if(style.wallpaper)setPhotoStyle(editor,style);
    updateName();updateBadge();updateScene();
    // Start with the whole design visible, without opening a phone keyboard.
    const heading=dialog.querySelector('h2');
    heading.tabIndex=-1;heading.focus({preventScroll:true});
  }
