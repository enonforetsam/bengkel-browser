'use strict';
// The file never enters the project. Only a user-confirmed measurement is retained.
window.BKFiles=(()=>{
  const text=v=>typeof v==='string'?v:'';
  const ext=name=>text(name).match(/\.([a-z0-9]{1,12})$/i)?.[1].toLowerCase()||'';
  const chars=s=>Array.from(text(s).trim()).length;
  const units=['one','two','three','four','five','six','seven','eight','nine','ten'];
  function suggestions(a,c){
    const coverage=Array.isArray(a.canvas.coverage)?a.canvas.coverage:[];
    const lines=coverage.filter(r=>c.ruleKey&&r.key===c.ruleKey&&r.state!=='optional'&&r.state!=='excluded').map(r=>r.text);
    // When one paragraph produces several tasks, use the extracted limit in
    // each task's title. A sibling task may refer to a different file.
    const shared=/^instruction-/.test(c.ruleKey)&&lines.some(s=>coverage.some(r=>r.key&&r.key!==c.ruleKey&&r.text===s));
    // A shared sentence may mention a video, a repository and a PDF. Keep
    // the deck limits off unrelated deliverables and unchosen alternatives.
    const peers=(a.cards||[]).filter(x=>x.required&&['Filename','Size','Format'].includes(x.tag));
    const single=['Filename','Size','Format'].includes(c.tag)&&peers.every(x=>peers.filter(y=>y.tag===x.tag).length===1);
    const extra=single?peers.map(x=>x.source):[];
    const choice=Array.isArray(c.choices)&&c.choices.length;
    const readme=c.tag==='Filename'&&/\bREADME\.md\b/.test(c.title);
    const link=c.tag==='Demo'&&/\b(?:link|url)\b/i.test(c.title);
    const s=choice?text(c.choice):(readme||shared||link)?c.title:[c.title,c.source,...lines,...extra].join(' ');
    const rules=/\b(?:demo|video|repo|site)\b/i.test(c.title)&&/\b(?:PDF|ZIP)\b/i.test(s)&&
      !/\b(?:PDF|ZIP)\b/i.test(c.title)&&!choice?text(c.title):s;
    // Media vs slides is an output choice. MP4 vs MOV is a container choice
    // for the same recording, so both formats keep the duration in its title.
    const container=choice&&c.choices.every(v=>/^\.?(?:mp4|mov|webm)$/i.test(v));
    const timed=choice?/\b(?:video|mp4|mov|webm|recording|audio|rakaman)\b/i.test(s):
      !['Slides','Code','Site','Filename'].includes(c.tag)&&
      !/\b(?:readme\.md|slide deck|pitch deck|github url)\b/i.test(c.title)&&
      /\b(?:video|recording|demo|rakaman|walkthrough|pitch|audio)\b/i.test(c.title);
    const timing=container&&!shared?[c.title,c.source,...lines].join(' '):s;
    const duration=timing.match(/\b(\d+(?:\.\d+)?|one|two|three|four|five|six|seven|eight|nine|ten)[ -]*(min(?:ute|it)?s?|sec(?:ond)?s?|saat)\b/i);
    const name=readme?'README.md':rules.match(/(?:file\s*name|named|name the file|nama fail)\s*(?:is|:)?\s*["“]?([\w.-]+\.\w{2,6})\b/i)?.[1]||'';
    const format=ext(name)||rules.match(/\b(pdf|docx|pptx|mp4|mov|webm|zip|png|jpe?g|wav|mp3)\b/i)?.[1].toLowerCase()||'';
    const seconds=duration&&timed?(Number(duration[1])||units.indexOf(duration[1].toLowerCase())+1)*(/^m/i.test(duration[2])?60:1):'';
    return {name,format,strict:/\b(?:under|less than|below|kurang daripada)\s+\d+(?:\.\d+)?\s*MB\b/i.test(rules),mb:rules.match(/\b(\d+(?:\.\d+)?)\s*MB\b/i)?.[1]||'',seconds};
  }
  // Metadata only. Do not play, decode into canvas, or follow external URLs.
  function duration(file){
    return new Promise(resolve=>{
      const el=document.createElement('video'),url=URL.createObjectURL(file);
      const timer=setTimeout(()=>finish(null),6500);
      function finish(value){
        clearTimeout(timer);el.onloadedmetadata=el.onerror=null;
        el.removeAttribute('src');el.load();URL.revokeObjectURL(url);resolve(value);
      }
      el.preload='metadata';el.muted=true;
      el.onloadedmetadata=()=>finish(Number.isFinite(el.duration)&&el.duration>0?el.duration:null);
      el.onerror=()=>finish(null);el.src=url;
    });
  }
  async function measure(file,needTime){
    const header=await file.slice(0,12).arrayBuffer();
    const head=String.fromCharCode(...new Uint8Array(header));
    // An ftyp box is shared with non-video formats such as HEIF and AVIF.
    // Accept only recognized major brands, not the filename or MIME type.
    const boxSize=header.byteLength>=12?new DataView(header).getUint32(0):0;
    const brand=head.slice(4,8)==='ftyp'&&boxSize>=16&&boxSize<=file.size?head.slice(8,12):'';
    const magic=head.startsWith('%PDF-')?'pdf':head.startsWith('PK\x03\x04')?'zip':
      head.startsWith('\x89PNG\r\n\x1a\n')?'png':head.startsWith('\xff\xd8\xff')?'jpeg':
      brand==='qt  '?'mov':/^(?:isom|iso[2-9]|mp4[12]|avc1|M4V )$/.test(brand)?'mp4':
      head.startsWith('\x1a\x45\xdf\xa3')?'webm':
      head.startsWith('RIFF')&&head.endsWith('WAVE')?'wav':'';
    const seconds=needTime||['mp4','mov','wav','webm'].includes(magic)||/^(audio|video)\//.test(file.type)?await duration(file):null;
    let sha256='';
    if(file.size<=128*1024*1024&&crypto.subtle){
      const hash=await crypto.subtle.digest('SHA-256',await file.arrayBuffer());
      sha256=Array.from(new Uint8Array(hash),b=>b.toString(16).padStart(2,'0')).join('');
    }
    return {name:file.name,size:file.size,magic,seconds,sha256};
  }
  function findings(f,r){
    const results=[];
    const add=(label,pass)=>results.push({label,pass});
    const extension=ext(f.name),kind=r.format||extension;
    const expected=kind==='jpg'?'jpeg':kind;
    const known=['pdf','png','jpeg','zip','mp4','mov','webm','wav'].includes(expected);
    add(f.size.toLocaleString()+' bytes'+(r.mb?(r.strict?' · under ':' · maximum ')+r.mb+' MB':''),f.size>0&&(!r.mb||(r.strict?f.size<Number(r.mb)*1e6:f.size<=Number(r.mb)*1e6)));
    if(r.name)add('Expected '+r.name,f.name===r.name);
    if(r.format)add('Extension .'+r.format,extension===r.format);
    if(known)add(expected.toUpperCase()+' header',f.magic===expected);
    else add('File contents · inspect the format manually',null);
    if(r.seconds||['mp4','mov','wav','webm'].includes(f.magic)||f.seconds!=null)add((!Number.isFinite(f.seconds)?'Duration unavailable':Number(f.seconds.toFixed(3))+' seconds')+
      (r.seconds?' · maximum '+r.seconds+' seconds':''),!Number.isFinite(f.seconds)?null:!r.seconds||f.seconds<=Number(r.seconds));
    if(!f.sha256)add('No fingerprint · requires a secure browser and a file up to 128 MiB',null);
    return results;
  }
  function status(c){
    const f=c.fileCheck;
    if(!f)return '';
    if(f.stale)return 'File needs a new check';
    if(!f.rules||!Number.isFinite(f.size)||typeof f.name!=='string')return 'File could not be verified';
    const rows=findings(f,f.rules);
    if(rows.some(r=>r.pass===false))return 'File does not match';
    if(rows.some(r=>r.pass==null))return 'File partly unverified';
    return 'File checks passed';
  }
  const blocked=c=>!!c.fileCheck&&status(c)!=='File checks passed';
  function summaryCheck(a,c,repaint){
    const {h,button}=a,f=c.fileCheck;
    return h('div','sub-file',
      f&&h('span',blocked(c)?'fn-alert':'fn-valid',status(c)+' · '+text(f.name)),
      button(f?'Recheck file':'Check a file','file-down',()=>open(a,c,repaint),'ws-btn outline'));
  }
  function open(a,c,repaint){
    const {h,button,input,field}=a,m=a.modal('Check a file','fn-review sub-check');
    const original=c.fileCheck,defaults=(!original?.stale&&original?.rules)||suggestions(a,c);
    const file=h('input','ws-input');file.type='file';
    const name=input(defaults.name,'Any name',255);
    const format=input(defaults.format,'pdf, mp4, …',12);
    const mb=input(defaults.mb,'No limit',12),seconds=input(defaults.seconds,'No limit',10);
    for(const el of [mb,seconds]){el.type='number';el.min='0.001';el.step='any'}
    const strict=h('input');strict.type='checkbox';strict.checked=!!defaults.strict;
    const report=h('div','sub-result');report.setAttribute('role','status');
    const limit=h('p','ws-hint','Check the suggested limits. Blank fields skip that rule. 1 MB = 1,000,000 bytes. The header check cannot verify the contents, identity or quality of your work.');
    const prev=original&&h('div','fn-source','Last check · '+text(original.name)+' · '+status(c),
      original.sha256&&h('small','sub-digest','SHA-256 '+original.sha256));
    m.body.append(h('strong','',c.title),h('p','ws-hint','Choose a file on this device. It stays here and does not count towards attachment storage.'));
    if(prev)m.body.append(prev);
    m.body.append(field('Final file',file),h('div','ws-fields',field('Exact filename',name),field('Extension',format)),
      h('div','ws-fields',field('Maximum MB',mb),field('Maximum seconds',seconds)),
      h('label','fn-check',strict,'File must be strictly under the size limit'),limit,report,
      h('p','ws-hint','Saving keeps the filename, limits, measurements and SHA-256 fingerprint in the project and private backups. Keep the original file separately.'));
    let result,version=0;
    const clear=()=>{version++;result=null;save.disabled=true;report.replaceChildren();m.error.textContent=''};
    const check=button('Run checks','list-checks',async()=>{
      clear();
      const choice=file.files[0],ticket=version;
      if(!choice){m.error.textContent='Choose a file first.';file.focus();return}
      const rules={name:name.value.trim(),format:format.value.trim().toLowerCase().replace(/^\./,''),mb:mb.value,strict:strict.checked,seconds:seconds.value};
      if(!mb.reportValidity()||!seconds.reportValidity())return;
      if(rules.format&&!/^[a-z0-9]{1,12}$/.test(rules.format)){m.error.textContent='Use one extension, such as pdf.';return}
      check.disabled=true;check.setAttribute('aria-busy','true');report.textContent='Reading file on this device…';
      try{
        const facts=await measure(choice,!!rules.seconds);
        if(ticket!==version||!m.d.open)return;
        result={...facts,rules,at:new Date().toISOString()};
        paint(result);
        save.disabled=false;
        report.scrollIntoView({block:'nearest'});
      }catch{if(ticket===version)report.textContent='Could not read this file. Choose it again or try another file.'}
      finally{check.disabled=false;check.removeAttribute('aria-busy')}
    },'ws-btn outline');
    function paint(f){
      report.replaceChildren(h('strong','',status({fileCheck:f})),...findings(f,f.rules).map(r=>
        h('span',r.pass==null?'ws-hint':r.pass?'fn-valid':'fn-alert',(r.pass==null?'Unknown':r.pass?'Pass':'Fail')+' · '+r.label)));
      if(original?.sha256&&f.sha256)report.append(h('small','',original.sha256===f.sha256?'Same file fingerprint.':'Different file. Review it again.'));
      if(blocked({fileCheck:f}))report.append(h('p','ws-hint','Saving this result blocks sign-off until the file passes or you remove this check and provide other evidence.'));
    }
    if(original?.rules&&Number.isFinite(original.size))paint(original);
    if(original)m.body.append(button('Remove saved check','trash-2',async()=>{await a.patch(c.id,{fileCheck:null});m.close();repaint()}));
    m.footer.append(check);
    const save=a.submit(m,'Save check',async()=>{
      if(!result)throw Error('Run the checks first.');
      await a.patch(c.id,{fileCheck:result});m.close();repaint();
    });
    save.disabled=true;
    for(const el of [file,name,format,mb,seconds,strict])el.oninput=clear;
    m.show(file);
  }
  return {measure,findings,suggestions,summaryCheck,blocked,status,chars};
})();
