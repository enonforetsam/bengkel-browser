// Lesson and queue selections are local to this view. They never complete work.
const teachPositions=new WeakMap(),teachViews=new WeakMap();
const teachView=()=>{if(!teachViews.has(p))teachViews.set(p,{});return teachViews.get(p)};
work.addEventListener('change',e=>{
  const name=e.target.dataset.teachChoose;
  if(!name||draft)return;
  teachView()[name]=e.target.value;
  dashboard();
  work.querySelector('[data-teach-choose="'+name+'"]')?.focus({preventScroll:true});
});
work.addEventListener('click',e=>{
  const el=e.target.closest('button');
  if(!el||draft)return;
  const d=el.dataset;
  if(d.teachStart&&p.live){
    packUI.editor('lessons');
    dialog.querySelector('[name=v'+(3+Number(d.teachStart))+']')?.focus();
  }
  if(d.teachPreview){
    const item=rowsFor('resources').find(r=>r.id===d.teachPreview);
    if(item?.sheet&&p.live)packUI.learnerCopy(item.sheet);
  }
  if(d.teachFilter){
    const [key,status]=d.teachFilter.split(':');
    teachView()[key]=status;dashboard();
    work.querySelector('[data-teach-filter="'+d.teachFilter+'"]')?.focus({preventScroll:true});
  }
  if('teachStep' in d||'teachForward' in d){
    const rail=el.closest('.teach-rail'),lesson=find(rail?.dataset.lesson);
    if(!lesson)return;
    const steps=[...rail.querySelectorAll('[data-teach-step]')];
    const i='teachForward' in d?(steps.findIndex(s=>s.getAttribute('aria-pressed')==='true')+1)%steps.length:+d.teachStep;
    teachPositions.set(lesson,i);
    steps.forEach((b,n)=>b.setAttribute('aria-pressed',String(n===i)));
    const forward=rail.querySelector('[data-teach-forward]');
    forward.innerHTML=i===steps.length-1?icon('undo')+'Start over':'Next stage '+icon('arrow');
    rail.querySelector('[role=status]').textContent=(i+1)+' of '+steps.length+' · '+steps[i].querySelector('b').textContent;
  }
});

