  // Keep the complete day in memory and a small window around the scroll
  // position in the DOM. Each mounted dashboard owns its own event handlers.
  const pendingCalendars=[],calendarHeight=104,calendarVisible=3;
  function calendarList(rows,block,label){
    if(rows.length<=12)return rows.map(block).join('');
    const index=pendingCalendars.push({rows,block})-1;
    return '<span class="cal-range"></span><div class="cal-scroll" style="--cal-slot:'+calendarHeight+'px;--cal-view:'+calendarVisible+'" data-calendar="'+index+'" role="list" aria-label="'+
      esc(label)+' · '+rows.length+' items. Use arrow keys, Home and End to move."><div class="cal-track" role="presentation" style="height:'+
      rows.length*calendarHeight+'px"></div></div>';
  }
  function mountCalendars(){
    for(const box of work.querySelectorAll('[data-calendar]')){
      const {rows,block}=pendingCalendars[box.dataset.calendar];
      const track=box.firstElementChild;
      const slots=new Map();
      let current=0,shown=-1;
      const topRow=()=>Math.floor(box.scrollTop/calendarHeight);
      function show(first){
        first=Math.max(0,Math.min(rows.length-calendarVisible,first));
        shown=first;
        const start=Math.max(0,first-2),end=Math.min(rows.length,first+calendarVisible+3);
        const focused=box.contains(document.activeElement);
        if(!focused&&(current<first||current>=first+calendarVisible))current=first;
        for(const [i,slot] of slots){
          if((i<start||i>=end)&&!slot.contains(document.activeElement)){
            slot.remove();
            slots.delete(i);
          }
        }
        for(let i=start;i<end;i++){
          if(slots.has(i))continue;
          const slot=document.createElement('div');
          slot.style.top=i*calendarHeight+'px';
          slot.setAttribute('role','listitem');
          slot.setAttribute('aria-posinset',i+1);
          slot.setAttribute('aria-setsize',rows.length);
          slot.innerHTML=block(rows[i]);
          slot.firstElementChild.title=rows[i].title;
          track.insertBefore(slot,Array.from(track.children).find(el=>+el.getAttribute('aria-posinset')>i+1)||null);
          slots.set(i,slot);
        }
        // One tab stop per busy day. Scrolling keeps the focused record alive.
        for(const [i,slot] of slots)slot.firstElementChild.tabIndex=i===current?0:-1;
        box.previousElementSibling.textContent=(first+1)+'–'+(first+calendarVisible)+' / '+rows.length;
      }
      show(0);
      box.onscroll=()=>{if(shown!==topRow())show(topRow());};
      box.addEventListener('focusin',e=>{
        const slot=e.target.closest('[aria-posinset]');
        if(!slot)return;
        current=Number(slot.getAttribute('aria-posinset'))-1;
        show(topRow());
      });
      box.onkeydown=e=>{
        if(e.altKey||e.ctrlKey||e.metaKey)return;
        const next={ArrowUp:current-1,ArrowDown:current+1,PageUp:current-calendarVisible,PageDown:current+calendarVisible,Home:0,End:rows.length-1}[e.key];
        if(!Number.isInteger(next))return;
        e.preventDefault();
        current=Math.min(rows.length-1,Math.max(0,next));
        box.scrollTop=Math.max((current-calendarVisible+1)*calendarHeight,Math.min(box.scrollTop,current*calendarHeight));
        show(topRow());
        slots.get(current).firstElementChild.focus();
      };
      box.printDay=()=>box.insertAdjacentHTML('afterend','<div class="cal-print">'+rows.map(block).join('')+'</div>');
    }
    pendingCalendars.length=0;
  }
  window.addEventListener('beforeprint',()=>{
    for(const box of work.querySelectorAll('[data-calendar]'))if(!box.nextElementSibling?.matches('.cal-print'))box.printDay();
  });
  window.addEventListener('afterprint',()=>work.querySelectorAll('.cal-print').forEach(el=>el.remove()));

  // Calendar filters and practice attempts stay in the current view. Changing
  // either one must leave saved study records and the layout untouched.
  function studentWidget(key,card){
    const source=card.sources[0];
    const add=label=>button('newin',source,icon('plus')+label,'stu-add wh-add');
    const panel=html=>'<div class="stu-panel stu-'+key+'">'+html+'</div>';
    const empty=(title,message,label)=>panel('<div class="stu-empty"><b>'+title+'</b><p>'+message+'</p></div>'+add(label));
    const when=r=>r.date?dayLabel(r.date):days[r.day];
    const course=r=>r.field.trim()||meta(r.mod).def[0];
    const current=p.live?lifeDate():'2026-12-16';
    const dateAt=i=>p.live?dateForDay(i):'2026-12-'+(14+i);
    if(key==='study'){
      const dates=days.map((_,i)=>dateAt(i));
      // Preserve stage order and insertion order within each stage in one pass.
      const visible=p.sources.map(key=>ids.student.includes(key)&&!p.paused.includes(key));
      const weekday=new Map(dates.map((date,i)=>[date,i]));
      const byStage=days.map(()=>[[],[],[]]);
      let total=0,done=0;
      for(const r of p.rows){
        if(!visible[r.mod])continue;
        const index=p.live?weekday.get(r.date):r.day;
        if(index===undefined)continue;
        byStage[index][r.stage].push(r);
        total++;
        if(r.stage===2)done++;
      }
      const period=p.live?lifeWeekBar():'<strong>14 – 20 December 2026</strong>';
      const schedule=days.map((day,i)=>{
        const date=dates[i],today=date===current;
        const items=byStage[i][0].concat(byStage[i][1],byStage[i][2]);
        const focus=button('stu-day',i,'<time datetime="'+date+'"'+(today?' aria-current="date"':'')+'>'+
          '<span class="cc-reader">Focus on </span>'+day.slice(0,3)+'<b>'+Number(date.slice(8))+'</b></time>','stu-date',false);
        const slot=button(p.live?'life-slot':'slot',p.live?'revision:'+date:'student-'+i,
          icon('plus')+'<span class="cc-reader">Add study block on '+day+'</span>','stu-slot');
        const blocks=calendarList(items,r=>record(r.id,
          '<small>'+esc(course(r))+'</small><b>'+esc(r.title)+'</b><span class="stu-state">'+
          (r.stage===2?icon('tick'):'')+states[r.stage]+'</span>','stu-block stu-stage'+r.stage),day+' study');
        return '<section class="stu-day'+(today?' stu-now':'')+'" aria-label="'+day+'">'+focus+
          '<div class="stu-list">'+(blocks||'<span class="stu-free">Free</span>')+'</div>'+slot+'</section>';
      }).join('');
      const text=total?done+' of '+total+' complete':'Use + to plan a study block.';
      return panel('<div class="stu-weekbar">'+period+'<span>'+text+'</span></div>'+
        '<div class="stu-week" role="region" aria-label="Study planner">'+schedule+'</div>'+
        '<div class="stu-reset" hidden>'+button('stu-all','',icon('week')+'Show full week','stu-link')+'</div>');
    }

    const rows=studentRows(source);
    const more=n=>rows.length>n?button('module',moduleIndex(source),'View all '+rows.length+icon('arrow'),'stu-link'):'';
    if(key==='revision'){
      if(!rows.length)return empty('Start a practice set','Save a question and its answer. Try it from memory before checking the key.','Add practice');
      return panel('<div class="stu-deck" aria-live="polite">'+studentPractice(rows,0,false)+'</div>'+add('Add practice'));
    }
    if(key==='due'){
      if(!rows.length)return empty('No deadlines yet','Set a due date and note what the brief asks you to submit.','Add assignment');
      const report=!p.live&&rows.find(r=>r.id==='essay'&&r.stage!==2);
      const counts=rows.map(r=>r.sheet?[r.sheet.done.filter(Boolean).length,r.sheet.done.length]:[Number(r.stage===2),1]);
      const done=report?4:counts.reduce((n,c)=>n+c[0],0),total=report?5:counts.reduce((n,c)=>n+c[1],0);
      const label=report?'Sources collected':rows.some(r=>r.sheet)?'Steps and tasks done':'Assignments complete';
      const meter='<span class="stu-caption">'+label+'</span><b>'+done+' / '+total+'</b>'+
        '<progress value="'+done+'" max="'+total+'" aria-label="'+label+'"></progress>';
      const summary=report?record(report.id,meter,'stu-meter'):'<div class="stu-meter">'+meter+'</div>';
      const list=rows.slice(0,3).map((r,i)=>{
        const date=p.live?r.date:dateAt(r.day);
        const due=date<current&&r.stage!==2?'Overdue':date===current&&r.stage!==2?'Due today':'';
        const status=r.sheet?counts[i].join(' / ')+' steps':states[r.stage];
        const caption=due==='Due today'?due:(due?due+' · ':'')+when(r);
        return record(r.id,'<span><small class="'+(due?'stu-priority':'')+'">'+esc(caption)+'</small><b>'+
          esc(r.sheet?.values[0]||r.title)+'</b><small>'+status+'</small></span>'+icon('right'),'stu-line');
      }).join('');
      return panel(summary+list+more(3)+add('Add assignment'));
    }
    if(!rows.length)return empty('Build a reading list','Save the title, a passage and the page you’ll need for your citation.','Add source');
    const shelf=rows.slice(0,4).map((r,i)=>{
      const values=r.sheet?.values;
      const title=values?.[0]||r.title;
      const location=values?.[1]||r.field||meta(r.mod).def[0];
      const passage=values?.[2]||'';
      return record(r.id,'<span class="stu-index">'+String(i+1).padStart(2,'0')+'</span><span><b>'+esc(title)+'</b><small>'+
        esc(location)+' · '+esc(when(r))+'</small>'+(passage?'<span class="stu-passage">“'+esc(passage)+'”</span>':'')+
        '</span>'+icon('right'),'stu-line');
    }).join('');
    const finished=rows.filter(r=>r.stage===2).length;
    return panel('<div class="stu-books"><b>'+rows.length+' source'+(rows.length===1?'':'s')+'</b><span>'+finished+' read</span></div>'+shelf+more(4)+add('Add source'));
  }

  const studentRows=source=>rowsFor(source).sort((a,b)=>Number(a.stage===2)-Number(b.stage===2)||byDay(a,b));

  // The answer is absent from the DOM until reveal. A scratch answer is
  // deliberately discarded on retry, next question or leaving the widget.
  function studentPractice(rows,index,revealed,attempt=''){
    const r=rows[index],values=r.sheet?.values;
    const sample=!p.live&&r.id==='quiz';
    const question=sample?'Six cups need 90 g of coffee. How much for ten cups?':values?.[0]||r.title;
    const answer=sample?'150 g. Divide 90 by 6, then multiply 15 by 10.':values?values[3]:r.note;
    const label=r.field||'Revision';
    const control=answer?button('stu-flip',revealed?'retry':'reveal',revealed?icon('undo')+'Try again':'Reveal answer','cc-primary'):
      record(r.id,values?'Add answer key':'Add notes','cc-outline');
    const next=rows.length>1?button('stu-next','', 'Next '+icon('right'),'cc-outline'):'';
    const scratch='<label class="stu-attempt">Your attempt <span>(unsaved)</span>'+
      '<textarea rows="2" maxlength="1500" autocomplete="off" placeholder="Try it from memory"></textarea></label>';
    const result=!revealed?'':(attempt?'<small>Your attempt</small><span class="stu-response">'+esc(attempt)+'</span>':'')+
      '<small>'+(sample||values?'Answer key':'Study notes')+'</small><b class="stu-response">'+esc(answer)+'</b>';
    return '<div class="stu-practice" data-stu-id="'+esc(r.id)+'"><div class="stu-face'+(revealed?' stu-back':'')+'">'+
      '<div class="stu-cap"><span>'+esc(label)+'</span><span>Question '+(index+1)+' / '+rows.length+'</span></div>'+
      '<strong>'+esc(question)+'</strong>'+(revealed?result:answer?scratch:'')+'</div><div class="stu-actions">'+control+next+'</div>'+
      record(r.id,'<span>'+esc(r.title)+'</span>'+icon('next'),'stu-open')+'</div>';
  }

  root.addEventListener('click',e=>{
    const action=e.target.closest('button[data-stu-day],button[data-stu-all],button[data-stu-flip],button[data-stu-next]');
    if(!action||draft||!work.contains(action))return;
    const {stuDay,stuFlip}=action.dataset;
    if(stuDay!==undefined||'stuAll' in action.dataset){
      const panel=action.closest('.stu-study');
      const buttons=[...panel.querySelectorAll('[data-stu-day]')];
      const previous=buttons.find(b=>b.getAttribute('aria-pressed')==='true');
      const target=stuDay===undefined||action===previous?null:action;
      for(const b of buttons){
        b.setAttribute('aria-pressed',String(b===target));
        b.closest('.stu-day').hidden=!!target&&b!==target;
      }
      panel.querySelector('.stu-week').classList.toggle('stu-focused',!!target);
      panel.querySelector('.stu-reset').hidden=!target;
      (target||previous)?.focus({preventScroll:true});
      return;
    }
    const deck=action.closest('.stu-deck');
    if(!deck)return;
    const rows=studentRows('revision');
    const index=rows.findIndex(r=>r.id===action.closest('.stu-practice').dataset.stuId);
    if(index<0)return;
    const next='stuNext' in action.dataset;
    const answer=stuFlip==='reveal'?deck.querySelector('textarea')?.value.trim():'';
    deck.innerHTML=studentPractice(rows,next?(index+1)%rows.length:index,stuFlip==='reveal',answer);
    deck.querySelector('.stu-actions button')?.focus({preventScroll:true});
  });
