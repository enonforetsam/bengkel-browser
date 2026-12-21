function studioWidget(key,card){
  const src=card.sources[0],rows=rowsFor(src);
  const has=s=>p.sources.includes(s)&&!p.paused.includes(s);
  const ordered=list=>list.filter(r=>r.stage!==2).concat(list.filter(r=>r.stage===2));
  const items=ordered(rows);
  const date=r=>r.date?dayLabel(r.date):days[r.day];
  const meta=r=>[r.field,date(r),states[r.stage]].filter(Boolean).join(' · ');
  const demo=(source,id)=>!p.live&&has(source)&&rowsFor(source).find(r=>r.id===id);
  const create=(s,label)=>p.live&&has(s)?button('newin',s,icon('plus')+label,'wh-add'):'';
  const add=key==='requests'?'':create(src,({review:'Log run',tests:'Add release check',usage:'Review usage',proofs:'Add proof',
    scope:'Add scope change',balance:'Draft invoice',hours:'Plan retainer hours'})[key]);
  const more=(n,s=src,count=rows.length)=>count>n?button('module',moduleIndex(s),'View all '+count+icon('arrow'),'wh-add'):'';
  const line=(r,glyph='file')=>record(r.id,icon(glyph)+info(r.title,meta(r))+icon('right'),'studio-entry');
  const title=r=>record(r.id,info(r.title,meta(r))+icon('next'),'studio-lead');
  const label=t=>'<span class="studio-label">'+esc(t)+'</span>';
  const note=t=>'<p class="studio-note">'+esc(t)+'</p>';
  const tail=(r,glyph)=>items.filter(x=>x!==r).slice(0,2).map(x=>line(x,glyph)).join('')+more(3)+add;
  const pair=(name,text,cls='')=>'<span class="studio-pair '+cls+'"><span>'+esc(name)+'</span><b>'+esc(text)+'</b></span>';
  // Only render named public fields. Private answers and unrestricted notes
  // stay in the record editor, including all six fields in a model review.
  const fields=(r,spec)=>spec.map(([name,i])=>r.sheet?.values[i]?pair(name,r.sheet.values[i]):'').join('');
  const checklist=(r,steps)=>steps.map((text,i)=>{
    const done=r.sheet.done[i];
    return '<span class="studio-check">'+icon(done?'tick':'clock')+esc(text)+'<small>'+(done?'Done':'Open')+'</small></span>';
  }).join('');

  // Requests combine two modules. Keep both entry points and both lists
  // available even when the other queue has no items yet.
  if(key==='requests'){
    const lanes=[
      ['features','Features','Add feature','What should someone be able to do?','target'],
      ['feedback','Bug reports','Log bug','Describe the steps that reproduce the problem.','flag']
    ];
    return '<div class="studio-lanes">'+lanes.filter(([s])=>has(s)).map(([s,heading,action,hint,glyph])=>{
      const list=ordered(rowsFor(s));
      const body=list.slice(0,3).map(r=>{
        const example=!p.live&&r.id==='brief'?'10 cups should use 150 g of coffee.':
          !p.live&&r.id==='report'?'Check if rounding happens before scaling.':'';
        const preview=example||r.sheet?.values[3]||r.sheet?.values[0];
        return record(r.id,icon(glyph)+'<span><b>'+esc(r.title)+'</b>'+(preview?'<span class="studio-context">'+esc(preview)+'</span>':'')+
          '<small>'+esc(meta(r))+'</small></span>'+icon('right'),'studio-entry');
      }).join('');
      return '<div>'+label(heading+' · '+list.length)+(body||note(hint))+more(3,s,list.length)+create(s,action)+'</div>';
    }).join('')+'</div>';
  }

  if(!rows.length){
    if(key==='review')return '<div class="studio-code studio-empty-code"><div class="studio-codehead">'+icon('code')+'Review checklist</div>'+
      ['Define the change','List the files it can touch','Choose a check to run'].map((t,i)=>
        '<code class="studio-line"><span>0'+(i+1)+'</span><b>+</b><span>'+t+'</span></code>').join('')+'</div>'+add;
    if(key==='proofs')return '<div class="studio-blank-proofs"><span aria-hidden="true"><i></i><i></i><i></i></span>'+
      '<div><b>Ready for client review?</b><p>Add a proof with its version, requested changes and approval status.</p></div></div>'+add;
    const [head,hint]={
      tests:['Before release','Name the revision, define the expected result and include one boundary case.'],
      usage:['Compare two attempts','Record the cost of each run and set a limit before retrying.'],
      scope:['Check the original brief','Compare the new request with the agreed revisions before quoting extra work.'],
      balance:['Prepare a balance','Start with the accepted fee and deduct confirmed payments. Check the billing milestone.'],
      hours:['Reserve client time','Check the monthly allowance against hours logged and upcoming bookings.']
    }[key];
    return label(head)+note(hint)+add;
  }

  if(key==='tests'){
    const fail=demo('releases','fail');
    if(fail){
      const pass=demo('features','brief')||fail;
      const result=(target,name,description,outcome,glyph)=>record(target.id,
        icon(glyph)+info(name,description)+'<b>'+outcome+'</b>','studio-case studio-'+glyph);
      return '<div class="studio-brief">'+label('Last test run')+'<b>1 of 2 passed</b></div>'+
        result(pass,'10 cups','150 g of coffee','Passed','tick')+
        result(fail,'Zero cups','No error message','Failed','close')+
        rows.filter(r=>r!==fail).map(r=>line(r,'layout')).join('');
    }
    const r=items[0];
    return title(r)+(r.sheet?record(r.id,fields(r,[['Candidate',0],['Expected result',1],['Boundary check',2],['Phone preview',3]])+
      checklist(r,['Define expected results','Record test evidence','Review the release']),'studio-detail'):'')+tail(r,'tick');
  }

  // Only amounts the owner entered in the dedicated RM or Hours field
  // count toward a total. Task completion is neither approval nor payment.
  const ledger=(unit,caption)=>{
    const open=items.filter(r=>r.stage!==2);
    const valued=open.map(r=>String(r.extra??'').trim()).filter(v=>v&&Number.isFinite(+v)&&+v>=0).map(Number);
    const total=sum(valued);
    if(!valued.length||!Number.isFinite(total))return '';
    const amount=unit==='RM'?cash(total):total.toLocaleString('en-MY',{maximumFractionDigits:2})+' h';
    return '<div class="studio-ledger">'+pair(caption,amount,'studio-total')+
      '<small>'+valued.length+' of '+open.length+' open records with a value</small></div>';
  };
  if(key==='usage'){
    const cost=demo('usage','cost');
    if(cost){
      // The two amounts and cap come from the model usage worksheet example.
      return title(cost)+record(cost.id,label('Two runs · RM10 budget')+
        '<span class="studio-spend" aria-hidden="true"><i></i><i></i><i></i></span>'+
        pair('Initial draft','RM3.20','studio-first')+pair('Revised guard','RM1.80','studio-retry')+
        pair('Remaining','RM5.00','studio-total'),'studio-detail')+note('Compare the test results before another attempt.');
    }
    const r=items[0];
    return ledger('RM','Recorded cost')+title(r)+(r.sheet?record(r.id,
      checklist(r,['Check both runs','Review spending','Set a stop rule'])+
      '<small class="studio-private">'+icon('lock')+'Run details stay in the review.</small>','studio-detail'):'')+tail(r,'chart');
  }

  if(key==='scope'){
    const change=demo('scope','scope'),r=change||items[0];
    const details=change?pair('Agreed','Three print posters')+pair('New request','One social crop')+pair('Decision','Price separately','studio-warn'):
      fields(r,[['Agreed',0],['New request',1],['Estimate',2],['Added fee',3],['Timing',4],['Decision',5]]);
    const quote=demo('quotes','quote');
    return title(r)+(details?record(r.id,details,'studio-detail studio-scope'):'')+
      (quote?record(quote.id,icon('file')+'Check original quote'+icon('right'),'studio-link'):'')+tail(r,'clock');
  }
  if(key==='balance'){
    const invoice=demo('invoices','invoice'),r=invoice||items[0];
    const details=invoice?pair('Accepted quote','RM600')+pair('Confirmed deposit','− RM200')+pair('On approval','RM400','studio-total'):
      fields(r,[['Milestone',1],['Status',2],['Accepted fee',3],['Confirmed',4],['On approval',5]]);
    const proof=demo('approvals','proof');
    return (p.live?ledger('RM','Recorded balance'):'')+title(r)+(details?record(r.id,details,'studio-detail studio-ledger'):'')+
      (proof?record(proof.id,icon('image')+esc(proof.title)+icon('right'),'studio-link'):'')+tail(r,'receipt');
  }
  if(key==='hours'){
    const reserved=demo('retainers','hours'),r=reserved||items[0];
    const details=reserved?pair('Thursday morning','4 hours')+pair('Kopi Club','Café menu update'):
      fields(r,[['Period',0],['Allowance',1],['Logged',2],['Unallocated',4]]);
    const week=days.map((d,i)=>{
      const active=items.filter(x=>x.day===i&&x.stage!==2&&(!p.live||x.date===dateForDay(i,0)));
      const text='<span>'+d.slice(0,3)+'</span><b>'+(active.length?active.length:'–')+'</b>';
      return active.length?record(active[0].id,text,'studio-booking'):'<span>'+text+'</span>';
    }).join('');
    return '<div class="studio-hours"><div>'+label('Open plans due this week')+'<div class="studio-days">'+week+'</div></div>'+
      '<div>'+title(r)+(details?record(r.id,details,'studio-detail'):'')+'</div></div>'+
      (p.live?ledger('Hours','Hours on open plans'):'')+tail(r,'clock');
  }

  if(key==='review'){
    const patch=(!p.live&&rows.find(r=>r.id==='patch'))||items[0];
    const example=!p.live&&patch.id==='patch';
    let panel='';
    if(example){
      const diff=[
        ['1',' ','function scale(cups) {'],
        ['2','−','  return 90 * cups / 6'],
        ['2','+','  if (cups <= 0) return'],
        ['3','+','  return 15 * cups'],
        ['4',' ','}']
      ];
      const body=diff.map(([n,sign,text])=>'<code class="studio-line '+(sign==='+'?'studio-insert':sign==='−'?'studio-delete':'')+
        '"><span aria-hidden="true">'+n+'</span><b>'+sign+'</b><span>'+esc(text)+'</span></code>').join('');
      panel=record(patch.id,'<span class="studio-codehead">'+icon('code')+'scale-recipe.js<span class="studio-plus">+2</span><span class="studio-minus">−1</span></span>'+body,'studio-code');
      const check=!p.paused.includes('releases')&&rowsFor('releases').find(r=>r.id==='fail');
      if(check)panel+=record(check.id,icon('flag')+info(check.title,'Zero cups returned no error message.')+icon('right'),'studio-flag');
    }else if(patch.sheet){
      // The private starting revision stays in the editor. These are the
      // reviewer's instructions, never a generated diff or an execution log.
      const values=patch.sheet.values;
      const details=[['Task',0],['Allowed files',1],['Requested output',3],['Permitted actions',4],['Review check',5]]
        .filter(([,i])=>values[i]).map(([label,i])=>'<span class="studio-spec"><b>'+label+'</b><span>'+esc(values[i])+'</span></span>').join('');
      const done=patch.sheet.done.filter(Boolean).length;
      panel=record(patch.id,'<span class="studio-codehead">'+icon('code')+'Review checklist <span>'+done+' / 3</span></span>'+details,'studio-code');
    }
    return title(patch)+panel+tail(patch,'code');
  }

  // Only the Kedai Buku example has artwork. Real approvals are records,
  // so show their saved versions and decisions instead of simulated images.
  const proof=!p.live&&rows.find(r=>r.id==='proof');
  if(!proof){
    const tiles=items.slice(0,3).map(r=>{
      const v=r.sheet?.values||[];
      const details=[['Open proof',2],['Change',3],['Decision',4],['Approved files',1]].filter(([,i])=>v[i])
        .map(([label,i])=>'<span class="studio-field"><small>'+label+'</small>'+esc(v[i])+'</span>').join('');
      return record(r.id,'<span class="studio-dochead">'+icon('file')+esc(states[r.stage])+icon('next')+'</span>'+
        '<strong>'+esc(r.title)+'</strong><small>'+esc([v[0]||r.field,date(r)].filter(Boolean).join(' · '))+'</small>'+details,'studio-doc');
    });
    return '<div class="studio-docs">'+tiles.join('')+'</div>'+more(3)+add;
  }

  // Three related bookshop prints. Draw each image on a fixed grid so the
  // line work stays independent of browser fonts and the width of the desk.
  const dots=(x,y,ink)=>'<path transform="translate('+x+' '+y+')" fill="'+ink+'" d="'+
    Array.from({length:6},(_,j)=>Array.from({length:15-j*2},(_,i)=>'M'+(4*i+2*(j%2))+' '+(4*j)+'h2v2h-2z').join('')).join('')+'"/>';
  const art=[
    dots(15,49,'#163633')+'<circle cx="116" cy="113" r="67" fill="#ff6841"/><path d="M0 114Q68 104 120 160Q172 104 240 114V218H0Z" fill="#163633"/>'+
    Array.from({length:6},(_,n)=>'<path d="M0 '+(120+n*10)+'Q68 '+(114+n*10)+' 120 '+(167+n*9)+'Q172 '+(114+n*10)+' 240 '+(120+n*10)+'" fill="none" stroke="#ffda79" stroke-width="2"/>').join(''),
    dots(15,49,'#91e3c3')+'<circle cx="178" cy="80" r="31" fill="#ffd573"/>'+
    Array.from({length:9},(_,i)=>'<g transform="translate('+(24+(i%3)*8)+' '+(194-11*i)+') rotate('+(i*-2)+')">'+
      '<rect width="158" height="13" rx="6" fill="'+['#91e3c3','#ff7957','#fff0cb'][i%3]+'"/><path d="M12 2v9m5-9v9m11-5h59m44-5v9m5-9v9" stroke="#142747" stroke-width="2"/></g>').join(''),
    dots(15,49,'#211f43')+'<path d="M46 216V126a74 74 0 0 1 148 0v90" fill="#211f43"/><circle cx="136" cy="104" r="31" fill="#ffde92"/>'+
    '<path d="M104 216v-26h18v-17h18v-17h18v-17h18v-17h18v94Z" fill="#76d8bd"/>'+
    '<path d="M0 218v-27h35v-28h35v-28h35v83Z" fill="#fff0d0"/><path d="M35 191h70m-35-28h35" stroke="#fa6647" stroke-width="2"/>'
  ];
  const covers=art.map((drawing,i)=>{
    const pending=i===2;
    const face='<svg aria-hidden="true" viewBox="0 0 240 216" class="studio-cover studio-art-'+i+'">'+
      '<text x="14" y="35" font-size="28" font-weight="700" letter-spacing="-1.5" fill="currentColor">Kedai Buku</text>'+
      '<text x="225" y="32" font-size="13" text-anchor="end" fill="currentColor">0'+(i+1)+'</text>'+drawing+'</svg>';
    const label='<span class="studio-caption"><b>Poster '+(i+1)+'</b><span class="studio-tag'+(pending?' studio-pending':'')+'">'+
      icon(pending?'clock':'tick')+(pending?'For review':'Approved')+'</span></span>';
    return record(proof.id,face+label,'studio-print');
  });
  return '<div class="studio-brief"><b>'+esc(proof.field)+'</b><span>2 of 3 approved</span></div>'+
    '<div class="studio-covers">'+covers.join('')+'</div>'+
    '<div class="studio-queue">'+[proof,...items.filter(r=>r!==proof)].map(r=>line(r)).join('')+'</div>';
}
