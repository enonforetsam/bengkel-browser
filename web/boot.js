'use strict';
if (location.hostname === 'www.bengkel.io') {
  location.replace('https://bengkel.io' + location.pathname + location.search + location.hash);
}
// Runs before paint. Only display preferences are shared between Bengkel pages.
'use strict';
(() => {
  const root=document.documentElement;
  const MODE='bengkel.theme', LOOK='bengkel.appearance';
  const modes=['system','light','dark'], styles=['clean','pixel','sharp','paper'];
  const accents=['cobalt','jade','iris','clay','rose','graphite'];
  const fonts={default:'Style default',sans:'Jakarta Sans',system:'System',serif:'Serif',mono:'Mono'};
  const outlines={default:'Style default',soft:'Fine',strong:'Bold',dashed:'Dashed'};
  const motifs={none:'None',ribbon:'Pink Ribbon',bloom:'Wildflower',mono:'Monochrome'};
  const presets={
    glass:{name:'Glass',style:'clean',font:'default',outline:'default',light:['#f9fcff','#101f43','#234bc3','#cad9ed'],dark:['#162641','#f0f7ff','#9fc0ff','#405a7c']},
    ribbon:{style:'clean',font:'sans',outline:'soft',light:['#fff8fc','#52233d','#b92368','#e7a7c6'],dark:['#321827','#ffe5f3','#ff99c5','#955278']},
    bloom:{style:'paper',font:'serif',outline:'soft',light:['#fffcf1','#193e34','#34654e','#a4b996'],dark:['#142921','#f8f2d9','#b2d895','#638069']},
    mono:{style:'sharp',font:'system',outline:'strong',light:['#ffffff','#101010','#111111','#171717'],dark:['#101010','#ffffff','#ffffff','#f5f5f5']}
  };
  const fallback=modes.includes(root.dataset.defaultTheme)?root.dataset.defaultTheme:'system';
  const light=window.matchMedia?.('(prefers-color-scheme: light)');
  const hex=value=>typeof value==='string'&&/^#[a-f\d]{6}$/i.test(value);
  const channels=color=>[1,3,5].map(i=>parseInt(color.slice(i,i+2),16));
  const blend=(a,b,amount)=>{
    const other=channels(b);
    return '#'+channels(a).map((n,i)=>Math.round(n*(1-amount)+other[i]*amount).toString(16).padStart(2,'0')).join('');
  };
  function luminance(color){
    const [r,g,b]=channels(color).map(n=>n/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4);
    return .2126*r+.7152*g+.0722*b;
  }
  function contrast(a,b){
    const x=luminance(a),y=luminance(b);
    return (Math.max(x,y)+.05)/(Math.min(x,y)+.05);
  }
  function readable(color,surface,ink,target=4.5){
    // Keep the hue of vivid swatches. Darken or lighten only as far as text requires.
    for(let step=0;step<100;step++){
      const value=blend(color,ink,step/100);
      if(contrast(value,surface)>=target)return value;
    }
    return ink;
  }
  const tone=t=>luminance(t.surface)>.179?'light':'dark';
  const resolved=()=>mode==='system'?(light?.matches?'light':'dark'):mode;
  const fail=message=>{throw new Error(message)};
  const maxThemes=12;
  const keys=['name','surface','ink','accent','scene','hue','font','outline','line','style','motif'];
  // The same bounded data format is used by the private desktop browser.
  function validate(t){
    if(!t||typeof t!=='object'||Array.isArray(t)||Object.keys(t).some(k=>!keys.includes(k)))
      fail('Use only the fields in the example. Paste theme JSON without extra settings or code.');
    const {scene='plain',hue=0,style='clean',font='default',outline='default',motif='none'}=t;
    const name=typeof t.name==='string'?t.name.trim():'';
    if(!name||name.length>32||/[\u0000-\u001f\u007f-\u009f]/.test(name))fail('Give your theme a name of 1 to 32 characters.');
    for(const [key,label] of Object.entries({surface:'Surface',ink:'Text',accent:'Accent',line:'Outline'})){
      if(key==='line'&&t.line===undefined)continue;
      if(!hex(t[key]))fail(label+' needs a six-digit colour, like #502845.');
    }
    if(!styles.includes(style)||!Object.keys(fonts).includes(font)||!Object.keys(outlines).includes(outline)||!Object.keys(motifs).includes(motif))
      fail('Choose a style, font, outline and motif from the options in the prompt.');
    if(!['plain','pond','lake'].includes(scene)||!Number.isInteger(hue)||Math.abs(hue)>180)
      fail('Use plain, pond or lake for the scene and a whole-number hue from −180 to 180.');
    const ratio=contrast(t.ink,t.surface);
    if(ratio<4.5)fail('Text contrast is '+ratio.toFixed(2)+':1. Change the text or surface colour to reach 4.5:1.');
    return {name,style,font,outline,motif,scene,hue,surface:t.surface.toLowerCase(),ink:t.ink.toLowerCase(),
      accent:t.accent.toLowerCase(),line:t.line?.toLowerCase()||blend(t.surface,t.ink,outline==='strong'?.7:.25)};
  }
  let mode,style,accent,preset,override,selected,themes,dialog,temporary=false,draft,original,preview;
  function read(){
    let look,saved;
    try{
      saved=localStorage.getItem(MODE);
      const raw=localStorage.getItem(LOOK);
      if(raw&&raw.length<32768)look=JSON.parse(raw);
    }catch{ /* A damaged or unavailable preference never blocks the app. */ }
    mode=modes.includes(saved)?saved:fallback;
    style=styles.includes(look?.style)?look.style:'clean';
    accent=accents.includes(look?.accent)?look.accent:'cobalt';
    preset=Object.keys(presets).includes(look?.preset)?look.preset:'';
    override=!!preset&&look?.override===true;
    themes=[];
    if(Array.isArray(look?.themes))for(const entry of look.themes.slice(0,maxThemes)){
      try{
        const t=validate(entry);
        if(!themes.some(item=>item.name===t.name))themes.push(t);
      }catch{ /* Ignore an invalid entry without losing other saved designs. */ }
    }
    selected=themes.find(t=>t.name===look?.selected);
  }
  function persist(saveMode=false){
    try{
      if(saveMode){
        if(mode==='system'&&!root.dataset.defaultTheme)localStorage.removeItem(MODE);
        else localStorage.setItem(MODE,mode);
      }
      localStorage.setItem(LOOK,JSON.stringify({style,accent,preset,override,selected:selected?.name,themes}));
      temporary=false;
    }catch{temporary=true}
  }
  function collection(id,appearance=resolved()){
    const {style,font,outline}=presets[id];
    const [surface,ink,accent,line]=presets[id][appearance];
    return {name:presets[id].name||motifs[id],style,font,outline,motif:motifs[id]?id:'none',surface,ink,accent,line,scene:'plain',hue:0};
  }
  function active(){
    return preview||selected||(preset?collection(preset):null);
  }
  const customProperties=['input-rule','panel','ink','accent','on-accent','field','rule','rail','bg','muted','deep','soft','tint'];
  function paint(el,t){
    el.toggleAttribute('data-custom-theme',!!t);
    if(!t){
      for(const key of customProperties)el.style.removeProperty('--bt-'+key);
      for(const key of ['font','outline','motif'])delete el.dataset[key];
      return;
    }
    const {ink,surface:panel,line,font,outline,motif}=t;
    const accent=readable(t.accent,panel,ink);
    function softColor(amount){
      const color=blend(panel,accent,amount);
      return contrast(color,ink)>=4.5?color:panel;
    }
    const bg=softColor(motif==='ribbon'?.11:.075);
    const values={panel,ink,accent,'on-accent':contrast(accent,'#ffffff')>=4.5?'#ffffff':'#000000',
      field:line,rule:line,'input-rule':readable(line,panel,ink,3.05),rail:softColor(.035),bg,
      muted:readable(blend(panel,ink,.75),softColor(.11),ink),deep:blend(accent,ink,.32),
      soft:softColor(.105),tint:softColor(.05)};
    Object.assign(el.dataset,{font,outline,motif});
    if(motif==='none')delete el.dataset.motif;
    for(const [token,color] of Object.entries(values))el.style.setProperty('--bt-'+token,color);
  }
  // The three original shapes from web/icon.svg. Leave the static source intact
  // for offline exports, printed worksheets and pages without JavaScript.
  function paintMark(el){
    const css=getComputedStyle(el);
    const [main,panel,ink]=['accent','panel','ink'].map(key=>css.getPropertyValue('--bt-'+key)
      .trim().replace(/^#([a-f\d])([a-f\d])([a-f\d])$/i,'#$1$1$2$2$3$3'));
    if(![main,panel,ink].every(hex))return;
    const soft=readable(blend(main,panel,.30),panel,main,3);
    const deep=contrast(main,ink)<1.2?blend(main,soft,.5):blend(main,ink,.48);
    const svg='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="64" height="64">'+
      '<path fill="'+main+'" d="M5 15Q5 4 16 4H29V18Q29 30 17 30H5ZM33 4H42A13 13 0 0 1 42 30Q33 30 33 20Z"/>'+
      '<path fill="'+soft+'" d="M5 34H17Q29 34 29 46V60H16Q5 60 5 49Z"/>'+
      '<path fill="'+deep+'" d="M33 44Q33 34 43 34H46A13 13 0 0 1 46 60H33Z"/></svg>';
    const url='data:image/svg+xml,'+encodeURIComponent(svg);
    el.style.setProperty('--bt-brand-image','url("'+url+'")');
    if(el!==root)return;
    root.style.setProperty('--bt-brand-soft',soft);
    root.style.setProperty('--bt-brand-deep',deep);
    const tab=document.querySelector('link[rel="icon"]');
    if(tab&&tab.href!==url)tab.href=url;
  }
  // Standalone centres embed the theme script before their stylesheet.
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',()=>paintMark(root),{once:true});
  // A Workshop desk can pin one of its six built-in looks. This layer is
  // local to the displayed document. Global preferences keep following other
  // tabs underneath it and are restored when the user leaves that desk.
  const workspaceModes={clean:'light',dark:'dark',koi:'light',lake:'dark',bloom:'light',ribbon:'light'};
  let workspaceKey='';
  function workspace(key){
    const next=typeof key==='string'&&Object.hasOwn(workspaceModes,key)?key:'';
    if(workspaceKey===next)return;
    workspaceKey=next;
    apply();
  }
  function apply(){
    const local=workspaceModes[workspaceKey];
    const custom=local?(Object.hasOwn(presets,workspaceKey)?collection(workspaceKey,local):null):active();
    const theme=local||(custom?tone(custom):resolved());
    Object.assign(root.dataset,{theme,style:custom?.style||(local?'clean':style),accent:custom?'custom':local?'cobalt':accent});
    paint(root,custom);
    root.toggleAttribute('data-glass',!local&&preset==='glass'&&!preview&&!selected);
    if(!local&&preset&&override&&!preview&&!selected){
      // Accent swatches may recolour a collection without removing its artwork.
      root.dataset.accent=accent;
      for(const token of ['accent','deep','soft','tint','on-accent'])root.style.removeProperty('--bt-'+token);
    }
    if(document.readyState!=='loading')paintMark(root);
    if(dialog?.open&&!draft)markChoices();
    window.dispatchEvent(new CustomEvent('bengkel-themechange',{detail:{
      mode:local||selected||preview?theme:mode,theme,style:root.dataset.style,accent:root.dataset.accent
    }}));
  }
  function set(values){
    if(values.mode!==undefined)mode=modes.includes(values.mode)?values.mode:'system';
    if(styles.includes(values.style)){style=values.style;preset='';override=false}
    if(accents.includes(values.accent)){accent=values.accent;override=!!preset}
    if(Object.keys(presets).includes(values.preset)){preset=values.preset;override=false}
    selected=undefined;
    persist(values.mode!==undefined);apply();
  }
  read();apply();
  light?.addEventListener?.('change',()=>{if(mode==='system')apply()});
  const refresh=()=>{if(!temporary){read();apply()}};
  window.addEventListener('storage',e=>{if(e.key===MODE||e.key===LOOK||e.key===null)refresh()});
  window.addEventListener('pageshow',e=>{if(e.persisted)refresh()});

  const paths={
    wand:'M4 20l-1-1 12-12 2 2L5 21zM5 3v5M2.5 5.5h5M18 14v6M15 17h6M17 2v3M15.5 3.5h3',
    pen:'M15 5l4 4M4 20l5-1L21 7l-4-4L5 15Z',
    arrow:'M20 12H4M11 5l-7 7 7 7',
    copy:'M8 9a1 1 0 0 1 1-1h11v13H8ZM4 16V3h11',
    system:'M3 4h18v13H3zM12 17v3M8 20h8',
    light:'M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0',
    dark:'M20.8 13a9 9 0 0 1-17.7-2.6A9 9 0 0 1 11 3a7.4 7.4 0 0 0 9.8 10Z',
    close:'M6 6l12 12M6 18 18 6',check:'M5 12l5 5L20 7'
  };
  const icon=id=>'<svg aria-hidden="true" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="'+paths[id]+'"/></svg>';
  function group(type,title,choices,preview){
    return '<div class="bt-group bt-'+type+'" role="group" aria-labelledby="bt-'+type+'">'+
      '<div id="bt-'+type+'" class="bt-label">'+title+'</div><div class="bt-options">'+choices.map(id=>{
        const label=id[0].toUpperCase()+id.slice(1);
        return '<button type="button" data-bt-choice="'+type+'" value="'+id+'" title="'+label+'">'+
          preview(id)+'<span>'+label+'</span></button>';
      }).join('')+'</div></div>';
  }
  const $=s=>dialog.querySelector(s);
  const all=s=>dialog.querySelectorAll(s);
  function markChoices(){
    const states={mode:selected?'':mode,style:active()?'':style,accent:active()&&!override?'':accent,preset:selected?'':preset};
    for(const button of all('[data-bt-choice]')){
      button.setAttribute('aria-pressed',String(states[button.dataset.btChoice]===button.value));
    }
    const list=$('.bt-list');
    list.hidden=!themes.length;
    // Keep focus when a theme is selected or another tab changes its mode.
    const rows=$('.bt-rows');
    const library=JSON.stringify(themes);
    if(rows.dataset.version!==library){
      rows.dataset.version=library;
      rows.replaceChildren();
      for(const [i,t] of themes.entries()){
        const row=document.createElement('div');
        row.className='bt-saved';
        row.innerHTML='<button type="button" data-use="'+i+'"><i></i><span></span>'+icon('check')+'</button>'+
          '<button type="button" data-edit="'+i+'">'+icon('pen')+'Edit</button>';
        row.querySelector('span').textContent=t.name;
        row.querySelector('i').style.background='linear-gradient(120deg,'+t.surface+' 33%,'+t.accent+' 33% 66%,'+t.ink+' 66%)';
        row.querySelector('[data-edit]').setAttribute('aria-label','Edit '+t.name);
        rows.append(row);
      }
    }
    for(const btn of all('[data-use]'))btn.setAttribute('aria-pressed',String(themes[btn.dataset.use]===selected));
    $('.bt-state').textContent=temporary?'Storage unavailable. Changes apply to this page only.':
      selected?'Your theme sets its own colours. Choose a preset to switch back.':
      preset?'Build your own to edit these colours, fonts and outlines.':'Changes apply across Bengkel in this browser.';
  }
  function header(title,action=''){
    return '<div class="bt-head"><i class="bt-live-mark" aria-hidden="true"></i><h2 id="bt-title">'+title+'</h2>'+action+
      '<button type="button" data-bt-done aria-label="Close appearance">'+icon('close')+'</button></div>';
  }
  const saveButton=(label,attr)=>'<button type="button" '+attr+' class="bt-save">'+label+'</button>';
  function picker(){
    draft=original=preview=undefined;
    delete dialog.dataset.editor;
    delete dialog.dataset.preview;
    dialog.removeAttribute('aria-label');
    dialog.innerHTML=header('Appearance','<button type="button" data-create>'+icon('wand')+'Build your own</button>')+
      '<div class="bt-settings">'+
      '<div class="bt-list"><div class="bt-label">My themes</div><div class="bt-rows"></div></div>'+
      '<div class="bt-group bt-presets" role="group" aria-label="Featured themes"><div class="bt-label">Featured themes</div><div class="bt-options">'+
      Object.keys(presets).map(id=>'<button type="button" data-bt-choice="preset" value="'+id+'">'+
        '<span class="bt-sample" aria-hidden="true"><i></i>'+icon('check')+'</span>'+(presets[id].name||motifs[id])+'</button>').join('')+
      '</div></div>'+
      group('style','Base style',styles,()=>'<span class="bt-sample" aria-hidden="true"><i><b>Aa</b><em></em><em></em></i>'+icon('check')+'</span>')+
      group('accent','Accent colour',accents,id=>'<i data-accent="'+id+'" aria-hidden="true">'+icon('check')+'</i>')+
      group('mode','Mode',modes,icon)+
      '<p role="status" class="bt-state"></p></div><div class="bt-foot"><button type="button" data-bt-reset>Reset to defaults</button>'+
      saveButton('Done','data-bt-done')+'</div>';
    markChoices();
  }
  function copySource(){
    if(active()&&!override)return {...active()};
    const css=getComputedStyle(root);
    function color(key,def){
      const value=css.getPropertyValue('--bt-'+key).trim();
      return hex(value)?value:def;
    }
    if(active())return {...active(),accent:color(accent,active().accent)};
    const surface=color('panel','#ffffff'),ink=color('ink','#17202c');
    return {name:'My theme',surface,ink,accent:color('accent','#2954ce'),line:color('field',blend(surface,ink,.3)),
      scene:'plain',hue:0,style,font:'default',outline:'default',motif:'none'};
  }
  function choice(key,title,items){
    const options=Object.entries(items).map(([id,label])=>'<option value="'+id+'">'+label+'</option>').join('');
    return '<label>'+title+'<select data-field="'+key+'">'+options+'</select></label>';
  }
  const fields={surface:'Surface',ink:'Text',accent:'Accent',line:'Outline'};
  const colors=Object.entries(fields).map(([name,label])=>
    '<div class="bt-color"><label for="bt-'+name+'">'+label+'</label><div>'+
    '<input type="color" aria-label="'+label+' colour" data-swatch="'+name+'">'+
    '<input type="text" maxlength="7" autocomplete="off" spellcheck="false" data-field="'+name+'" id="bt-'+name+'"></div></div>').join('');
  function editor(t){
    original=t;
    draft=copySource();
    if(t)draft={...t};
    else if(themes.some(item=>item.name===draft.name)){
      const base=draft.name.slice(0,28);
      for(let n=2;themes.some(item=>item.name===draft.name);n++)draft.name=base+' '+n;
    }
    dialog.dataset.editor='';
    dialog.innerHTML=header(t?'Edit theme':'Build your own','<button type="button" data-json>'+icon('copy')+'Copy JSON</button>')+
      '<div class="bt-settings">'+
      '<div class="bt-tabs"><button type="button" data-page="design">'+icon('pen')+'Design</button>'+
      '<button type="button" data-page="ai">'+icon('wand')+'Use AI</button></div>'+
      '<section data-screen="design">'+
      '<div class="bt-demo" aria-hidden="true"><div><i class="bt-live-mark"></i><span><strong></strong><small>Today’s tasks</small></span><b>+ Add</b></div></div>'+
      '<label>Theme name<input type="text" data-field="name" maxlength="32" autocomplete="off" placeholder="Name your theme"></label>'+
      '<div class="bt-grid">'+choice('style','Base style',{clean:'Clean',pixel:'Pixel',sharp:'Sharp',paper:'Paper'})+
      choice('motif','Artwork',motifs)+choice('font','Font',fonts)+choice('outline','Outlines',outlines)+'</div>'+
      '<div class="bt-colors">'+colors+'</div><p class="bt-contrast"></p>'+
      (t?'<button type="button" data-remove>Remove theme</button>':'')+'</section>'+
      '<section data-screen="ai" hidden>'+
      '<h3>Design with your AI</h3><p>Describe the look you want. Copy the prompt into Claude, Codex, ChatGPT or another assistant.</p>'+
      '<label>Your idea<textarea rows="2" maxlength="700" data-idea placeholder="A wildflower journal with deep plum ink and fine borders"></textarea></label>'+
      '<button type="button" data-prompt>'+icon('copy')+'Copy prompt</button>'+
      '<p>Only your idea and theme settings go into the prompt. Nothing is sent automatically.</p>'+
      '<label>Paste the AI reply<textarea data-reply rows="5" maxlength="8192" spellcheck="false" placeholder="Paste theme JSON here"></textarea></label>'+
      '<button type="button" data-example>Try an example</button></section>'+
      '<div class="bt-clipboard" hidden><label>Copy this text<textarea readonly rows="3"></textarea></label></div>'+
      '<p role="status" class="bt-message"></p></div>'+
      '<div class="bt-foot"><button type="button" data-back>'+icon('arrow')+'<span>Cancel</span></button>'+
      '<button type="button" data-preview>Preview</button>'+saveButton('Save theme','data-save')+
      saveButton('Review design','data-import')+'</div>';
    fill();
    tab('design');
  }
  function tab(page){
    for(const b of all('[data-page]'))b.setAttribute('aria-pressed',String(b.dataset.page===page));
    for(const section of all('[data-screen]'))section.hidden=section.dataset.screen!==page;
    for(const b of all('[data-preview],[data-save],[data-json]'))b.hidden=page==='ai';
    $('[data-import]').hidden=page!=='ai';
    $('.bt-settings').scrollTop=0;
    $('.bt-clipboard').hidden=true;
    message('');
    $('[data-page="'+page+'"]').focus();
  }
  function fill(){
    for(const field of all('[data-field]'))field.value=draft[field.dataset.field];
    updateDemo();
  }
  function updateDemo(){
    const demo=$('.bt-demo'),notice=$('.bt-contrast');
    demo.querySelector('strong').textContent=draft.name.trim()||'My workspace';
    for(const input of all('[data-swatch]')){
      const value=draft[input.dataset.swatch];
      if(hex(value))input.value=value;
    }
    const t={...draft,name:'Preview'};
    try{
      const valid=validate(t);
      paint(demo,valid);
      paintMark(demo);
      Object.assign(demo.dataset,{style:t.style,theme:tone(t)});
      const adjusted=readable(t.accent,t.surface,t.ink)!==valid.accent;
      notice.textContent='Text contrast '+contrast(t.ink,t.surface).toFixed(1)+':1'+(adjusted?' · Accent adjusted for readability.':'');
      notice.removeAttribute('data-warning');
    }catch(e){
      notice.textContent=e.message;
      notice.dataset.warning='';
    }
  }
  function message(text,problem=false){
    const msg=$('.bt-message');
    msg.textContent=text;
    msg.toggleAttribute('data-warning',problem);
    if(text)msg.scrollIntoView({block:'nearest'});
  }
  function togglePreview(value){
    preview=value;
    dialog.toggleAttribute('data-preview',!!value);
    if(value)dialog.setAttribute('aria-label','Preview '+value.name);
    else dialog.removeAttribute('aria-label');
    $('.bt-head').hidden=$('.bt-settings').hidden=$('[data-preview]').hidden=!!value;
    $('[data-back] span').textContent=value?'Back to editing':'Cancel';
    apply();
    $(value?'[data-back]':'[data-preview]').focus();
  }
  function back(){
    if(preview)return togglePreview();
    picker();$('[data-create]').focus();
  }
  function save(remove=false){
    const changed=original&&themes.find(t=>t.name===original.name);
    if(original&&JSON.stringify(changed)!==JSON.stringify(original))
      fail('This theme changed in another tab. Reopen it to edit the latest version.');
    if(remove){
      themes=themes.filter(t=>t!==changed);
      if(selected===changed)selected=undefined;
    }else{
      const t=validate(draft);
      if(themes.some(item=>item!==changed&&item.name.toLowerCase()===t.name.toLowerCase()))
        fail('That name is taken. Choose another name to keep both themes.');
      if(!original&&themes.length>=maxThemes)fail('You have 12 themes. Remove one or edit an existing theme.');
      if(original)themes[themes.indexOf(changed)]=t;
      else themes.push(t);
      selected=t;preset='';override=false;
    }
    persist();
    picker();apply();
    $('.bt-save').focus({preventScroll:true});
  }
  function promptText(){
    const idea=$('[data-idea]').value.trim();
    let sample;
    try{sample=validate(draft)}catch{sample=copySource()}
    return [
      'Design a Bengkel interface theme. '+(idea||'Create a fresh variation of the current design.'),
      'Return one JSON object only. Here is the starting design and the required format.',
      JSON.stringify(sample),
      'Use a distinct name of 1–32 characters. Use #RRGGBB for surface, ink (text), accent (actions) and line (outlines).',
      'Choose readable colours with at least 4.5:1 contrast for ink and accent against surface.',
      'style: clean, pixel, sharp or paper. font: default, sans, system, serif or mono.',
      'outline: default, soft, strong or dashed. motif: none, ribbon (bows), bloom (flowers) or mono (geometric).',
      'Keep scene and hue unchanged. Do not add fields, code, links or images.'
    ].join('\n');
  }
  async function copy(text,label){
    const area=$('.bt-clipboard');
    try{
      await navigator.clipboard.writeText(text);
      if(area.isConnected)message(label+' copied.');
    }catch{
      if(!area.isConnected)return;
      area.hidden=false;
      const field=area.querySelector('textarea');
      field.value=text;field.focus();field.select();
      message('Copy the selected text to your clipboard.');
    }
  }
  function importTheme(){
    const text=$('[data-reply]').value.trim();
    if(!text||text.length>8192)fail('Paste a single theme JSON object.');
    let value;
    try{value=JSON.parse(text.replace(/^```(?:json)?\s*([\s\S]*?)\s*```$/i,'$1'))}
    catch{fail('That reply could not be read. Paste only the JSON between { and }.')}
    draft=validate(value);
    fill();tab('design');
  }
  function editClick(b){
    if(b.hasAttribute('data-back'))return back();
    if(b.hasAttribute('data-preview'))return togglePreview(validate(draft));
    if(b.hasAttribute('data-save'))return save();
    if(b.hasAttribute('data-remove')){
      if(b.dataset.remove==='confirm')return save(true);
      b.dataset.remove='confirm';b.textContent='Confirm removal';return;
    }
    if(b.dataset.page)return tab(b.dataset.page);
    if(b.hasAttribute('data-json'))return copy(JSON.stringify(validate(draft),null,2),'Theme JSON');
    if(b.hasAttribute('data-prompt'))return copy(promptText(),'Prompt');
    if(b.hasAttribute('data-example')){
      const example={...collection('bloom'),name:'Plum garden',surface:'#fff6eb',ink:'#481933',accent:'#943955',line:'#c28e94',outline:'dashed'};
      $('[data-reply]').value=JSON.stringify(example,null,2);
      message('Example ready. Review it before saving.');return;
    }
    if(b.hasAttribute('data-import'))importTheme();
  }
  function open(){
    if(workspaceKey)return window.dispatchEvent(new Event('bengkel-workspacethemes'));
    if(dialog?.open)return;
    if(!dialog){
      dialog=document.createElement('dialog');
      dialog.id='bt-dialog';dialog.setAttribute('aria-labelledby','bt-title');
      dialog.addEventListener('click',e=>{
        const b=e.target.closest('button');
        if(!b)return;
        if(b.hasAttribute('data-bt-done'))return dialog.close();
        if(draft){
          try{editClick(b)}catch(error){
            if(preview)togglePreview();
            message(error.message,true);
          }
        }else if(b.hasAttribute('data-create'))editor();
        else if(b.hasAttribute('data-edit'))editor(themes[b.dataset.edit]);
        else if(b.hasAttribute('data-use')){
          selected=themes[b.dataset.use];preset='';override=false;persist();apply();
        }else if(b.hasAttribute('data-bt-reset'))set({style:'clean',accent:'cobalt',mode:fallback});
        else if(b.dataset.btChoice)set({[b.dataset.btChoice]:b.value});
      });
      dialog.addEventListener('input',e=>{
        if(!draft)return;
        const field=e.target,key=field.dataset.field||field.dataset.swatch;
        message('');
        $('.bt-clipboard').hidden=true;
        if(!key)return;
        draft[key]=field.value;
        if(field.dataset.swatch)$('[data-field="'+key+'"]').value=field.value;
        updateDemo();
      });
      dialog.addEventListener('cancel',e=>{
        if(draft){e.preventDefault();back()}
      });
      dialog.addEventListener('close',()=>{
        if(dialog.open)return;
        const restore=!!preview;
        draft=original=preview=undefined;
        dialog.replaceChildren();
        if(restore)apply();
      });
      // Keep shortcuts in the underlying tool from acting on a draft.
      dialog.addEventListener('keydown',e=>e.stopPropagation());
      document.body.append(dialog);
    }
    picker();dialog.showModal();
    $('#bt-title').tabIndex=-1;
    $('#bt-title').focus({preventScroll:true});
    $('.bt-settings').scrollTop=0;
    apply();
  }
  function applyLook(mode,preset){
    if(!modes.includes(mode)||preset&&!Object.hasOwn(presets,preset))return;
    set({style:'clean',accent:'cobalt',mode,preset});
  }
  window.BengkelTheme={get:()=>workspaceModes[workspaceKey]||(selected?tone(selected):mode),set:value=>set({mode:value}),applyLook,workspace,open};
})();
