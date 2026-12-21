  // The tutor's weekly planner is private. Only explicit, public worksheet
  // fields can enter a slot preview, never a title, calendar entry or note.
  function tutorOffer(r){
    const [length,zone,first,second]=r.sheet?.values||[];
    return {context:[length,zone].filter(Boolean).join(' · '),times:[first,second].filter(Boolean)};
  }

  const tutorDemoTimes=['Sat 19 Dec · 3 pm','Sun 20 Dec · 10 am'];

  work.addEventListener('click',event=>{
    const el=event.target.closest('.tut-widget button');
    if(!el||draft)return;
    const {tutAdd,tutPreview}=el.dataset;
    if(tutAdd){
      const [src,date]=tutAdd.split(':');
      if(!['sessions','self-study'].includes(src)||moduleIndex(src)<0)return;
      if(!p.live)return openRecord(null,moduleIndex(src),Number(date));
      packUI.editor(src);
      dialog.querySelector('#pk-form [name=date]').value=date;
    }
    if(tutPreview){
      const r=rowsFor('availability').find(item=>item.id===tutPreview&&item.stage!==2);
      const demo=!p.live&&tutPreview==='demo';
      if(!demo&&!r)return;
      const {context,times}=demo?{context:'Malaysia time',times:tutorDemoTimes}:tutorOffer(r);
      if(!times.length)return;
      const text=['Available lesson times',context,...times].filter(Boolean).join('\n');
      modal('Preview for learners','<pre class="tut-preview">'+esc(text)+'</pre><div class="actions">'+
        button('close','','Back','cc-outline')+button('tut-copy','','Copy times','cc-outline')+
        button('tut-download','','Download text','cc-primary')+'</div><small role="status"></small>');
      dialog.querySelector('[data-tut-copy]').onclick=async event=>{
        const status=event.currentTarget.closest('dialog').querySelector('[role=status]');
        try{
          await navigator.clipboard.writeText(text);
          status.textContent='Lesson times copied.';
        }catch{
          const preview=dialog.querySelector('.tut-preview');
          if(!preview)return;
          window.getSelection()?.selectAllChildren(preview);
          status.textContent='Use the Copy command to copy the selected times.';
        }
      };
      dialog.querySelector('[data-tut-download]').onclick=()=>lifeDownload('lesson-times.txt',text+'\n','text/plain');
    }
  });

  function tutorWidget(key,card){
    const wrap=html=>'<div class="tut-widget tut-'+key+'">'+html+'</div>';
    const onDay=r=>r.date?dayLabel(r.date):days[r.day];
    const add=(src,label)=>button(p.live?'pk-use':'newin',src,icon('plus')+label,'tut-action wh-add');
    const empty=(title,hint,action)=>wrap('<div class="tut-empty"><b>'+title+'</b><p>'+hint+'</p>'+action+'</div>');
    const source=card.sources[0];

    if(key==='timetable'){
      const dates=days.map((_,i)=>p.live?dateForDay(i):'2026-12-'+(14+i));
      const week=p.rows.filter(r=>!p.paused.includes(p.sources[r.mod])&&(!p.live||!r.date||dates.includes(r.date)));
      const personal=[],teaching=[];
      for(const r of week){
        const src=p.sources[r.mod];
        if(src==='self-study'||meta(r.mod)?.role==='student')personal.push(r);
        else if(['sessions','progress','worksheets'].includes(src)||(!p.live&&r.id==='slot'))teaching.push(r);
        else if(src==='availability'&&(!r.sheet||r.sheet.values[4]))personal.push(r);
      }
      const labels={'self-study':'Revision',availability:'Calendar',sessions:'Lesson',progress:'Follow-up',worksheets:'Worksheet'};
      const block=r=>{
        const src=p.sources[r.mod];
        const values=r.sheet?.values;
        const name=src==='self-study'?values?.[0]:src==='sessions'?values?.[1]:src==='availability'?values?.[4]:'';
        const slot=src==='sessions'?values?.[0]:src==='self-study'?values?.[1]:'';
        const caption=slot||labels[src]||p.modules[r.mod][0];
        return record(r.id,'<small>'+esc(caption)+(r.stage===2?' · Done':'')+'</small><b>'+esc(name||r.title)+'</b>','tut-block');
      };
      const lane=(list,style,src,day)=>{
        const rows=list.filter(r=>r.day===day);
        const label=style==='study'?'study time':'a lesson';
        const accessible='<span class="cc-reader">Add '+label+' on '+days[day]+'</span>';
        const vacant=button('tut-add',src+':'+(p.live?dates[day]:day),icon('plus')+accessible,'tut-vacant');
        const blocks=rows.length?'<div class="tut-blocks">'+calendarList(rows,block,days[day]+' '+style)+'</div>':'';
        const name=style==='study'?'Study':'Teaching';
        return '<div class="tut-lane tut-'+style+'"><span class="tut-lane-title">'+name+'</span>'+blocks+vacant+'</div>';
      };
      const heading=(style,title,glyph,count)=>'<div class="tut-heading tut-'+style+'">'+icon(glyph)+title+'<span>'+count+'</span></div>';
      const head='<div class="tut-grid tut-head"><small>Day</small>'+heading('study','Study','lock',personal.length)+heading('teach','Teaching','users',teaching.length)+'</div>';
      const calendar=days.map((name,i)=>{
        const isToday=dates[i]===(p.live?lifeDate():'2026-12-16');
        return '<div class="tut-grid tut-day"><time datetime="'+dates[i]+'"'+(isToday?' aria-current="date"':'')+'>'+
          name.slice(0,3)+'<b>'+Number(dates[i].slice(-2))+'</b></time>'+lane(personal,'study','self-study',i)+lane(teaching,'teach','sessions',i)+'</div>';
      }).join('');
      const period=p.live?lifeWeekBar():'<b>14 – 20 December 2026</b>';
      const hint=personal.length||teaching.length?'Your calendar is private. Learners only see the times you offer.':'Use + to reserve study time or plan a lesson.';
      return wrap('<div class="tut-period">'+period+'</div>'+head+calendar+'<small class="tut-hint">'+icon('lock')+hint+'</small>');
    }

    const rows=rowsFor(source),open=rows.filter(r=>r.stage!==2);
    if(key==='lesson'){
      const r=open.find(r=>!p.live||!r.date||r.date>=lifeDate())||open[0];
      if(!r)return empty('No lesson to prepare','Start with the agreed time and one learning goal.',add(source,'Plan a lesson'));
      const values=r.sheet?.values;
      const demo=!p.live&&r.id==='session';
      const moved=demo&&/^Ratio lesson · /.test(r.title);
      const date=values?.[0]||(moved?onDay(r)+' · '+r.title.split(' · ')[1]:'Prep due '+onDay(r));
      const goal=values?.[1]||(moved?'Equivalent ratios':r.title);
      const steps=demo?['Find the amount for one cup','Scale a recipe together','Try a different quantity']:
        values?['Confirm the lesson time','Prepare the example and exercise','Check the timing']:[];
      const prep=steps.map((text,i)=>{
        const done=r.sheet?.done[i];
        return '<span class="tut-step"><span class="tut-num">'+(done?icon('tick')+'<span class="cc-reader">Done</span>':String(i+1).padStart(2,'0'))+'</span>'+text+'</span>';
      }).join('');
      const extra=open.length>1?button('module',moduleIndex(source),'All lessons '+icon('right'),'tut-action'):'';
      return wrap('<div class="tut-plan"><small class="tut-when">'+esc(date)+'</small><strong>'+esc(goal)+'</strong>'+
        (prep||'<span class="tut-note">'+esc(r.note||'Add a worked example and a practice question.')+'</span>')+'</div>'+
        '<div class="tut-actions">'+record(r.id,'Open lesson plan '+icon('arrow'),'tut-action')+extra+'</div>');
    }

    if(key==='availability'){
      if(!p.live&&moduleIndex('sessions')>=0&&find('session')){
        const lesson=find('session');
        const choices=tutorDemoTimes.map((time,i)=>{
          const selected=lesson.day===5+i&&lesson.title.startsWith('Ratio lesson · ');
          return button('tutorslot',i,'<b>'+time+'</b><span>'+(selected?'Selected '+icon('tick'):'Move here '+icon('arrow'))+'</span>','tut-option',selected);
        }).join('');
        return wrap('<small>Move the ratio lesson · Malaysia time</small>'+choices+
          button('tut-preview','demo','Preview for learners '+icon('arrow'),'tut-action'));
      }
      const offers=open.filter(r=>tutorOffer(r).times.length);
      if(!offers.length){
        const pending=open.find(r=>r.sheet);
        return empty('No times offered','Choose times for learners. Your calendar stays private.',
          pending?record(pending.id,'Edit available times '+icon('arrow'),'tut-action'):add(source,'Offer times'));
      }
      return wrap(offers.map(r=>{
        const {times,context}=tutorOffer(r);
        return '<div class="tut-offer">'+(context?'<small>'+esc(context)+'</small>':'')+
          times.map((time,i)=>record(r.id,'<span class="tut-num">0'+(i+1)+'</span><b>'+esc(time)+'</b>'+icon('right'),'tut-option')).join('')+
          '<div class="tut-actions">'+button('tut-preview',r.id,'Preview for learners '+icon('arrow'),'tut-action')+
          record(r.id,'Edit times','tut-action')+'</div></div>';
      }).join('')+add(source,'Offer more times'));
    }

    if(key==='fees'){
      if(!rows.length)return empty('No fees recorded','After a lesson, confirm attendance and enter the fee in RM.',add(source,'Record a fee'));
      const hasAmount=r=>r.extra?.trim()&&Number.isFinite(Number(r.extra));
      const amounts=open.filter(hasAmount);
      const total=amounts.reduce((n,r)=>n+Number(r.extra),0);
      const summary=amounts.length?'<div class="tut-total"><strong>'+cash(total)+'</strong><small>'+amounts.length+' of '+open.length+' open entries with an amount</small></div>':'';
      const list=[...open,...rows.filter(r=>r.stage===2).reverse()].slice(0,3).map(r=>
        record(r.id,info(r.sheet?.values[0]||r.title,onDay(r)+' · '+states[r.stage])+
          '<b>'+(hasAmount(r)?cash(Number(r.extra)):'Review')+'</b>'+icon('right'),'tut-entry')).join('');
      return wrap(summary+list+(rows.length>3?button('module',moduleIndex(source),'View all fees '+icon('arrow'),'tut-action'):'')+add(source,'Record a fee'));
    }
  }
