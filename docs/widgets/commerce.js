  function commerceWidget(key,card){
    const src=card.sources[0];
    const has=k=>p.sources.includes(k)&&!p.paused.includes(k);
    const example=id=>{
      const r=!p.live&&find(id);
      return r&&has(p.sources[r.mod])?r:null;
    };
    const rows=rowsFor(src).sort((a,b)=>Number(a.stage===2)-Number(b.stage===2)||byDay(a,b));
    const pending=rows.filter(r=>r.stage!==2);
    const date=r=>r.date?dayLabel(r.date):days[r.day];
    const quantity=r=>{
      const value=String(r.extra??'').trim();
      return /^(?:\d+|\d*\.\d{1,2})$/.test(value)&&Number.isSafeInteger(Math.round(+value*100))?+value:null;
    };
    const units=q=>q.toLocaleString('en-MY',{maximumFractionDigits:2});
    const money=q=>'RM '+q.toLocaleString('en-MY',{minimumFractionDigits:2,maximumFractionDigits:2});
    const total=items=>items.reduce((n,r)=>n+Math.round(quantity(r)*100),0)/100;
    const priced=pending.filter(r=>quantity(r)!==null);
    const wrap=body=>'<div class="cmx cmx-'+key+'">'+body+'</div>';
    const split=(main,side)=>wrap('<div class="cmx-main">'+main+'</div><div class="cmx-side">'+side+'</div>');
    const label=s=>'<span class="cmx-label">'+esc(s)+'</span>';
    const text=(s,cls='')=>'<span class="cmx-text '+cls+'">'+esc(s)+'</span>';
    const pair=(a,b)=>'<span class="cmx-pair"><span>'+esc(a)+'</span><b>'+esc(b)+'</b></span>';
    const tools=body=>'<div class="cmx-tools actions">'+body+'</div>';
    const add=(name,k=src)=>button('newin',k,icon('plus')+esc(name),'wh-add');
    const start=(title,detail,actions)=>wrap('<div class="cmx-start"><strong>'+esc(title)+'</strong><p>'+esc(detail)+'</p></div>'+tools(actions));
    const status=r=>r.sheet?r.sheet.done.filter(Boolean).length+' / '+r.sheet.done.length+' steps':states[r.stage];
    const item=(r,title,detail,glyph)=>record(r.id,(glyph?icon(glyph):'')+'<span>'+text(title,'cmx-title')+
      (detail?'<small>'+esc(detail)+'</small>':'')+'</span>'+icon('right'),'cmx-line');
    const rowLine=r=>item(r,r.title,date(r)+' · '+status(r));
    const expand=(list,count,format=rowLine)=>list.slice(0,count).map(format).join('')+
      (list.length>count?button('module',moduleIndex(src),'View all '+rows.length+icon('arrow'),'cmx-all'):'');
    const edit=name=>'<span class="cmx-edit">'+esc(name)+' '+icon('arrow')+'</span>';
    const number=(n,caption)=>'<span class="cmx-num"><strong>'+esc(n)+'</strong>'+text(caption)+'</span>';
    const progress=(n,d,cls='')=>'<span aria-hidden="true" class="cmx-meter '+cls+'"><i style="width:'+(d?Math.round(n*1000/d)/10:0)+'%"></i></span>';

    if(key==='orders'){
      if(!rows.length)return start('Schedule a delivery','Record what needs packing and when the order must arrive.',add('Add order'));
      // The dispatch label and quantity are separate from the private payment record.
      const manifest=r=>{
        const demo=r===example('dispatch'),v=r.sheet?.values||[];
        const when=demo?'10 am':v[1];
        const title=demo?'Café order':v[0]||r.title;
        const qty=demo?'60 boxes':v[2];
        const detail=[when,r.field].filter(Boolean).join(' · ');
        const handoff=r.stage===2?'':v[4]?'Outstanding · '+v[4]:v[5];
        return record(r.id,'<span class="cmx-date">'+esc(date(r))+'</span><span class="cmx-shipment">'+
          '<span class="cmx-splitline">'+text(title,'cmx-title')+(qty?text(qty,'cmx-quantity'):'')+'</span>'+
          (detail?'<small>'+esc(detail)+'</small>':'')+(handoff?text(handoff,'cmx-flag'):'')+
          '<small>'+esc(status(r))+'</small></span>'+icon('right'),'cmx-manifest cmx-state'+r.stage);
      };
      return wrap(expand(rows,4,manifest)+(p.live?add('Add order'):''));
    }

    if(key==='supplies'){
      if(!rows.length)return start('Check packaging needs','Compare the order quantity with usable supplies before requesting a purchase.',add('Plan a purchase'));
      const r=rows[0],demo=r===example('supply'),v=r.sheet?.values||[];
      // Only the public material, required quantity, shortfall and deadline go on the desk.
      const need=demo&&r.stage!==2?number('20','Cartons short')+progress(40,60,'cmx-stock')+pair('40 available','60 required'):
        text(v[1]||r.title,'cmx-feature')+(v[2]?pair('Required',v[2]):'')+
        (v[4]&&r.stage!==2?pair('Shortfall',v[4]):'')+(v[5]?pair('Needed by',v[5]):'');
      const unitsLine=priced.length?pair('Units on '+priced.length+' of '+pending.length+' open requests',units(total(priced))):'';
      return wrap(record(r.id,need+unitsLine+edit((demo?r.title:date(r))+' · '+status(r)),'cmx-sheet')+
        expand(rows.slice(1),2)+(p.live?add('Plan a purchase'):''));
    }

    if(key==='dues'){
      if(!rows.length)return start('Track an outstanding balance','Enter the unpaid amount in RM and set a date to review it after delivery.',add('Add balance'));
      const demo=example('balance');
      const amount=priced.length?number(money(total(priced)),'Open balance')+
        '<small>'+priced.length+' of '+pending.length+' open items with an amount</small>':'';
      const entry=r=>{
        // Never include the deposit, receipt or reminder text from a live worksheet.
        const v=r.sheet?.values||[],n=quantity(r);
        if(r===demo)return record(r.id,pair('Agreed total','RM 360')+pair('Deposit received','− RM 120')+
          number('RM 240',r.stage===2?'Balance reviewed':'Balance to check')+edit(date(r)+' · '+r.title),'cmx-sheet cmx-ledger');
        return record(r.id,'<span class="cmx-splitline">'+text(v[0]||r.title,'cmx-title')+
          (n===null?'':text(money(n),'cmx-quantity'))+'</span>'+
          (n===null&&v[3]?text(v[3]):'')+'<small>'+esc(date(r)+' · '+status(r))+'</small>'+icon('right'),'cmx-receivable');
      };
      return wrap(amount+expand(rows,4,entry)+(p.live?add('Add balance'):''));
    }

    if(key==='batches'){
      const extra=has('dispatch')?add('Add order','dispatch'):'';
      if(!rows.length)return start('Plan the first batch','Split the order into batches and set a packing deadline for each one.',add('Plan a batch')+extra);
      const batch=example('batch');
      if(batch){
        const complete=batch.stage===2?3:2;
        const parcels=['A','B','C'].map((name,i)=>'<span class="'+(i<complete?'cmx-packed':'cmx-waiting')+'">'+
          '<svg viewBox="0 0 40 36" aria-hidden="true"><path d="m3 10 17-7 17 7v16l-17 7-17-7Z"/><path d="M3 10l17 7 17-7M20 17v16M12 6l17 7v6"/></svg>'+
          '<b>Batch '+name+'</b><small>'+(i<complete?'20 packed':'20 to pack')+'</small></span>').join('');
        const main=number(complete*20+' / 60','Boxes packed')+'<span class="cmx-parcels">'+parcels+'</span>'+edit(batch.title);
        const links=[['supply','box'],['check','tick'],['dispatch','flag']].flatMap(([id,glyph])=>{
          const r=example(id);
          return r?[item(r,r.title,date(r)+' · '+states[r.stage],glyph)]:[];
        }).join('');
        const more=expand(rows.filter(r=>r!==batch),2);
        return split(record(batch.id,main,'cmx-sheet'),label('Before dispatch')+(links||more?links+more:add('Plan a batch')));
      }
      const r=rows[0],v=r.sheet?.values||[];
      const summary=number((rows.length-pending.length)+' / '+rows.length,'Plans complete');
      const steps=r.sheet?'<span class="cmx-checks">'+['Order count','Packing lead','Handoff'].map((s,i)=>
        '<span class="'+(r.sheet.done[i]?'cmx-done':'')+'">'+icon(r.sheet.done[i]?'tick':'clock')+s+'</span>').join('')+'</span>':'';
      const plan=text(v[0]||r.title,'cmx-feature')+(v[3]?text(v[3]):'')+
        (v[4]&&r.stage!==2?text('Blocker · '+v[4],'cmx-flag'):'')+steps+edit((v[5]||date(r))+' · '+status(r));
      const unitNote=priced.length?pair('Units on '+priced.length+' of '+pending.length+' open plans',units(total(priced))):'';
      return split(label(pending.length?'Next batch':'Completed plan')+record(r.id,plan,'cmx-sheet'),
        summary+progress(rows.length-pending.length,rows.length)+unitNote+expand(rows.slice(1),2)+tools(add('Plan a batch')+extra));
    }

    if(key==='social'){
      const dates=days.map((_,i)=>p.live?dateForDay(i):'2026-12-'+(14+i));
      const week=rowsFor(src).filter(r=>!p.live||dates.includes(r.date));
      const shown=p.live||socialDay===-1?week:week.filter(r=>r.day===socialDay);
      const top=p.live?lifeWeekBar():'<div class="cmx-month"><b>December 2026</b>'+
        button('filterday',-1,'All week','cmx-all',socialDay===-1)+'</div>';
      const calendar=days.map((day,i)=>{
        const count=week.filter(r=>p.live?r.date===dates[i]:r.day===i).length;
        const today=dates[i]===(p.live?lifeDate():'2026-12-16');
        const title='<span>'+day.slice(0,3)+'</span><b>'+Number(dates[i].slice(8))+'</b>'+
          '<i aria-hidden="true" class="'+(count?'cmx-posted':'')+'"></i>'+
          '<span class="cc-reader">'+(p.live?' Plan a post.':' Filter posts.')+' '+count+' planned.</span>';
        return button(p.live?'life-slot':'filterday',p.live?src+':'+dates[i]:i,title,
          'cmx-day'+(today?' cmx-today':''),p.live?undefined:socialDay===i);
      }).join('');
      const posts=calendarList(shown,r=>{
        const v=r.sheet?.values||[];
        const pic=p.live?'':'<span class="cmx-art">'+productArt(r.id==='thread'?4:r.id==='post'?0:1)+'</span>';
        return record(r.id,pic+'<span>'+text(v[2]||r.title,'cmx-title')+
          '<small>'+esc([date(r),v[1]||r.field].filter(Boolean).join(' · '))+'</small></span>'+
          '<small class="cmx-status">'+esc(status(r))+'</small>'+icon('right'),'cmx-post');
      },'Planned posts');
      return wrap(top+'<div class="cmx-calendar">'+calendar+'</div>'+ (posts||'<p>'+
        (p.live?'Pick a date to draft a post for review.':socialDay===-1?'No posts planned this week.':'No posts planned for '+days[socialDay]+'.')+'</p>')+
        (p.live?add('Plan a post'):button('post','',icon('plus')+'Plan a post','wh-add')));
    }

    if(key==='brand'){
      if(!rows.length)return start('Keep the approved version here','Save a file name, the exact wording and where the artwork can appear.',add('Add brand asset'));
      const r=example('brand')||rows[0],v=r.sheet?.values||[];
      const demo=r===example('brand');
      const quote=demo?'Fresh coffee, one week at a time.':v[2];
      const art=demo?'<span class="cmx-brand-art">'+productArt(0)+'</span>':'';
      const main='<span class="cmx-proof">'+art+'<span>'+text(demo?'Kopi Club':v[0]||r.title,'cmx-feature')+
        (v[1]?text(v[1],'cmx-file'):'')+(quote?'<span class="cmx-quote">'+esc(quote)+'</span>':'')+'</span></span>';
      const permissions=(v[3]?pair('Use',v[3]):'')+(v[4]?text(v[4],'cmx-flag'):'');
      const copy=quote?button('cmx-copy','',icon('layers')+'Copy line','cmx-copy'):'';
      return wrap(record(r.id,main+permissions+edit((demo?r.title:date(r))+' · '+status(r)),'cmx-sheet')+
        expand(rows.filter(q=>q!==r),3)+tools(copy+(p.live?add('Add brand asset'):'')));
    }

    if(key==='leads'){
      const entries=p.live?p.retail.leads:leads;
      const open=p.live?entries.filter(r=>r.stage<3):entries.filter(r=>leadStages.indexOf(r[2])<3);
      const first=open.filter(r=>p.live?r.stage===0:r[2]===leadStages[0]).length;
      const totals=entries.length?'<div class="cmx-roster"><b>'+open.length+' open</b><span>'+first+' new</span></div>':'';
      // Preserve the retail editor, its follow-up workflow and the sample stage actions.
      if(!p.live)return wrap(totals+card.body());
      const active=[...open].reverse().sort((a,b)=>(rkOpenTask(a)?.date||'9999').localeCompare(rkOpenTask(b)?.date||'9999'));
      const list=active.length?rkLeadRows(active.slice(0,4)):'<p>'+(entries.length?'No open leads. Review past enquiries or add a new one.':
        'Add an enquiry and choose a date for the next conversation.')+'</p>';
      return wrap(totals+list+rkButtons(rkButton('lead',icon('plus')+'Add lead','wh-add'),rkButton('leads','All leads ('+entries.length+')','plain')));
    }

    if(key==='funnel'){
      const chart=(names,counts,denominator)=>'<span class="cmx-chart">'+names.map((name,i)=>
        '<span class="cmx-track"><span>'+esc(name)+'</span>'+progress(counts[i],denominator,'cmx-col'+i)+'<b>'+counts[i]+'</b></span>').join('')+'</span>';
      const budget=example('budget'),trial=example('test');
      if(budget&&trial){
        const won=leads.filter(l=>l[2]==='Won').length,follow=example('leads');
        const main=number('RM 30','Cost per sample request')+chart(['Enquiries','Requests','Won'],[12,4,won],12)+edit('RM120 spent · Review costs');
        return split(record(budget.id,main,'cmx-sheet'),label('From tasting to trial')+
          '<p class="cmx-finding"><b>1 in 3</b> enquiries led to a sample request.</p>'+
          item(trial,trial.title,date(trial)+' · '+states[trial.stage],'target')+
          (follow?item(follow,follow.title,date(follow)+' · '+states[follow.stage],'users'):''));
      }
      const campaigns=has('campaigns')?rowsFor('campaigns'):[];
      const flow=p.live&&has('pipeline')?p.retail.leads:[];
      const leadAction=p.live&&has('pipeline')?rkButton(flow.length?'leads':'lead',flow.length?'View leads':icon('plus')+'Add lead',flow.length?'plain':'wh-add'):'';
      if(!rows.length&&!flow.length&&!campaigns.length)return start('What did each request cost?',
        'Record costs and count qualified responses for the same campaign period. Review the result before spending again.',
        add('Add cost review')+leadAction);
      // Aggregate workflow states, never cost worksheet values or individual lead details.
      const list=rows.length?rows:campaigns;
      const labels=flow.length?rkStages:states;
      const counts=labels.map((_,i)=>(flow.length?flow:list).filter(r=>r.stage===i).length);
      const main=label(flow.length?'Leads across all campaigns':rows.length?'Cost reviews':'Campaigns')+
        chart(labels,counts,flow.length||list.length)+leadAction;
      const reviews=expand(rows,2,r=>item(r,r.sheet?'Cost review · '+date(r):r.title,
        (r.sheet?'':date(r)+' · ')+status(r),r.sheet?'lock':'chart'));
      const next=campaigns.find(r=>r.stage!==2)||campaigns[0];
      return split(main,label('Review next')+reviews+(next?item(next,next.title,date(next)+' · '+status(next),'target'):'')+add('Add cost review'));
    }
    return p.live?liveBody(key,card):card.body();
  }

  root.addEventListener('click',async e=>{
    const button=e.target.closest('[data-cmx-copy]');
    if(!button||draft||!work.contains(button))return;
    const line=button.closest('.cmx-brand')?.querySelector('.cmx-quote');
    if(!line)return;
    try{
      await navigator.clipboard.writeText(line.textContent);
      if(line.isConnected)announce('Brand line copied');
    }catch{
      if(!line.isConnected)return;
      const range=document.createRange(),selection=window.getSelection();
      range.selectNodeContents(line);
      selection.removeAllRanges();
      selection.addRange(range);
      announce('Line selected. Use Copy to copy the text.');
    }
  });
