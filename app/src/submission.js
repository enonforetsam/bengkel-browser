'use strict';
// A local record of a hand-in is separate from the mutable project.
window.BKSubmission=(()=>{
  const list=v=>Array.isArray(v)?v:[];
  const text=v=>typeof v==='string'?v:'';
  const stamp=iso=>new Date(iso).toLocaleString();
  const fields={title:'Project title',challenge:'Selected challenge',summary:'Summary',
    repo:'HTTPS repository',demo:'Deployed site URL',video:'Demo video link'};
  const history=canvas=>list(canvas.submissions).filter(x=>x&&typeof x.at==='string');
  const heading=(x,i)=>'Version '+i+' · '+stamp(x.at)+(x.receipt?' · Receipt noted':' · Self-reported');
  function deckCheck(p,cards){
    const card=cards.find(c=>c.id===p.deck);
    const f=card?.fileCheck;
    return f&&!window.BKFiles.blocked(card)&&f.size<=10000000&&f.magic==='pdf'&&/\.pdf$/i.test(f.name)?f:null;
  }
  function issues(p,cards){
    if(!p)return [];
    const out=[];
    if(!text(p.submitter).trim())out.push(p.apu?'Name the submitting team leader.':'Name the submitter.');
    if(p.outdated)out.push('A deadline changed. Review the submission cutoff and save the pack again.');
    if(!text(p.cutoff))out.push('Choose a cutoff or enter one as written in the brief.');
    if(p.apu){
      if(!text(p.title).trim()||!text(p.challenge).trim())out.push('Enter the title and challenge.');
      if(window.BKFiles.chars(p.summary)<50)out.push('Write at least 50 characters for the summary.');
      for(const k of ['repo','demo','video']){
        const url=window.BKExtras.link(p[k]);
        if(!url||k==='repo'&&url.protocol!=='https:')out.push('Check the '+fields[k]+'.');
      }
      if(!deckCheck(p,cards))out.push('Check a PDF pitch deck up to 10 MB in Final checks and select it here.');
      if(!p.lock)out.push('Confirm the leader and final lock.');
    }
    if(text(p.ack)&&!p.confirmed)out.push('Confirm the required acknowledgements.');
    return out;
  }
  function describe(c){
    const f=c.fileCheck;
    return [c.title,c.choice,c.evidence,c.replySummary!==c.evidence&&c.replySummary,c.url,c.attachment?.name,f&&f.name].filter(x=>typeof x==='string'&&x).join(' · ');
  }
  function copyText(p,cards){
    const lines=['Submitter · '+(p.submitter||'—'),'Cutoff · '+(p.cutoff||'—')];
    if(p.apu){
      for(const [k,label] of Object.entries(fields))lines.push(label+' · '+(p[k]||'—'));
      lines.push('PDF pitch deck · '+(deckCheck(p,cards)?.name||'Missing'),'Team leader only. The final submission locks the entry and PDF.');
    }else lines.push(...cards.filter(c=>c.required).map(describe));
    if(p.extra)lines.push(p.extra);
    if(p.ack)lines.push('Acknowledgements · '+p.ack);
    return lines.join('\n');
  }
  function pack(a,repaint){
    const {h,button,input,field}=a,m=a.modal('Submission pack','fn-review sub-check');
    const source=a.canvas.pack||{},old=!!a.canvas.pack;
    const checkbox=(value,label)=>{const x=h('input');x.type='checkbox';x.checked=!!value;x.setAttribute('aria-label',label);return x};
    const textarea=(value,limit)=>{const x=h('textarea','ws-input');x.maxLength=limit;x.value=text(value);return x};
    const mode=h('select','ws-input');
    mode.setAttribute('aria-label','Submission format');
    mode.add(new Option('Project requirements','project'));mode.add(new Option('APU hackathon · 7 fields','apu'));
    mode.value=source.apu?'apu':'project';
    const owner=input(source.submitter,'Who will submit?',90);
    const dates=[...new Set(a.cards.filter(c=>c.required&&c.due).map(c=>[c.due,c.dueTime,c.cutoff?.localZone||'local time'].filter(Boolean).join(' ')))];
    const due=input((source.outdated?null:source.cutoff)??(dates.length===1?dates[0]:''),'Date, time and time zone',140);
    const apu=h('section','sub-panel');
    const count=h('small','ws-hint');count.setAttribute('aria-live','polite');
    const controls={};
    for(const [key,label] of Object.entries(fields)){
      const value=source[key]??(key==='title'?a.project.name:'');
      const el=key==='summary'?textarea(value,3000):input(value,['repo','video','demo'].includes(key)?'https://…':label,key==='title'||key==='challenge'?250:2048);
      apu.append(field(label,el));
      if(key==='summary')apu.append(count);
      controls[key]=el;
    }
    const deck=h('select','ws-input');deck.setAttribute('aria-label','PDF pitch deck · up to 10 MB');
    deck.add(new Option('Select a checked PDF…',''));
    for(const c of a.cards)if(deckCheck({deck:c.id},[c]))deck.add(new Option(c.title+' · '+c.fileCheck.name,c.id,false,c.id===source.deck));
    const lock=checkbox(source.lock,'Confirm leader and final lock');
    apu.append(field('PDF pitch deck · up to 10 MB',deck),
      h('label','fn-check',lock,'I confirmed that only the team leader submits and the entry and PDF lock after submission.'));
    const extra=textarea(source.extra,4000),ack=textarea(source.ack,1000);
    extra.placeholder='One portal question and answer per line';
    ack.placeholder='For example, each contributor must approve the final version.';
    const consent=checkbox(source.confirmed,'Confirm acknowledgements');
    const confirmation=h('label','fn-check',consent,'All required acknowledgements are complete.');
    const gaps=h('div','fn-alert'),preview=textarea('',100000);preview.readOnly=true;preview.rows=6;
    function draft(){
      const p={submitter:owner.value.trim(),cutoff:due.value.trim(),apu:mode.value==='apu',
        ack:ack.value.trim(),confirmed:!!ack.value.trim()&&consent.checked,extra:extra.value.trim()};
      if(p.apu){
        for(const k of Object.keys(fields))p[k]=controls[k].value.trim();
        p.deck=deck.value;p.lock=lock.checked;
      }
      return p;
    }
    function update(){
      const p=draft();apu.hidden=!p.apu;confirmation.hidden=!p.ack;
      const n=window.BKFiles.chars(controls.summary.value);
      count.textContent=n+' characters · 50 minimum';count.className=n<50?'fn-alert':'fn-valid';
      const missing=issues(p,a.cards);
      gaps.textContent=missing.join(' ')||'Pack complete. Check the official portal for changes.';
      gaps.className=missing.length?'fn-alert':'fn-valid';
      preview.value=copyText(p,a.cards);
    }
    m.body.append(h('p','ws-hint','Prepare a draft for the official portal. Check what you copy. No files or text are sent. Saving a pack makes its missing items part of Final checks.'),
      field('Submission format',mode),field('Designated submitter',owner),field('Submission cutoff',due));
    if(source.outdated)m.body.append(h('p','fn-alert','The previous cutoff was '+(source.cutoff||'unspecified')+'. Confirm the current deadline before saving.'));
    if(dates.length>1)m.body.append(h('div','sub-dates',dates.map(d=>button(d,null,()=>{due.value=d;lock.checked=consent.checked=false;update()},'ws-btn outline'))));
    m.body.append(apu,field('Additional portal fields',extra),field('Required acknowledgements',ack),confirmation,gaps,
      field('Copy preview',preview),button('Copy pack','copy',async()=>{
        try{await navigator.clipboard.writeText(preview.value);m.error.textContent='';a.toast('Submission text copied.')}
        catch{preview.focus();preview.select();m.error.textContent='Use Copy on the selected preview.'}
      },'ws-btn outline'));
    m.body.oninput=e=>{
      if(e.target!==consent&&e.target!==lock){consent.checked=false;lock.checked=false}
      update();
    };
    const persist=async pack=>{
      await a.commit({cards:a.cards,canvas:{...a.canvas,pack}});m.close();repaint();
    };
    if(old)m.footer.append(button('Remove pack','trash-2',()=>persist(null)));
    a.submit(m,'Save pack',()=>persist(draft()));
    update();m.show(mode);
  }
  function snapshot(a,at,receipt){
    const p=a.canvas.pack;
    const reviewed=a.cards.filter(c=>c.required).map(c=>{
      const proof=a.cards.find(t=>t.id===c.evidenceId);
      return {title:c.title,source:c.source,due:c.due,time:c.dueTime,zone:c.cutoff?.localZone,assignee:c.assignee,choice:c.choice,
        reviewer:c.checkedBy,checkedAt:c.checkedAt,evidence:describe(c),linked:proof&&describe(proof),
        fingerprint:c.fileCheck?.sha256,resultRevision:c.resultRevision,reviewPages:c.reviewPages};
    });
    return {at,receipt,reviewed,pack:p?copyText(p,a.cards):'',deckHash:p&&deckCheck(p,a.cards)?.sha256};
  }
  function record(a,receipt){
    const canvas=a.canvas;
    const at=new Date().toISOString();
    return {...canvas,submittedAt:at,submissions:[...history(canvas),snapshot(a,at,receipt.trim())]};
  }
  function display(a,repaint,receipt){
    const {h,button,field}=a,{canvas,cards}=a,p=canvas.pack,versions=history(canvas);
    const problems=issues(p,cards);
    const root=h('div','sub-panel');
    if(!canvas.submittedAt){
      root.append(h('div','sub-file',button(p?'Edit submission pack':'Prepare submission pack','list-checks',()=>pack(a,repaint),'ws-btn outline'),
        p?h('small','',p.submitter||'No submitter',' · ',p.cutoff||'No cutoff'):h('small','ws-hint','Optional · Portal fields, deadline and submitter')));
      if(problems.length)root.append(h('p','fn-alert',problems.join(' ')));
    }
    if(versions.length){
      const last=versions.at(-1);
      const details=h('details','sub-history',h('summary','','Submission history · '+versions.length));
      versions.forEach((x,i)=>{
        const row=h('details','sub-panel',h('summary','',heading(x,i+1)));
        if(x.legacy)row.append(h('p','ws-hint','This earlier version recorded the time only.'));
        if(x.receipt)row.append(h('p','','Receipt · '+x.receipt));
        if(x.pack)row.append(h('blockquote','fn-source',x.pack));
        if(x.deckHash)row.append(h('small','sub-digest','Deck SHA-256 '+x.deckHash));
        for(const r of list(x.reviewed))if(r)row.append(h('div','sub-history-item',
          h('strong','',r.evidence||r.title),r.linked&&h('div','','Linked · '+r.linked),
          h('div','ws-hint',[r.assignee,r.due,r.time,r.zone,r.reviewer&&'Reviewed by '+r.reviewer].filter(Boolean).join(' · ')),
          r.source&&h('blockquote','fn-source',r.source),r.fingerprint&&h('small','sub-digest','SHA-256 '+r.fingerprint),
          list(r.reviewPages).filter(Boolean).map(page=>h('details','pg-source',h('summary','','Reviewed page · '+page.path),
            h('pre','pg-read',page.text),h('small','sub-digest','SHA-256 '+page.fingerprint)))));
        details.append(row);
      });
      root.append(h('small',canvas.submittedAt?'fn-valid':'fn-alert',
        canvas.submittedAt?heading(last,versions.length):'Draft pending · Version '+versions.length+' remains on record.'),details);
    }
    if(canvas.submittedAt){
      root.append(h('div','sub-file',h('small','ws-hint',window.BKWorkspace.backupStatus(a.project.id)),
        button('Download backup','download',()=>window.BKWorkspace.exportProject(a.project.id).then(repaint),'ws-btn outline')));
    }else root.append(field('Receipt or reference (optional)',receipt));
    return root;
  }
  return {issues,display,record,history};
})();