function teacherWidget(key,card){
  const src=card.sources[0],rows=rowsFor(src);
  const active=rows.filter(r=>r.stage!==2),done=rows.filter(r=>r.stage===2),ordered=active.concat(done);
  const labels={classroom:'Plan a lesson',handouts:'Write a handout',assessment:'Review exit slips',catchup:'Create catch-up pack'};
  const add=button('newin',src,icon('plus')+labels[key],'wh-add');
  const book=r=>[r.field,r.date?dayLabel(r.date):days[r.day]].filter(Boolean).join(' · ');
  const selected=ordered.find(r=>r.id===teachView()[key])||ordered[0];
  const choice=label=>ordered.length<2?'':'<label class="teach-pick"><span>'+label+'</span><select data-teach-choose="'+key+'">'+
    ordered.map(r=>'<option value="'+esc(r.id)+'"'+(r===selected?' selected':'')+'>'+esc(book(r)+' · '+r.title)+'</option>').join('')+'</select></label>';
  const entry=r=>record(r.id,info(r.title,book(r))+icon('right'),'row');
  if(key==='classroom'){
    const names=['Demonstration','Practice','Exit question'];
    if(!selected){
      return '<div class="teach-lead"><span><small>Learning goal</small><strong>What will the class learn?</strong></span></div>'+
        '<div class="teach-rail">'+names.map((s,i)=>button('teach-start',i,'<span class="teach-time">0'+(i+1)+'</span><i></i><b>'+s+'</b>'+icon('plus'),'teach-step')).join('')+'</div>'+add;
    }
    const v=selected.sheet?.values||[],demo=!p.live&&selected.id==='lesson';
    const phases=demo?[
      ['09:00','Model equivalent ratios','5 min','Start with 90 g for six cups. Find the amount for one cup.'],
      ['09:05','Guided practice','20 min','Ask pairs to scale the recipe to ten cups and compare their tables.'],
      ['09:25','Check understanding','5 min','Ask each learner to explain how the two quantities change together.']
    ]:names.map((n,i)=>['0'+(i+1),n,'',v[i+3]]).filter(s=>s[3]);
    const current=Math.min(teachPositions.get(selected)||0,phases.length-1);
    const heading=choice('Lesson')+record(selected.id,'<span><small>'+esc([v[0]||selected.field,v[1]||(demo?'30 min':'')].filter(Boolean).join(' · '))+
      '</small><strong>'+esc(v[2]||selected.title)+'</strong></span>'+icon('next'),'teach-lead');
    if(!phases.length)return heading+'<p class="teach-clear">'+esc(states[selected.stage])+'</p>'+add;
    const steps=phases.map(([time,label,length,prompt],i)=>button('teach-step',i,
      '<span class="teach-time">'+time+'</span><i></i><span class="teach-phase"><b>'+label+'</b><span>'+esc(prompt)+'</span></span>'+
      '<small>'+length+'</small>','teach-step',i===current)).join('');
    return heading+'<div role="group" aria-label="Current lesson stage" class="teach-rail" data-lesson="'+esc(selected.id)+'">'+steps+
      '<div class="teach-controls"><small role="status">'+(current+1)+' of '+phases.length+' · '+phases[current][1]+'</small>'+
      (phases.length>1?button('teach-forward','',current===phases.length-1?icon('undo')+'Start over':'Next stage '+icon('arrow'),'plain'):'')+'</div></div>'+(p.live?add:'');
  }
  if(key==='handouts'){
    // Fields 0–4 are public. A private key, item notes or the register never appear on the worksheet.
    const sample=!p.live&&selected?.id==='sheet';
    const [title,given,question,work,extension]=sample?['Scaling a recipe','Six cups need 90 g of coffee.','How much coffee would ten cups need?','Show your working.']:
      selected?.sheet?.values||[];
    if(selected&&!sample&&!selected.sheet)return choice('Handout')+entry(selected)+add;
    const copy='<div class="teach-paper"><div><b>'+(sample?'Form 2 · Maths':'Learner copy')+'</b><span>Name</span></div>'+
      '<strong>'+esc(title||question||'Write a question')+'</strong>'+
      (given?'<p>'+esc(given)+'</p>':'')+(title&&question?'<b>'+esc(question)+'</b>':'')+
      (work?'<p>'+esc(work)+'</p>':!selected?'<p>Leave space for working. Your answer key stays private.</p>':'')+
      '<div class="teach-lines" aria-hidden="true"></div>'+(extension?'<p>'+esc(extension)+'</p>':'')+'</div>';
    const preview=sample?button('sheet','','Preview learner copy '+icon('next'),'cc-outline'):
      (selected&&[title,given,question,work,extension].some(Boolean)?button('teach-preview',selected.id,'Preview learner copy '+icon('next'),'cc-outline'):'');
    return choice('Handout')+copy+(selected?'<div class="teach-actions">'+preview+record(selected.id,'Edit handout','plain')+'</div>':'')+(p.live||!selected?add:'');
  }
  const review=key==='assessment';
  if(!rows.length){
    return '<div class="teach-empty"><b>'+(review?'No work to review':'No catch-up packs yet')+'</b><p>'+
      (review?'Group exit slips by the step learners missed. Record a prompt for the next lesson.':'Choose a missed topic, a short activity and a way to check understanding.')+'</p></div>'+add;
  }
  const sample=review&&!p.live&&rows.find(r=>r.id==='marks');
  const insight=sample?'<div class="teach-diagnosis"><strong>6 learners</strong><small>'+esc(sample.field)+' · Equivalent ratios</small></div>'+
    '<dl class="teach-plan"><dt>Common error</dt><dd>Scaled the wrong quantity.</dd><dt>Try next</dt><dd>Label each column before scaling the recipe.</dd></dl>':'';
  const filter=teachView()[key]||(active.length?'open':'done');
  const group=filter==='open'?active:done;
  const controls='<div class="teach-tabs" role="group" aria-label="Filter '+(review?'assessments':'catch-up packs')+'">'+
    button('teach-filter',key+':open','Open · '+active.length,'',filter==='open')+
    button('teach-filter',key+':done','Done · '+done.length,'',filter==='done')+'</div>';
  const list=group.slice(0,4).map(r=>{
    const linked=r.link&&find(r.link),values=r.sheet?.values;
    const next=values?.[review?5:2];
    const task=next?'<p class="teach-check"><b>'+(review?'Fresh check':'Catch-up task')+'</b> '+esc(next)+'</p>':'';
    const related=!review&&linked&&p.sources[linked.mod]==='resources'&&!p.paused.includes('resources')?
      record(linked.id,icon('link')+'Open linked handout','wh-add'):'';
    return '<div class="teach-row">'+entry(r)+task+related+'</div>';
  }).join('');
  return insight+controls+(list||'<p class="teach-clear">'+(filter==='open'?'All caught up.':'Nothing completed yet.')+'</p>')+
    (group.length>4?button('module',moduleIndex(src),'View all '+icon('right'),'plain'):'')+add;
}
