'use strict';
// Columns and groups are projections. Daily planning and the canvas always
// see the same three task statuses and the same project card IDs.
window.BKBoard=(()=>{
  const {dateKey,dateLabel}=window.BKExtras;
  const stages={upcoming:'To do',running:'Doing',built:'Done'};
  const types={text:'Text',number:'Number',date:'Date',checkbox:'Checkbox'};
  const repeat={'':'Never',daily:'Daily',weekly:'Weekly',monthly:'Monthly'};
  const defaults=Object.entries(stages).map(([status,name])=>({status,name,id:status}));
  const list=v=>Array.isArray(v)?v:[];
  const txt=v=>typeof v==='string'?v:'';
  const date=v=>/^\d{4}-\d\d-\d\d$/.test(v)&&dateLabel(v)?v:'';
  const task=c=>Object.hasOwn(stages,c.status);
  const byId=cards=>new Map(cards.map(c=>[c.id,c]));
  const uuid=()=>crypto.randomUUID();
  function config(canvas){
    const data=canvas.boardConfig||{};
    const valid=x=>x&&txt(x.name)&&/^[\w-]{1,80}$/.test(txt(x.id));
    let columns=list(data.columns).filter(x=>valid(x)&&task(x));
    if(!defaults.every(d=>columns.some(x=>d.status===x.status))||new Set(columns.map(x=>x.id)).size!==columns.length)columns=defaults;
    const rule=id=>columns.some(c=>c.id===id)?id:'';
    return {columns,fields:list(data.fields).filter(x=>valid(x)&&Object.hasOwn(types,x.type)).map(({id,name,type})=>({id,name,type})),
      proofOn:rule(data.proofOn),urgentOn:rule(data.urgentOn),
      filters:list(data.filters).filter(valid)};
  }
  function column(cfg,c){
    return cfg.columns.find(x=>x.id===c.boardColumn&&x.status===c.status)||cfg.columns.find(x=>x.status===c.status);
  }
  const prop=(c,f)=>f.type==='checkbox'?(c.properties?.[f.id]?'Yes':'No'):String(c.properties?.[f.id]??'');
  const waiting=(c,map)=>window.BKFinish.waiting(c,map);
  const customColumns=cfg=>cfg.columns.length!==3||cfg.columns.some((x,i)=>x.id!==defaults[i].id||x.name!==defaults[i].name);
  const columnLabel=(a,c)=>column(config(a.canvas),c)?.name||'';
  function nextColumn(a,c){
    const cfg=config(a.canvas);
    if(!task(c)||!customColumns(cfg))return null;
    const i=cfg.columns.indexOf(column(cfg,c));
    return cfg.columns[(i+1)%cfg.columns.length];
  }
  // Resolve prerequisites before their dependents, preserving the caller's
  // order for unrelated work. An iterative walk handles long chains.
  function inOrder(rows,parents){
    const order=[],seen=new Set();
    for(const root of rows){
      const stack=[[root,false]];
      while(stack.length){
        const [row,expanded]=stack.pop();
        if(expanded){order.push(row);continue}
        if(!row||seen.has(row))continue;
        seen.add(row);stack.push([row,true]);
        for(const prior of parents(row))stack.push([prior,false]);
      }
    }
    return order;
  }
  // Resolve all shortcuts against the projected graph, before saving any card
  // or generating a recurring successor. Reopening never requires an override.
  async function guard(a,before,next){
    const cfg=config(next.canvas),previous=byId(before.cards),map=byId(next.cards);
    const when=()=>new Date().toISOString();
    const changes=next.cards.filter(c=>{
      const old=previous.get(c.id);
      return task(c)&&old?.status!=='built'&&(old?.status!==c.status||old?.boardColumn!==c.boardColumn);
    });
    if(!changes.length)return next;
    // A live batch can include both ends of a dependency. An earlier choice
    // to stop at Review must be reflected in every subsequent confirmation.
    const ordered=changes.length===1?changes:inOrder(next.cards,c=>list(c.dependsOn).map(id=>map.get(id)));
    for(const c of ordered){
      const old=previous.get(c.id)||{status:'idea'};
      if(!task(c)||old.status==='built'||(old.status===c.status&&old.boardColumn===c.boardColumn))continue;
      const from=cfg.columns.indexOf(column(cfg,old)),to=cfg.columns.indexOf(column(cfg,c));
      if(to<=from||to===0)continue;
      const skipped=from>=0&&cfg.columns.length>3&&to>from+1;
      const reason=waiting(c,map);
      if(!reason&&!skipped)continue;
      const {h,button}=a,target=cfg.columns[to],step=cfg.columns[from+1];
      const m=a.modal(reason?'Task is waiting':'Check the next step','bd-dialog bd-guard');
      m.body.append(h('h3','',c.title),h('p','ws-hint','Move to '+target.name+'?'),
        ...(reason?[h('p','fn-alert',reason)]:[]),
        ...(skipped?[h('p','ws-hint','This skips '+cfg.columns.slice(from+1,to).map(x=>x.name).join(', ')+'.')]:[]),
        h('p','ws-hint','Moving a task does not approve its evidence or clear prerequisites.'));
      const decision=await new Promise(resolve=>{
        let choice=null;
        const choose=value=>{choice=value;m.close()};
        const cancel=button('Cancel',null,m.close);
        m.footer.append(cancel);
        if(skipped)m.footer.append(button('Move to '+step.name+(reason?' anyway':''),null,()=>choose(step),'ws-btn outline'));
        m.footer.append(button('Move anyway',null,()=>choose(target),'ws-btn main'));
        m.d.addEventListener('close',()=>resolve(choice),{once:true});m.show(cancel);
      });
      if(!decision)throw Error('Move canceled.');
      const events=list(c.events).slice();
      // Replace the staged activity, including its timestamps, with the actual choice.
      const idx=events.findIndex((e,i)=>i>=list(old.events).length&&e.text==='Moved to '+stages[c.status]+'.');
      if(idx>=0)events.splice(idx,1);
      events.push({at:when(),text:'Moved to '+decision.name+'. '+(reason?'Override · '+reason:decision===target?'Skipped workflow steps.':'Followed workflow.')});
      map.set(c.id,{...c,events,boardColumn:decision.id,status:decision.status,
        finishedAt:decision.status==='built'?c.finishedAt||when():null,
        startedAt:decision.status==='running'?old.startedAt||when():old.startedAt});
    }
    return {...next,cards:next.cards.map(c=>map.get(c.id))};
  }
  function shift(s,unit,anchor){
    if(!date(s))return '';
    const d=new Date(s+'T12:00:00');
    if(unit==='monthly'){
      const desired=anchor||d.getDate();
      d.setMonth(d.getMonth()+2,0);
      d.setDate(Math.min(desired,d.getDate()));
    }else d.setDate(d.getDate()+(unit==='daily'?1:7));
    return date(dateKey(d));
  }
  // A single, atomic successor on the transition to Done. Copy only the
  // reusable work, never sign-offs, requests, file checks, evidence or links.
  function prepare(before,next){
    const previous=byId(before.cards),current=byId(next.cards),added=[],cfg=config(next.canvas);
    const cards=next.cards.map(c=>{
      const old=previous.get(c.id);
      if(c.boardColumn&&(c.status==='idea'||!cfg.columns.some(col=>col.id===c.boardColumn&&col.status===c.status))){
        c={...c,boardColumn:''};
      }
      // Rules fire only on entry. No external request or duplicate task is created.
      const lane=column(cfg,c);
      if(lane&&(!old||column(cfg,old)?.id!==lane.id)){
        const actions=[];
        if(lane.id===cfg.proofOn&&!c.required){c={...c,required:true};actions.push('pinned to Final checks for proof')}
        if(lane.id===cfg.urgentOn&&c.priority!=='must'){c={...c,priority:'must'};actions.push('priority set to Must')}
        if(actions.length){
          const text='Rule · Entered '+lane.name+' · '+actions.join(' · ')+'.';
          c={...c,boardRule:text,events:[...list(c.events),{at:new Date().toISOString(),text}]};
        }
      }
      const recover=old?.nextOccurrence&&!current.has(old.nextOccurrence)&&!c.nextOccurrence&&!!c.repeat;
      if(!old||(!recover&&(old.status==='built'||c.status!=='built'))||!c.repeat||!Object.hasOwn(repeat,c.repeat)||c.nextOccurrence)return c;
      const due=shift(c.due,c.repeat,c.repeatDay);
      if(!due)throw Error('Set a valid due date before finishing this repeating task.');
      const id=uuid(),at=new Date().toISOString();
      const fresh={id,project:c.project,status:'upcoming',title:c.title,tag:c.tag,detail:c.detail,color:c.color,
        createdAt:at,assignee:c.assignee,minutes:c.minutes,priority:c.priority,repeat:c.repeat,due,dueTime:c.dueTime,
        workDate:shift(c.workDate,c.repeat),properties:c.properties,events:[{at,text:'Created from a repeating task.'}],
        checklist:list(c.checklist).map(item=>({text:item.text,done:false}))};
      const pages=[...new Set([c.notePath,...list(c.notePaths)].filter(p=>typeof p==='string'&&p))];
      if(pages.length)fresh.notePaths=pages;
      if(c.repeat==='monthly')fresh.repeatDay=c.repeatDay||Number(c.due.slice(-2));
      added.push(fresh);
      return {...c,nextOccurrence:id};
    });
    return {...next,cards:cards.concat(added)};
  }
  function select(h,options,value,name){
    const el=h('select','ws-input');
    for(const [key,title] of Object.entries(options))el.add(new Option(title,key,false,key===value));
    if(name)el.setAttribute('aria-label',name);
    return el;
  }
  function fields(a,m,c,stage,due,initial={}){
    const {field,h,input}=a,cfg=config(a.canvas);
    const lane=select(h,Object.fromEntries(cfg.columns.map(x=>[x.id,x.name])),initial.column||column(cfg,c)?.id);
    const custom=customColumns(cfg);
    const blocked=input(c.blockedReason,'e.g. Waiting for a client response',200);
    const cadence=select(h,repeat,c.repeat||'');
    const box=h('details','bd-fields',h('summary','','Board properties & repeat'));
    const target=field('Workflow column',lane);
    function sync(){
      target.hidden=!custom||stage.value==='idea';
      if(!target.hidden)lane.value=column(cfg,{status:stage.value,boardColumn:lane.value}).id;
    }
    sync();
    stage.addEventListener('change',sync);
    lane.onchange=()=>{
      stage.value=cfg.columns.find(x=>x.id===lane.value).status;
      stage.dispatchEvent(new Event('change'));
    };
    if(custom)m.body.append(target);
    const hint=h('p','ws-hint');
    const missing=c.nextOccurrence&&!a.cards.some(x=>x.id===c.nextOccurrence);
    let recovery='';
    cadence.disabled=!!c.nextOccurrence;
    cadence.onchange=()=>{
      hint.hidden=!cadence.value;
      hint.textContent=missing?'Save to create one replacement using this schedule.':
        c.nextOccurrence?'The next occurrence was already created. Edit it to change or stop the series.':
        'When you finish, one unpinned task starts on the next cycle. Its checklist resets. Dependencies, evidence and reviews stay here.';
    };
    cadence.onchange();
    box.append(field('Blocked reason',blocked),field('Repeat',cadence),hint);
    if(missing){
      const recover=choice=>{
        recovery=choice;
        hint.textContent=choice==='restore'?'Save to create one replacement using this schedule.':
          choice==='stop'?'Save to stop repeating. Existing occurrences will stay in the project.':
            'The next occurrence was deleted. Restore it or end this series.';
        hint.hidden=false;
        cadence.disabled=choice!=='restore';
        cadence.value=choice==='stop'?'':c.repeat;
        for(const b of actions.children)b.setAttribute('aria-pressed',String(b.dataset.choice===choice));
      };
      const actions=h('div','bd-recover');
      for(const [key,title] of [['restore','Restore next occurrence'],['stop','Stop series']]){
        const b=a.button(title,null,()=>recover(key),'ws-btn outline');b.dataset.choice=key;actions.append(b);
      }
      box.append(actions);recover('');
    }
    if(c.boardRule)box.append(h('p','ws-hint',c.boardRule));
    const read=cfg.fields.map(f=>{
      const el=input(c.properties?.[f.id]??'','',250);
      el.type=f.type;
      if(f.type==='number')el.step='any';
      if(f.type==='checkbox'){
        el.className='';el.checked=!!c.properties?.[f.id];box.append(h('label','fn-check',el,f.name));
      }else box.append(field(f.name,el));
      return ()=>{
        if(!el.checkValidity()){box.open=true;el.focus();throw Error('Check '+f.name+'.')}
        return [f.id,f.type==='checkbox'?el.checked:el.value.trim()];
      };
    });
    m.body.append(box);
    if(c.blockedReason||c.repeat||cfg.fields.length)box.open=true;
    return ()=>{
      const unit=cadence.value;
      if(recovery==='restore'&&(!unit||!date(due.value)||stage.value==='idea'))throw Error('Choose a repeat interval and a due date to restore this task.');
      if(unit&&!c.nextOccurrence&&(!date(due.value)||stage.value==='idea'||c.status==='built'&&stage.value==='built')){
        box.open=true;
        throw Error('To repeat, choose an open task and a due date. Reopen completed tasks first.');
      }
      const out={};
      if(recovery)out.nextOccurrence='';
      if(custom||c.boardColumn)out.boardColumn=stage.value==='idea'?'':lane.value;
      if(unit||c.repeat){
        out.repeat=unit;
        if(unit!=='monthly'||c.due!==due.value)out.repeatDay=undefined;
      }
      if(c.blockedReason||blocked.value.trim())out.blockedReason=blocked.value.trim();
      if(read.length)out.properties=Object.fromEntries(read.map(fn=>fn()));
      return out;
    };
  }
  function settings(a,cfg){
    const {h,button,input,tool,field}=a,m=a.modal('Board settings','bd-dialog');
    const columns=cfg.columns.map(c=>({...c})),fields=cfg.fields.map(f=>({...f}));
    const cols=h('div','bd-stack'),props=h('div','bd-stack');
    const proof=h('select','ws-input'),urgent=h('select','ws-input');
    function updateRules(){
      for(const [el,id] of [[proof,cfg.proofOn],[urgent,cfg.urgentOn]]){
        const active=el.options.length?el.value:id;
        el.replaceChildren(new Option('Off',''));
        for(const col of ordered())el.add(new Option(col.name||'New column',col.id,false,col.id===active));
      }
    }
    const group=status=>columns.filter(c=>c.status===status);
    function row(item,isColumn){
      const name=input(item.name,isColumn?'Column name':'Property name',36);
      name.setAttribute('aria-label',(isColumn?'Column ':'Property ')+(item.name||'name'));
      name.oninput=()=>{item.name=name.value;if(isColumn)updateRules()};
      const el=h('div','bd-row',name);
      const rows=isColumn?columns:fields;
      const used=isColumn?a.cards.some(c=>column(cfg,c)?.id===item.id):a.cards.some(c=>c.properties?.[item.id]);
      const type=select(h,isColumn?stages:types,isColumn?item.status:item.type,isColumn?'Maps to status':'Property type');
      type.disabled=!!used||isColumn&&group(item.status).length===1;
      type.onchange=()=>{item[isColumn?'status':'type']=type.value;paint()};
      const remove=tool('Remove '+(item.name||'row'),'x',()=>{
        rows.splice(rows.indexOf(item),1);paint();
      });
      remove.disabled=isColumn?group(item.status).length===1:!!used;
      if(remove.disabled)remove.title=isColumn?'Keep one column for each task status.':'Clear all property values first.';
      el.append(type);
      if(isColumn){
        const prev=group(item.status)[group(item.status).indexOf(item)-1];
        const up=tool('Move '+item.name+' earlier','arrow-up',()=>{
          columns.splice(columns.indexOf(item),1);columns.splice(columns.indexOf(prev),0,item);paint();
        });
        up.disabled=!prev;el.append(up);
      }
      el.append(remove);
      return el;
    }
    const addCol=button('Add column','plus',()=>{
      columns.push({id:uuid(),name:'',status:'running'});paint();
      cols.querySelector('input[aria-label="Column name"]')?.focus();
    },'ws-btn outline');
    const addProp=button('Add property','plus',()=>{
      fields.push({id:uuid(),name:'',type:'text'});paint();
      props.lastChild.querySelector('input').focus();
    },'ws-btn outline');
    const ordered=()=>Object.keys(stages).flatMap(group);
    function paint(){
      cols.replaceChildren(...ordered().map(c=>row(c,true)));
      props.replaceChildren(...fields.map(f=>row(f,false)));
      updateRules();
    }
    m.body.append(h('h3','','Workflow'),h('p','ws-hint','Rename or split stages. Keep at least one column in each stage. Removing a column moves its tasks to another column in that stage.'),
      cols,addCol,h('h3','','On entering a column'),
      field('Request proof in',proof),field('Set priority to Must in',urgent),
      h('p','ws-hint','A proof request pins the task to Final checks. Rules update the same card once on entry and record why. Nothing is sent.'),
      h('h3','','Custom properties'),h('p','ws-hint','Properties appear in each task and in the table. Clear stored values before removing a property.'),props,addProp);
    paint();
    a.submit(m,'Save board',async()=>{
      for(const rows of [columns,fields]){
        const seen=new Set();
        for(const item of rows){
          item.name=item.name.trim();
          const key=item.name.toLowerCase();
          if(!key||seen.has(key))throw Error('Give every column and property a distinct name.');
          seen.add(key);
        }
      }
      const next={...cfg,columns:ordered(),fields,proofOn:proof.value,urgentOn:urgent.value};
      const cards=a.cards.map(c=>{
        const old=column(cfg,c);
        if(!old)return c;
        const chosen=column(next,{...c,boardColumn:old.id});
        return chosen.id===column(next,c)?.id?c:{...c,boardColumn:chosen.id};
      });
      await a.commit({cards,canvas:{...a.canvas,boardConfig:next}});m.close();
    });
    m.show();
  }
  function matches(c,f,cfg,map,today){
    if(!f)return true;
    if(f.column&&column(cfg,c)?.id!==f.column)return false;
    if(f.assignee&&f.assignee!==c.assignee||f.tag&&f.tag!==c.tag||f.priority&&f.priority!==c.priority)return false;
    if(txt(f.query)&&![c.title,c.detail,c.tag,c.assignee,c.blockedReason,...cfg.fields.map(x=>prop(c,x))].join(' ').toLowerCase().includes(txt(f.query).toLowerCase()))return false;
    const blocked=waiting(c,map);
    switch(f.state){
      case 'ready':return !blocked&&c.status!=='built';
      case 'blocked':return !!blocked;
      case 'overdue':return c.status!=='built'&&c.due&&c.due<today;
      case 'today':return c.due===today;
      case 'undated':return !c.due;
      default:return true;
    }
  }
  function filters(a,cfg,state,refresh){
    const {h,button,field,input}=a,m=a.modal('Filter tasks','bd-dialog');
    const saved=select(h,{'':'Custom filter',...Object.fromEntries(cfg.filters.map(x=>[x.id,x.name]))},state.filter?.id);
    const unique=key=>Object.fromEntries([...new Set(a.cards.filter(task).map(c=>c[key]).filter(Boolean))].sort().map(v=>[v,v]));
    const controls={
      query:input('','Search tasks and properties',150),
      state:select(h,{'':'Any task',ready:'Ready to start',blocked:'Blocked',today:'Due today',overdue:'Overdue',undated:'No due date'}),
      column:select(h,{'':'All columns',...Object.fromEntries(cfg.columns.map(x=>[x.id,x.name]))}),
      priority:select(h,{'':'All priorities',must:'Must',should:'Should',later:'Later'}),
      assignee:select(h,{'':'All assignees',...unique('assignee')}),
      tag:select(h,{'':'All labels',...unique('tag')})
    };
    const name=input('','Optional name to reuse this filter',40);
    const remove=button('Delete filter',null,async()=>{
      await a.commit({cards:a.cards,canvas:{...a.canvas,boardConfig:{...cfg,filters:cfg.filters.filter(f=>f.id!==saved.value)}}});
      if(saved.value===state.filter?.id){state.filter=null;refresh();}
      m.close();
    },'ws-btn danger');
    function fill(f){
      for(const [k,el] of Object.entries(controls)){el.value=f?.[k]||'';if(el.selectedIndex===-1)el.selectedIndex=0;}
      name.value=f?.name||'';remove.disabled=!saved.value;
    }
    saved.onchange=()=>fill(cfg.filters.find(f=>f.id===saved.value));
    fill(state.filter);
    if(cfg.filters.length)m.body.append(h('div','bd-row',field('Saved filter',saved),remove));
    m.body.append(field('Search tasks',controls.query),
      h('div','ws-fields',...['state','column','priority','assignee','tag'].map((key,i)=>field(['Availability','Workflow column','Priority','Assignee','Label'][i],controls[key]))),
      field('Filter name',name),h('p','ws-hint','A named filter saves to this project. Leave the name blank to filter temporarily.'));
    m.footer.append(button('Clear filter',null,()=>{state.filter=null;m.close();refresh()}));
    a.submit(m,'Apply filter',async()=>{
      const f=Object.fromEntries(Object.entries(controls).map(([k,el])=>[k,el.value.trim()]));
      const title=name.value.trim();
      if(title){
        if(cfg.filters.some(x=>x.name.toLowerCase()===title.toLowerCase()&&x.id!==saved.value))throw Error('Select the existing filter or use another name.');
        const original=cfg.filters.find(x=>x.id===saved.value);
        f.id=original?.name===title?original.id:uuid();f.name=title;
        await a.commit({cards:a.cards,canvas:{...a.canvas,boardConfig:{...cfg,filters:[...cfg.filters.filter(x=>x.id!==f.id),f]}}});
      }
      state.filter=title||Object.values(f).some(Boolean)?f:null;
      m.close();refresh();
    });
    m.show(controls.query);
  }
  function filtered(a,filter){
    const cfg=config(a.canvas),map=byId(a.cards),today=dateKey();
    return a.cards.filter(c=>task(c)&&matches(c,filter,cfg,map,today));
  }

  const priorities={'':'Unsorted',must:'Must',should:'Should',later:'Later'};
  const editable=cfg=>[
    {name:'Assignee',key:'assignee',type:'text'},{name:'Work date',key:'workDate',type:'date'},
    {name:'Priority',key:'priority',type:'select'},...cfg.fields
  ];
  const read=(c,f)=>f.key?c[f.key]:c.properties?.[f.id];
  const write=(c,f,value)=>f.key?{...c,[f.key]:value}:{...c,properties:{...c.properties,[f.id]:value}};
  function cell(a,f,value,name){
    if(f.type==='select')return select(a.h,priorities,value,name);
    const el=a.input(value,'',f.key==='assignee'?60:250);
    el.type=f.type;
    if(f.type==='number')el.step='any';
    if(f.type==='checkbox'){el.className='bd-check';el.checked=!!value}
    el.setAttribute('aria-label',name);
    return el;
  }
  function valueOf(el){
    if(!el.checkValidity()){el.reportValidity();throw Error('Check '+el.getAttribute('aria-label')+'.')}
    return el.type==='checkbox'?el.checked:el.value.trim();
  }
  const minutes=c=>Number.isInteger(c.minutes)&&c.minutes>0&&c.minutes<=10080?c.minutes:0;
  const slot=c=>date(c.workDate)||date(c.due);
  const latest=(left,right)=>left>right?left:right;
  function available(day,limit,now,cutoff){
    const start=new Date(day+'T00:00'),end=new Date(start);
    if(cutoff?.slice(0,10)===day&&cutoff.length===16)end.setHours(+cutoff.slice(11,13),+cutoff.slice(14),0,0);
    else end.setDate(end.getDate()+1);
    return Math.min(limit,Math.max(0,Math.floor((end-Math.max(+start,+now))/60000)));
  }
  // Only scheduling dependencies constrain the plan. Keep each session intact,
  // reserve existing bookings, and never change a deadline or submission pack.
  function suggestDates(a,cards,ids,start,warnings){
    const {rows,limit,reserve}=BKFinish.scheduleContext(a,cards);
    const cap=limit-reserve,now=new Date(),booked=new Map(),pending=new Map(),planned=new Map(),end=new Map();
    const book=(day,mins)=>{if(day)booked.set(day,(booked.get(day)||0)+mins)};
    for(const row of rows){
      const {c,p}=row;
      if(p.id===a.project.id&&ids.has(c.id))pending.set(c.id,row);
      else book(slot(c),minutes(c)||cap);
    }
    for(const c of cards)if(ids.has(c.id)&&!pending.has(c.id))warnings.push(c.title+' · Kept the current date for completed or deferred work.');
    // Propagate the earliest downstream deadline back to its prerequisites.
    const bounds=[];
    for(const c of cards)if(c.status!=='built'){
      if(date(c.due))bounds.push([c,c.due+'T'+(c.dueTime||'24:00')]);
      if(!pending.has(c.id)&&date(c.workDate))bounds.push([c,c.workDate+'T24:00']);
    }
    bounds.sort((x,y)=>x[1].localeCompare(y[1]));
    const by=byId(cards);
    for(const [root,cutoff] of bounds){
      const visit=[root];
      while(visit.length){
        const c=visit.pop();
        if(!c||c.status==='built'||end.has(c.id))continue;
        end.set(c.id,cutoff);
        for(const id of list(c.dependsOn))visit.push(by.get(id));
      }
    }
    const ranked=[...pending.values()].sort(({c:x},{c:y})=>(end.get(x.id)||'~').localeCompare(end.get(y.id)||'~'));
    const order=inOrder(ranked,row=>row.blocked.map(id=>pending.get(id)));
    // This map is private to the forecast. A booked prerequisite is expected
    // to finish on its work date, while holds and evidence checks still apply.
    const forecast=byId(cards);
    for(const c of cards)if(!pending.has(c.id)&&date(c.workDate))forecast.set(c.id,{...c,status:'built'});
    const skip=(c,reason)=>{
      warnings.push(c.title+' · '+reason+' Kept the current date.');
      book(slot(c),minutes(c)||cap);
    };
    for(const {c,blocked} of order){
      pending.delete(c.id);
      const length=minutes(c);
      if(!length){skip(c,'Add a time estimate.');continue}
      if(blocked.some(id=>pending.has(id))){skip(c,'Fix the dependency loop.');continue}
      const reason=waiting(c,forecast);
      if(reason){skip(c,reason+'.');continue}
      let day=latest(start,dateKey(now));
      for(const id of blocked)day=latest(day,forecast.get(id).workDate);
      const cutoff=end.get(c.id);
      let best=0;
      // At most one occupied day per booking plus partial days at either end.
      for(let n=0;day&&n<=booked.size+2&&(!cutoff||day<=cutoff.slice(0,10));n++){
        const free=available(day,cap,now,cutoff)-(booked.get(day)||0);
        best=Math.max(best,free);
        if(length<=free){
          planned.set(c.id,day);book(day,length);
          forecast.set(c.id,{...c,workDate:day,status:'built'});break;
        }
        if(best===cap)break;
        day=shift(day,'daily');
      }
      if(!planned.has(c.id))skip(c,(length-best)+' min short for one session'+(cutoff?' before '+cutoff.slice(0,10):'')+'.');
    }
    return cards.map(c=>planned.has(c.id)?{...c,workDate:planned.get(c.id)}:c);
  }
  function reviewDates(a,cards,ids,warnings){
    const {rows,limit,reserve,combined,plan}=BKFinish.scheduleContext(a,cards);
    const cap=limit-reserve,used=new Map(),days=new Set(),now=new Date(),map=byId(cards);
    for(const {c,p} of rows){
      const day=slot(c);
      if(day)used.set(day,(used.get(day)||0)+minutes(c));
      if(p.id!==a.project.id)continue;
      if(ids.has(c.id)&&day){
        days.add(day);
        if(date(c.due)&&day>c.due)warnings.push(c.title+' · Work falls after the deadline on '+c.due+'.');
        if(!minutes(c))warnings.push(c.title+' · Missing time estimate.');
      }
      for(const id of list(c.dependsOn)){
        const prior=map.get(id);
        if((ids.has(id)||ids.has(c.id))&&day&&prior?.status!=='built'&&date(prior?.workDate)>day)
          warnings.push(c.title+' · Prerequisite '+prior.title+' is scheduled later.');
      }
    }
    for(const day of days){
      const over=used.get(day)-available(day,cap,now);
      if(over>0)warnings.push(day+' · '+over+' min over available time.');
    }
    if(plan.short)warnings.push('Today · '+plan.short+' min short by '+plan.cutoff.due+'.');
    if(plan.unknown?.length)warnings.push('Today · '+plan.unknown.length+' missing estimates in the deadline window.');
    return (combined?'All projects':'This project')+' · '+cap+' min available per day · '+reserve+' min protected';
  }
  function bulk(a,cfg,selected,clear){
    const {h,button,field}=a,m=a.modal('Edit '+selected.length+' selected','bd-dialog bd-bulk');
    const before=a.cards,ids=new Set(selected.map(c=>c.id)),form=h('div','bd-stack');
    const schedule=select(h,{keep:'Keep work dates',set:'Set one date',auto:'Find available dates',clear:'Clear work dates'},'keep');
    const day=a.input(dateKey(),'',10);day.type='date';
    const dayField=field('Start from',day);
    schedule.onchange=()=>{
      dayField.hidden=!['set','auto'].includes(schedule.value);
      dayField.firstChild.textContent=schedule.value==='auto'?'Start from':'Work date';
    };
    schedule.onchange();
    form.append(field('Scheduling',schedule),dayField,
      h('p','ws-hint','Find available dates checks Today, estimates and prerequisites. Each task needs one free session. Deadlines stay fixed.'),
      h('h3','','Change fields'),h('p','ws-hint','Checked fields apply to every selected task. Clear a checked field to remove its value.'));
    const updates=editable(cfg).filter(f=>f.key!=='workDate').map(f=>{
      const use=h('input','bd-check');use.type='checkbox';
      const el=cell(a,f,'',f.name);
      el.oninput=el.onchange=()=>{use.checked=true};
      form.append(h('div','bd-update',h('label','fn-check',use,'Change '+f.name),el));
      return {use,el,f};
    });
    const preview=h('div','bd-stack');preview.hidden=true;preview.setAttribute('aria-live','polite');
    m.body.append(form,preview);
    const cancel=button('Cancel',null,m.close);
    const back=button('Back',null,()=>{show(false);schedule.focus()});
    m.footer.append(cancel,back);
    let proposed;
    function show(review){
      m.error.textContent='';form.hidden=cancel.hidden=next.hidden=review;
      preview.hidden=back.hidden=apply.hidden=!review;
      m.body.scrollTop=0;
    }
    const next=a.submit(m,'Preview changes',()=>{
      if(before!==a.cards)throw Error('The board changed. Select these tasks again.');
      const update=updates.filter(u=>u.use.checked).map(({el,f})=>[f,valueOf(el)]);
      if(!update.length&&schedule.value==='keep')throw Error('Choose a field or a schedule first.');
      if(!dayField.hidden&&!date(day.value))throw Error('Choose a date.');
      if(['clear','set'].includes(schedule.value))update.push([{key:'workDate'},schedule.value==='clear'?'':day.value]);
      const warnings=[];
      let cards=before.map(c=>ids.has(c.id)?update.reduce((card,[f,v])=>write(card,f,v),c):c);
      if(schedule.value==='auto')cards=suggestDates(a,cards,ids,day.value,warnings);
      const capacity=reviewDates(a,cards,ids,warnings);
      const rows=[],fields=editable(cfg);
      const render=(c,f)=>f.key?(c[f.key]||'—'):(prop(c,f)||'—');
      const at=new Date().toISOString();
      proposed=cards.map((c,i)=>{
        const old=before[i];
        if(!ids.has(c.id))return c;
        const changes=fields.filter(f=>render(old,f)!==render(c,f)).map(f=>f.name+' · '+render(old,f)+' → '+render(c,f));
        if(!changes.length)return old;
        const due=[c.due,c.dueTime].filter(Boolean).join(' ');
        rows.push(h('section','bd-diff',h('strong','',c.title),changes.map(s=>h('div','',s)),due&&h('small','ws-hint','Due '+due)));
        return {...c,events:[...list(c.events),{at,text:'Edited in Table · '+changes.join(' · ')}]};
      });
      if(a.canvas.pack?.cutoff)warnings.push('Check the submission cutoff · '+a.canvas.pack.cutoff);
      preview.replaceChildren(h('h3','',rows.length+' of '+ids.size+' tasks will change'),h('p','ws-hint',capacity),
        h('p','ws-hint','One Undo restores this batch. Existing reviews may reopen when assignees or properties change.'),
        ...[...new Set(warnings)].map(msg=>h('p','fn-alert',msg)),...rows);
      apply.disabled=!rows.length;show(true);back.focus({preventScroll:true});
    });
    const apply=a.submit(m,'Apply changes',async()=>{
      if(before!==a.cards)throw Error('The board changed. Select these tasks again.');
      await a.commit({cards:proposed,canvas:a.canvas});
      m.close();clear();a.toast('Batch saved. Undo restores the selected tasks together.');
    });
    show(false);m.show(schedule);
  }
  function table(a,cfg,state,rows,map,refresh){
    const {h,button}=a;
    const fields=editable(cfg);
    const selection=new Set(rows.filter(c=>state.checked?.has(c.id)).map(c=>c.id));
    state.checked=selection;
    const count=h('small','ws-hint');
    count.setAttribute('aria-live','polite');
    const edit=button('Edit selected','pencil',()=>bulk(a,cfg,rows.filter(c=>selection.has(c.id)),()=>{selection.clear();refresh()}),'ws-btn outline');
    const all=h('input','bd-check');all.type='checkbox';all.setAttribute('aria-label','Select visible tasks');
    const batch=h('div','bd-batch',h('label','fn-check',all,'Select all'),count,h('div','ws-spacer'),edit);
    const checks=new Map();
    function sync(){
      for(const [id,check] of checks){
        check.checked=selection.has(id);check.closest('tr').classList.toggle('bd-selected',check.checked);
      }
      count.textContent=selection.size+' selected';
      edit.disabled=!selection.size;all.disabled=!rows.length;
      all.checked=!!rows.length&&selection.size===rows.length;all.indeterminate=!!selection.size&&!all.checked;
    }
    all.onchange=()=>{if(all.checked)for(const c of rows)selection.add(c.id);else selection.clear();sync()};
    function direct(c,f){
      const old=read(c,f);
      const el=cell(a,f,old,f.name+' for '+c.title);
      const reset=()=>{if(el.type==='checkbox')el.checked=!!old;else el.value=old??''};
      el.onkeydown=e=>{
        if(e.isComposing)return;
        if(e.key==='Escape'){e.preventDefault();reset();el.blur()}
        if(e.key==='Enter'&&el.tagName==='INPUT'){e.preventDefault();el.blur()}
      };
      el.onchange=async()=>{
        try{
          const value=valueOf(el);
          if(value===(old??(el.type==='checkbox'?false:'')))return;
          if(f.key==='workDate'&&date(c.due)&&value>c.due)throw Error('Choose a work date by '+c.due+'. Use Edit selected to find free dates.');
          const changed=write(c,f,value);
          const warnings=[];
          if(f.key==='workDate')reviewDates(a,a.cards.map(t=>t.id===c.id?changed:t),new Set([c.id]),warnings);
          el.disabled=true;
          await a.patch(c.id,f.key?{[f.key]:value}:{properties:changed.properties});
          if(warnings.length)a.toast(warnings[0]+' Use Edit selected to replan.',true);
        }catch(e){reset();a.toast(e.message,true)}
        finally{el.disabled=false}
      };
      return el;
    }
    const columns=[
      ['Task',c=>c.title],['Column',c=>column(cfg,c).name],['Assignee',c=>c.assignee,false,fields[0]],['Label',c=>c.tag],
      ['Due',c=>[c.due,c.dueTime].filter(Boolean).join(' ')],['Work date',c=>c.workDate,false,fields[1]],['Priority',c=>c.priority,false,fields[2]],
      ['Blocked by',c=>waiting(c,map)],['Repeat',c=>repeat[c.repeat]],
      ...cfg.fields.map(f=>[f.name,c=>prop(c,f),f.type==='number',f])
    ];
    const header=h('tr'),body=h('tbody');
    const index=state.sort;
    for(const [i,[name]] of columns.entries()){
      const th=h('th','',button(name,i===index?state.desc?'arrow-down':'arrow-up':null,()=>{
        state.desc=i===index&&!state.desc;state.sort=i;refresh();
      }));
      th.scope='col';if(index===i)th.setAttribute('aria-sort',state.desc?'descending':'ascending');
      header.append(th);
    }
    const sort=columns[index];
    const ordered=sort?[...rows].sort((a,b)=>{
      const aa=sort[1](a),bb=sort[1](b);
      return (state.desc?-1:1)*(sort[2]?Number(aa)-Number(bb):String(aa||'').localeCompare(String(bb||''),undefined,{numeric:true}));
    }):rows;
    for(const c of ordered){
      const lane=select(h,Object.fromEntries(cfg.columns.map(x=>[x.id,x.name])),column(cfg,c).id,'Column for '+c.title);
      lane.onchange=async()=>{
        lane.disabled=true;
        try{
          const col=cfg.columns.find(x=>x.id===lane.value);
          await a.patch(c.id,{status:col.status,boardColumn:col.id});
        }catch(e){lane.value=column(cfg,c).id;a.toast(e.message,true)}
        finally{lane.disabled=false}
      };
      const check=h('input','bd-check');check.type='checkbox';check.setAttribute('aria-label','Select '+c.title);
      checks.set(c.id,check);
      check.onchange=()=>{if(check.checked)selection.add(c.id);else selection.delete(c.id);sync()};
      const row=h('tr','',h('td','',h('div','bd-row',h('label','bd-select',check),button(c.title,null,()=>a.editor(c.id),'ws-title'))),h('td','',lane),
        ...columns.slice(2).map(([,value,,f])=>h('td','',f?direct(c,f):value(c)||'—')));
      row.dataset.item=c.id;body.append(row);
    }
    sync();
    const grid=h('table','',h('caption','sr-only','Project tasks'),h('thead','',header),body);
    const wrap=h('div','bd-table',grid);
    wrap.tabIndex=0;wrap.setAttribute('aria-label','Task table');
    return h('div','bd-stack',batch,wrap);
  }
  function calendar(a,state,rows,refresh){
    const {button,h,tool}=a;
    const today=dateKey(),current=new Date(state.day+'T12:00:00');
    const start=new Date(current);start.setDate(1);
    const month=start.toLocaleString(undefined,{month:'long',year:'numeric'});
    const next=delta=>{const d=new Date(start);d.setMonth(d.getMonth()+delta);state.day=dateKey(d);refresh()};
    const toolbar=h('div','bd-month',tool('Previous month','arrow-left',()=>next(-1)),h('h3','',month),tool('Next month','arrow-right',()=>next(1)),
      h('div','ws-spacer'),button('This month',null,()=>{state.day=today;refresh()},'ws-btn outline'));
    const grid=h('div','bd-week');
    const slots=new Map();
    const put=(day,c,kind)=>{
      if(!slots.has(day))slots.set(day,[]);
      slots.get(day).push({c,kind});
    };
    for(const c of rows){
      if(date(c.workDate)&&c.workDate!==c.due)put(c.workDate,c,'Work');
      if(date(c.due))put(c.due,c,'Due');
    }
    const entry=({c,kind})=>{
      const caption=(kind==='Due'&&c.dueTime?c.dueTime+' ':'')+c.title;
      const b=button(caption,null,()=>a.editor(c.id),'ws-btn bd-entry');
      b.title=kind+' · '+caption;b.dataset.kind=kind;b.dataset.stage=c.status;b.dataset.item=c.id;
      b.setAttribute('aria-label',kind+' · '+caption);
      return b;
    };
    for(const name of ['Mon','Tue','Wed','Thu','Fri','Sat','Sun'])grid.append(h('div','bd-weekday',name));
    const day=new Date(start);day.setDate(1-(day.getDay()+6)%7);
    for(let i=0;i<42;i++){
      const key=dateKey(day),items=slots.get(key)||[];
      const pick=button(String(day.getDate()),null,()=>{state.day=key;refresh()},'ws-btn bd-day');
      pick.setAttribute('aria-label',dateLabel(key)+' · '+items.length+' items');
      pick.setAttribute('aria-pressed',String(key===state.day));
      if(key===today)pick.setAttribute('aria-current','date');
      if(items.length)pick.append(h('span','bd-number',items.length));
      const cell=h('div','bd-date'+(day.getMonth()!==start.getMonth()?' bd-out':''),
        pick,items.slice(0,2).map(entry),
        items.length>2&&button('+'+(items.length-2),null,()=>{state.day=key;refresh()},'ws-btn bd-more'));
      cell.dataset.date=key;
      grid.append(cell);day.setDate(day.getDate()+1);
      if(i>=27&&(i+1)%7===0&&day.getMonth()!==start.getMonth())break;
    }
    const selected=slots.get(state.day)||[];
    const none=rows.filter(c=>!date(c.due)&&!date(c.workDate));
    const body=h('div','bd-calendar',toolbar,grid,
      h('div','bd-month',h('h3','',dateLabel(state.day)),h('div','ws-spacer'),
        button('Add task','plus',()=>a.editor(null,'upcoming',null,state.day),'ws-btn outline')),
      selected.length?selected.map(r=>h('div','bd-row',h('small','',r.kind),entry(r))):h('p','ws-hint','No deadlines or work sessions.'),
      none.length>0&&h('details','bd-unscheduled',h('summary','','Unscheduled · '+none.length),none.map(c=>entry({kind:'Undated',c}))));
    return body;
  }

  const views=new WeakMap();
  function getState(board=document.querySelector('.ws-board')){
    const current=views.get(board);
    if(!current)return null;
    const {view,group,filter,day,sort,desc}=current;
    return {view,group,filter,day,sort,desc};
  }
  function setState(board,snapshot){
    const current=views.get(board||document.querySelector('.ws-board'));
    if(!current||!snapshot)return false;
    for(const field of ['view','group','filter','day','sort','desc'])if(Object.hasOwn(snapshot,field))current[field]=snapshot[field];
    current.refresh();return true;
  }
  function locate(a,id) {
    const board=document.querySelector('.ws-board'),state=views.get(board);
    if(!state||!a.cards.some(c=>c.id===id&&task(c)))return false;
    const find=()=>[...board.querySelectorAll('[data-task-id],[data-item]')].find(n=>
      (n.dataset.taskId===id||n.dataset.item===id)&&n.getClientRects().length);
    let el=find();
    if(!el&&state.filter){state.filter=null;state.refresh();el=find()}
    if(!el){state.view='lanes';state.refresh();el=find()}
    if(!el)return false;
    el.scrollIntoView({block:'center',inline:'nearest'});(el.querySelector('.ws-title')||el).focus({preventScroll:true});
    return true;
  }
  function paint(a,board,taskNode,refresh){
    const {h,button,tool,icon}=a,active=a.mode==='board';
    const state=views.get(board)||{view:'lanes',group:'',filter:null,day:dateKey()};
    state.refresh=refresh;views.set(board,state);
    const cfg=active?config(a.canvas):{columns:defaults,fields:[]};
    const map=byId(a.cards),today=dateKey();
    const rows=a.cards.filter(c=>task(c)&&(!active||matches(c,state.filter,cfg,map,today)));
    const view=active?state.view:'lanes',group=active&&view==='lanes'?state.group:'';
    const toolbar=h('div','bd-toolbar');
    if(active){
      const modes=h('div','bd-modes');
      for(const [key,label] of Object.entries({lanes:'Columns',table:'Table',calendar:'Calendar'})){
        const b=button(label,null,()=>{state.view=key;refresh()});
        b.setAttribute('aria-pressed',String(key===view));modes.append(b);
      }
      const swim=select(h,{'':'Group by',assignee:'Assignee',tag:'Label'},group,'Group tasks by');
      swim.onchange=()=>{state.group=swim.value;refresh()};
      const filter=button('','list-filter',()=>filters(a,cfg,state,refresh),'ws-btn bd-filter');
      filter.append(h('span','','Filter'));filter.title='Filter';filter.setAttribute('aria-label','Filter');
      filter.setAttribute('aria-pressed',String(!!state.filter));
      toolbar.append(modes,h('div','ws-spacer'));
      if(view==='lanes')toolbar.append(swim);
      else toolbar.append(tool('New task','plus',()=>a.editor(null,'upcoming',null,view==='calendar'?state.day:'')));
      toolbar.append(filter,tool('Board settings','settings',()=>settings(a,cfg)));
      if(state.filter)toolbar.append(button((state.filter.name||'Filtered')+' · '+rows.length,'x',()=>{state.filter=null;refresh()},'ws-btn bd-clear'));
    }
    const custom=customColumns(cfg);
    board.classList.toggle('bd-full',!!group||custom||view!=='lanes');
    const prior=board.querySelector('.bd-table'),left=prior?.scrollLeft,top=prior?.scrollTop;
    board.replaceChildren(...(active?[toolbar]:[]));
    if(!rows.length&&state.filter&&active)board.append(h('p','ws-hint bd-none','No tasks match. Clear the filter to see all tasks.'));
    if(view==='table'){
      board.append(table(a,cfg,state,rows,map,refresh));
      if(prior)board.querySelector('.bd-table').scrollTo(left,top);
      return;
    }
    if(view==='calendar'){board.append(calendar(a,state,rows,refresh));return}
    const groups=new Map();
    for(const c of rows){
      const key=group?txt(c[group]):'';
      if(!groups.has(key))groups.set(key,[]);
      groups.get(key).push(c);
    }
    if(!groups.size)groups.set('',[]);
    for(const value of [...groups.keys()].sort()){
      const cards=groups.get(value);
      const section=group||custom?h('div','bd-columns'):board;
      if(group)board.append(h('h3','bd-group',value||(group==='tag'?'No label':'Unassigned'),h('span','ws-count',cards.length)));
      for(const [i,col] of cfg.columns.entries()){
        const tasks=cards.filter(c=>column(cfg,c).id===col.id);
        const lane=h('section','ws-lane');lane.dataset.lane=col.status;
        if(active&&custom)lane.dataset.column=col.id;
        if(group)Object.assign(lane.dataset,{group,value});
        lane.setAttribute('aria-label',col.name);
        const initial={column:col.id};
        if(group)initial[group]=value;
        const add=()=>a.editor(null,col.status,null,'',initial);
        const glyph={upcoming:'circle-dashed',running:'circle-dot',built:'circle-check'}[col.status];
        lane.append(h('div','ws-lane-title',icon(glyph),h('h2',null,col.name),h('span','ws-count',tasks.length),
          tool('Add task to '+col.name,'plus',add)));
        for(const c of tasks){
          const dest=active?(custom?cfg.columns[(i+1)%cfg.columns.length]:null):nextColumn(a,c);
          const node=taskNode(c,dest);
          const wait=waiting(c,map);
          const badges=[wait,c.repeat&&repeat[c.repeat],c.nextOccurrence&&!map.has(c.nextOccurrence)&&'Next occurrence deleted',
            c.required&&cfg.proofOn===col.id&&!c.checkedAt&&'Proof required',
            ...cfg.fields.map(f=>prop(c,f)&&f.name+' · '+prop(c,f))].filter(Boolean);
          if(badges.length)node.lastElementChild.before(h('div','bd-badges',badges.map((s,i)=>h('span',i===0&&wait?'bd-block':'',s))));
          if(wait&&c.status!=='built'){
            const quick=node.querySelector('.ws-advance');
            quick.title=wait;quick.setAttribute('aria-haspopup','dialog');
          }
          lane.append(node);
        }
        if(!tasks.length)lane.append(button('Add task','plus',add,'ws-btn ws-empty'));
        section.append(lane);
      }
      if(section!==board)board.append(section);
    }
  }
  return {paint,fields,prepare,guard,locate,getState,setState,config,filtered,columnLabel,nextColumn};
})();
