'use strict';
// Graph is a projection. Deliberately keep its layout and filters outside the
// board snapshot; a graph visit must never move a canvas card or save a sample.
window.BKGraph=(()=>{
  const C=window.BKConnected;
  const list=x=>Array.isArray(x)?x:[];
  const tid=(p,id)=>'c:'+JSON.stringify([p,id]);
  const nid=(p,path)=>'n:'+p+'/'+path;
  const names={note:'Page',task:'Task',idea:'Idea',research:'Research',decision:'Decision',outside:'Missing page',project:'Project'};
  const colors={note:0,idea:1,task:2,research:3,decision:4,project:5,outside:6};
  const labels={...C.typed,has:['Contains','In project'],wiki:['Links to','Linked from'],parent:['Subpage of','Contains page'],
    pin:['Displays','Pinned as'],page:['Uses page','Linked work'],quote:['Quoted in','Source'],evidence:['Evidence for','Evidence'],
    embedded:['Embedded in','Includes'],related:['Related to','Related to']};
  const category=c=>c.quote||c.reference||['Research','Sources','Interview'].includes(c.tag)?'research':
    c.tag==='Decision'?'decision':c.status==='idea'?'idea':'task';
  function index(a,all=false){
    const available=a.sample?[a.project]:a.projects(),io=C.io(a);
    const projects=all?available:[a.project];
    const key=p=>String(p).toLowerCase().replace(/\.md$/,'');
    // Walk the store once. In a project view only bring in external pages
    // explicitly referenced by their full project/page address.
    const files=new Map(available.map(p=>[p.id,[]]));
    for(const file of io.list()){
      const cut=file.indexOf('/'),id=file.slice(0,cut),path=file.slice(cut+1);
      if(cut<1||!files.has(id)||!BKBrain.safeRel(file)||!/\.md$/i.test(file)||file.includes('/.'))continue;
      files.get(id).push(path);
    }
    const nodes=new Map(),edges=[],seen=new Set(),byNode=new Map(),sources=new Map();
    function add(n){
      if(!nodes.has(n.id)){nodes.set(n.id,n);byNode.set(n.id,[])}
      return n.id;
    }
    function edge(from,to,kind,explicit){
      if(from===to||!nodes.has(from)||!nodes.has(to))return;
      const key=JSON.stringify([from,to,kind]);
      if(seen.has(key))return;
      seen.add(key);
      const e={from,to,kind,explicit};
      edges.push(e);
      if(kind!=='has'){byNode.get(from).push(e);byNode.get(to).push(e)}
    }
    for(const p of projects){
      const state=p.id===a.project.id?a:a.read(p.id);
      const root=add({id:'p:'+p.id,kind:'project',label:p.name,project:p.id,inProgress:0,upcoming:0,built:0});
      const projectNode=nodes.get(root);
      const pages=(files.get(p.id)||[]).sort();
      const media=new Map();
      for(const c of state.cards){
        if(c.status==='running')projectNode.inProgress++;
        if(c.status==='upcoming')projectNode.upcoming++;
        if(c.status==='built')projectNode.built++;
        const id=add({id:tid(p.id,c.id),kind:category(c),project:p.id,label:c.title,path:c.title,card:c,
          stage:BKBoard.columnLabel(state,c)||a.names[c.status]});
        if(c.wikiMediaId)media.set(c.wikiMediaId,id);
        edge(root,id,'has');
      }
      for(const path of pages){
        const heading=/^#[ \t]+(.+)$/m.exec(io.get(p.id+'/'+path)||'')?.[1]?.trim().slice(0,100);
        const label=({'context.md':'Context','decisions.md':'Decisions','log.md':'Log'})[path]||heading||C.noteLabel(path);
        const id=add({id:nid(p.id,path),kind:'note',project:p.id,label,path,role:path.slice(0,-3)});
        edge(root,id,'has');
      }
      sources.set(p.id,{state,pages,media});
    }
    const resolve=BKLinks.catalog(a,files);
    for(const [p,{state,pages,media}] of sources){
      function page(path,relative=false){
        const k=key(path);
        const other=resolve(p,path,relative);
        if(other?.id)return add({id:nid(other.id,other.path),kind:'note',project:other.id,
          label:other.id+'/'+C.noteLabel(other.path),path:other.path});
        return add({id:'x:'+JSON.stringify([p,k]),kind:'outside',project:p,label:String(path),path,choices:other?.choices});
      }
      for(const path of pages){
        const text=io.get(p+'/'+path)||'',id=nid(p,path);
        nodes.get(id).text=text;
        const parent=window.BKWiki?.parentOf(text);
        if(parent)edge(id,page(parent,true),'parent');
        for(const target of BKBrain.linksIn(text))if(key(target)!==key(parent||''))edge(id,page(target),'wiki');
        for(const mid of window.BKWiki?.mediaIn(text)||[])if(media.has(mid))edge(media.get(mid),id,'embedded');
      }
      const card=id=>tid(p,id);
      for(const l of list(state.canvas.links)){
        const kind=Object.hasOwn(C.typed,l.kind)?l.kind:'related';
        edge(card(l.from),card(l.to),kind,l);
      }
      for(const c of state.cards){
        const id=card(c.id);
        for(const path of C.paths(c))edge(id,page(path,true),path===c.notePath?'pin':'page');
        for(const from of list(c.dependsOn))edge(card(from),id,'blocks');
        if(c.evidenceId)edge(card(c.evidenceId),id,'evidence');
        if(c.quote?.sourceId)edge(card(c.quote.sourceId),id,'quote');
        for(const target of BKBrain.linksIn(c.detail||''))edge(id,page(target),'wiki');
      }
    }
    return {nodes,edges,byNode,projects};
  }
  function memory(a){
    const {modal,h,button}=a,m=modal('Project memory','co-memory');
    const tabs=h('div','co-row'),content=h('div','co-list'),data=index(a);
    const decisions=a.cards.filter(c=>c.tag==='Decision');
    const open=a.cards.filter(c=>c.status!=='built'&&(c.required||c.tag==='Question'||c.title.endsWith('?'))||
      c.replyHold||c.blockedReason||c.disputedBy?.length||c.required&&!c.checkedAt);
    const completed=a.cards.filter(c=>c.status==='built');
    const evidence=a.cards.filter(c=>c.evidence||c.evidenceId||c.quote||c.replyRecords?.length||c.fileCheck);
    const filters={'Activity':null,'Decisions':decisions,'Finished':completed,'Evidence':evidence,'Open questions':open};
    function paint(name){
      for(const t of tabs.children)t.setAttribute('aria-pressed',String(t.textContent===name));
      content.replaceChildren();
      const jump=c=>button(c.title,'network',()=>{m.close();a.graph({id:c.id})},'ws-btn co-item');
      if(name==='Activity'){
        const log=C.noteText(a,'log.md')||'';
        const entries=log.split('\n').filter(s=>s.startsWith('- ')).reverse();
        let start=0;
        const next=button('Load older entries',null,append);
        function append(){
          next.remove();
          for(const s of entries.slice(start,start+80)){
            const parts=s.slice(2).split(' | ');
            const c=data.nodes.get(tid(a.project.id,parts[1]))?.card;
            if(!c||parts.length<4)content.append(h('p','ws-hint',s.slice(2)));
            else content.append(h('div','co-event',h('small','ws-hint',parts[0]+' · '+parts[2]),jump(c)));
          }
          start+=80;
          if(start<entries.length)content.append(next);
        }
        append();
        if(!entries.length)content.append(h('p','ws-hint','Saved changes to this project will appear here.'));
      }else{
        if(name==='Decisions'){
          const text=C.noteText(a,'decisions.md');
          if(text!=null)content.append(button('Open decision log','book-open',()=>{m.close();a.showNote('decisions.md')},'ws-btn outline'));
        }
        if(name==='Open questions'){
          for(const n of data.nodes.values())if(n.kind==='outside')content.append(h('p','fn-alert','Missing page · '+n.label));
          for(const r of list(a.canvas.coverage))if(r.state==='unresolved')content.append(h('p','fn-alert',r.text));
        }
        for(const c of filters[name]){
          const facts=[c.assignee,c.blockedReason,c.replyHold,c.disputedBy?.length?'Contradicted':'',c.checkedBy?'Reviewed by '+c.checkedBy:'',
            name==='Evidence'&&(c.evidence||c.fileCheck?.name||c.replySummary),name==='Decisions'&&c.detail].filter(Boolean);
          content.append(h('div','co-event',jump(c),facts.length?h('small','ws-hint',facts.join(' · ')):null));
        }
        if(!content.childElementCount)content.append(h('p','ws-hint','No entries here yet.'));
      }
      m.body.scrollTop=0;
    }
    for(const key of Object.keys(filters))tabs.append(button(key,null,()=>paint(key)));
    m.body.append(tabs,content);
    m.footer.append(button('Add a question','plus',()=>{m.close();a.editor(null,'idea').d.querySelector('.co-seed-tag').value='Question'}),
      button('Add a decision','plus',()=>{m.close();a.editor(null,'idea').d.querySelector('.co-seed-tag').value='Decision'},'ws-btn main'));
    paint('Activity');m.show();
  }
  function render(a,surface,target){
    const {h,button,tool,input}=a;
    const saved=surface.graphState||{};
    const opts=target?{}:saved;
    const state=surface.graphState={scope:target?'Local':opts.scope||'Project',focus:target?.id?tid(a.project.id,target.id):target?.path?nid(a.project.id,target.path):opts.focus,
      rel:opts.rel||'',person:opts.person||'',topic:opts.topic||'',type:opts.type||'',text:opts.text||'',issue:opts.issue||'',page:opts.page||0,
      depth:opts.depth||(target?.impact?5:1),nearDepth:opts.nearDepth||1,direction:opts.direction||'down',origin:opts.origin,dest:opts.dest};
    if(target?.impact)state.origin=state.focus;
    let camera=opts.camera;
    surface.graphCamera=()=>view?.getCamera();
    let data,view,worker,token=0;
    function stop(){worker?.terminate();worker=null;view?.destroy();view=null;token++}
    surface.disposeGraph=stop;
    const field=h('div','bk-map-canvas'),stage=h('div','bk-map-stage',field);
    const aside=h('aside','co-inspector'),panel=h('div','co-main',stage,aside);
    const summary=h('div','co-meta'),listbox=h('div','co-results'),heading=h('strong','','Graph');
    const search=input(state.text,'Find an item',160);
    search.type='search';search.setAttribute('aria-label','Find a graph item');
    const select=(label,values,current,change)=>{
      const el=h('select','ws-input');
      for(const [val,title] of values)el.add(new Option(title,val,false,val===current));
      el.setAttribute('aria-label',label);el.onchange=()=>change(el.value);return el;
    };
    const scopes=select('Graph scope',['Project','Local','All projects'].map(k=>[k,k==='Local'?'Nearby':k]),state.scope,value=>{
      state.scope=value;state.page=0;
      if(value==='Local'&&!state.focus)state.focus=first();
      mount();
    });
    const toggle=button('Filters','sliders-horizontal',()=>{
      filters.hidden=!filters.hidden;
      toggle.setAttribute('aria-expanded',String(!filters.hidden));
    },'ws-btn outline');
    const main=h('div','co-controls',scopes,search,toggle,button('Project memory','clock-3',()=>memory(a),'ws-btn outline'));
    const depth=select('Nearby depth',[1,2,3,5,10].map(n=>[n,n+' step'+(n===1?'':'s')]),state.depth,v=>{state.depth=Number(v);state.page=0;draw()});
    main.append(depth);
    const filters=h('div','co-controls co-filters');
    filters.hidden=!['type','topic','person','rel','issue'].some(k=>state[k]);
    toggle.setAttribute('aria-expanded',String(!filters.hidden));
    const zoom=h('div','co-zoom',tool('Zoom graph out','minus',()=>view?.zoomOut()),tool('Fit graph','focus',()=>view?.fit()),tool('Zoom graph in','plus',()=>view?.zoomIn()));
    stage.append(zoom);
    const results=h('details','co-directory',h('summary','','Browse graph items'),listbox);
    const meta=h('div','co-row',heading,summary);
    const legend=h('div','co-legend',Object.entries(names).filter(([k])=>k!=='project').map(([k,v])=>h('span','is-c'+colors[k],h('i'),v)));
    const trace=h('div','im-host');
    const wrap=h('section','co-graph',main,filters,trace,meta,panel,legend,results);
    surface.replaceChildren(wrap);
    function first(){
      return [...data.nodes.values()].find(n=>n.card&&data.byNode.get(n.id).length)?.id||
        [...data.nodes.values()].find(n=>n.kind!=='project')?.id;
    }
    function mount(){
      data=index(a,state.scope!=='Project'||!!state.origin);
      if(!data.nodes.has(state.origin))state.origin=null;
      scopes.value=state.scope;
      if(!data.nodes.has(state.focus))state.focus=null;
      const options=key=>[...new Set([...data.nodes.values()].map(n=>n.card?.[key]).filter(Boolean))].sort().map(x=>[x,x]);
      const filter=(k,label,title,values)=>{
        if(state[k]&&!values.some(([v])=>v===state[k]))state[k]='';
        return select(label,[['',title],...values],state[k],v=>{state[k]=v;state.page=0;draw()});
      };
      filters.replaceChildren(filter('type','Item type','All items',Object.entries(names).filter(([k])=>k!=='project')),
        filter('topic','Topic','All topics',options('tag')),filter('person','Assignee','Everyone',options('assignee')),
        filter('rel','Relation','Any link',Object.entries(labels).filter(([k])=>k!=='has').map(([k,v])=>[k,v[0]])),
        filter('issue','Link issues','All states',[['isolated','Isolated'],['missing','Missing pages'],['disputed','Contradictions']]),
        button('Clear filters',null,()=>{Object.assign(state,{person:'',type:'',text:'',issue:'',rel:'',topic:'',page:0});search.value='';mount()}));
      draw();
    }
    function neighbors(id){return (data.byNode.get(id)||[]).map(e=>({e,out:e.from===id,other:data.nodes.get(e.from===id?e.to:e.from)}))}
    const title=n=>(n.card?n.stage+' · ':'')+names[n.kind]+(state.scope==='All projects'||n.project!==a.project.id?' · '+(data.nodes.get('p:'+n.project)?.label||n.project):'');
    function choose(n){
      if(!n)return;
      state.focus=n.id;
      if(state.scope==='Local'||!visible.has(n.id)){state.page=0;state.scope='Local';state.origin=null;mount()}
      else view?view.select(n.id):show(n);
    }
    async function go(n,action){
      const context=n.project===a.project.id?a:await a.openProject(n.project);
      if(action==='canvas')return n.card?context.locate(n.card.id):context.pinNote(n.path);
      if(action==='board')return context.onBoard(n.card.id);
      if(n.kind==='note')return context.showNote(n.path);
      if(n.kind==='project')return context.goto('board');
      if(n.card)return context.openCard(n.card.id);
    }
    function show(n){
      aside.replaceChildren();
      if(!n){
        aside.append(h('h2','','Follow a connection'),h('p','ws-hint','Select an item to see why it exists, what it needs and where it is used.'),
          button('Connect cards','link-2',()=>C.link(a,a.cards[0]?.id),'ws-btn outline'));
        const gaps=[...data.nodes.values()].filter(t=>t.kind==='outside').length;
        if(gaps)aside.append(h('p','fn-alert',gaps+' missing '+(gaps===1?'page':'pages')));
        return;
      }
      const c=n.card,near=neighbors(n.id);
      aside.append(h('small','co-tag is-c'+colors[n.kind],h('i'),title(n)),h('h2','',n.label));
      if(n.kind==='outside'){
        aside.append(h('p','fn-alert',n.choices?'Several pages have this name. Choose a full path.':'No matching page in this scope. Check the link or switch to All projects.'));
        if(n.project===a.project.id)aside.append(button('Repair link','link-2',()=>BKImpact.repair(a,n,near,p=>{
          state.focus=nid(a.project.id,p);state.issue='';state.text='';search.value='';mount();
        }),'ws-btn outline'));
      }
      if(n.kind==='project')aside.append(button('Open board','columns-3',()=>go(n),'ws-btn outline'));
      if(n.kind==='note'||c){
        const actions=h('div','co-row',button(c?'Open card':'Open page',c?'pencil':'book-open',()=>go(n),'ws-btn main'),
          button(c?'Locate on canvas':'Pin to canvas','focus',()=>go(n,'canvas'),'ws-btn outline'));
        if(c)actions.append(button('View on board','columns-3',()=>go(n,'board')));
        actions.append(button('Show impact','network',()=>{
          if(!state.origin)state.nearDepth=state.depth;
          state.origin=n.id;state.focus=n.id;state.direction='down';state.dest=null;state.depth=5;state.page=0;mount();
          trace.scrollIntoView({block:'start'});
        },'ws-btn outline'));
        if(n.kind==='note'&&n.project===a.project.id)actions.append(button('Unlinked mentions','search',()=>BKImpact.mentions(a,n,near)));
        if(c&&n.project===a.project.id)actions.append(button('Connect','link-2',()=>C.link(a,c.id)));
        aside.append(actions);
        const desc=c?[c.assignee,c.due,c.blockedReason,c.replyHold,c.evidence,c.detail,c.replySummary].filter(Boolean).join(' · '):C.io(a).get(n.project+'/'+n.path);
        if(desc){
          const start=Math.max(0,String(desc).toLowerCase().indexOf(state.text.toLowerCase())-50);
          aside.append(h('p','co-preview',(start?'…':'')+String(desc).slice(start,start+440)));
        }
        if(c&&n.project===a.project.id&&c.status==='idea')aside.append(button('Make task','plus',()=>a.move(c.id,'upcoming'),'ws-btn outline'));
      }
      if(!near.length&&n.kind!=='project')aside.append(h('p','ws-hint','Isolated · No explicit connections yet.'));
      if(near.length)aside.append(h('h3','','Connections · '+near.length));
      for(const {e,out,other} of near){
        const b=button('',null,()=>choose(other),'ws-btn co-item');
        b.append(h('small','ws-hint',labels[e.kind][out?0:1]),h('span','',other.label));
        const row=h('div','co-row',b);
        if(e.explicit&&C.typed[e.kind]&&n.project===a.project.id)
          row.append(tool('Remove relationship with '+other.label,'x',()=>C.unlink(a,e.explicit.from,e.explicit.to,e.kind)));
        aside.append(row);
      }
      if(c&&n.project===a.project.id){
        // Look for plausible new connections on demand. The suggestions
        // dialog lets the user change this selection before sending any text.
        function suggest(){
          const linked=new Set(near.map(x=>x.other).filter(x=>x.project===a.project.id&&x.card).map(x=>x.card.id));
          const words=t=>new Set(t.title.toLowerCase().match(/[\p{L}\p{N}]{3,}/gu)||[]);
          const keys=words(c),pages=C.paths(c);
          const rank=t=>(t.tag&&t.tag===c.tag?3:0)+(C.paths(t).some(p=>pages.includes(p))?4:0)+
            [...words(t)].filter(w=>keys.has(w)).length;
          const candidates=a.cards.filter(t=>t.id!==c.id&&!linked.has(t.id))
            .map(t=>({id:t.id,score:rank(t)})).filter(t=>t.score).sort((x,y)=>y.score-x.score);
          a.askLinks([c.id,...candidates.slice(0,5).map(t=>t.id),...linked].slice(0,8));
        }
        aside.append(h('div','co-divider'),button('Suggest connections','sparkles',suggest,'ws-btn outline'),
          h('small','ws-hint','Review the selected cards before sending anything.'));
      }
    }
    let visible=new Set();
    function draw(reveal=false){
      stop();
      trace.replaceChildren();
      const impact=state.origin&&BKImpact.trace(a,data,state,labels,(reveal=false)=>{
        if(!state.origin){state.depth=state.nearDepth;state.page=0;mount();return}
        draw(reveal);
      },go);
      if(impact)trace.append(impact.box);
      for(const el of [main,filters])el.hidden=!!impact||(el===filters&&toggle.getAttribute('aria-expanded')!=='true');
      const query=state.text.trim().toLowerCase();
      const local=state.scope==='Local';
      depth.hidden=!local||!!impact;depth.value=String(state.depth);
      if(local&&!state.focus)state.focus=first();
      const near=local&&!impact&&BKImpact.walk(data,state.focus,'any',state.depth);
      const result=impact?impact.ids.map(id=>data.nodes.get(id)):[...data.nodes.values()].filter(n=>{
        if(n.kind==='project')return false;
        const c=n.card;
        if(local&&!near.has(n.id)||state.person&&c?.assignee!==state.person||state.topic&&c?.tag!==state.topic||state.type&&n.kind!==state.type)return false;
        const links=data.byNode.get(n.id);
        if(state.rel&&!links.some(e=>e.kind===state.rel))return false;
        if(state.issue==='isolated'&&links.length||state.issue==='missing'&&n.kind!=='outside'||state.issue==='disputed'&&!links.some(e=>e.kind==='contradicts'))return false;
        return !query||[n.label,n.path,n.text,c?.assignee,c?.tag,c?.detail,c?.passage?.quote,c?.quote?.text,c?.evidence].join(' ').toLowerCase().includes(query);
      });
      const pageSize=500;
      if(reveal&&impact)state.page=Math.max(0,Math.floor(impact.ids.indexOf(state.focus)/pageSize));
      state.page=Math.max(0,Math.min(state.page,Math.ceil(result.length/pageSize)-1));
      const shown=result.slice(state.page*pageSize,(state.page+1)*pageSize);
      const visibleProjects=new Set(shown.map(n=>n.project));
      const roots=!impact&&!local&&state.issue!=='isolated'&&!state.rel?[...data.nodes.values()].filter(n=>n.kind==='project'&&visibleProjects.has(n.project)):[];
      const keep=new Set(shown.map(n=>n.id));
      // Preserve intermediate reference nodes so a filtered chain stays readable.
      if(near&&keep.size)for(const n of shown)for(const id of BKImpact.path(near,n.id))keep.add(id);
      const nodes=[...roots,...[...keep].map(id=>data.nodes.get(id))];
      visible=new Set(nodes.map(n=>n.id));
      const edges=data.edges.filter(e=>visible.has(e.from)&&visible.has(e.to)&&
        (impact?impact.steps.get(e.from)?.edge===e||impact.steps.get(e.to)?.edge===e:local||!state.rel||state.rel===e.kind));
      summary.replaceChildren(h('span','',result.length+' items · '+edges.filter(e=>e.kind!=='has').length+' connections in view'));
      if(result.length>pageSize){
        const page=d=>{state.page+=d;draw()};
        const prev=tool('Previous graph page','arrow-left',()=>page(-1)),next=tool('Next graph page','arrow-right',()=>page(1));
        prev.disabled=!state.page;next.disabled=(state.page+1)*pageSize>=result.length;
        summary.append(prev,h('span','',(state.page+1)+' / '+Math.ceil(result.length/pageSize)),next);
      }
      listbox.replaceChildren(...shown.map(n=>button(n.label+' · '+title(n),'arrow-right',()=>{choose(n);stage.scrollIntoView({block:'nearest'})},'ws-btn co-item')));
      const focus=near&&query?shown[0]?.id:visible.has(state.focus)?state.focus:impact||query||state.issue||state.type?shown[0]?.id:null;
      show(focus&&data.nodes.get(focus));
      if(!shown.length){field.replaceChildren(h('p','bk-state','No matching items. Try another filter or scope.'));return}
      const seq=token;
      const mountWith=(positions,engine)=>{
        if(seq!==token||!surface.contains(field))return;
        field.dataset.layout=engine;
        view=BengkelMap.mount(field,{toolbar:zoom,graph:{nodes,edges,positions,adaptiveLabels:true},hrefFor:n=>n.kind!=='outside'?n.id:null,
          colourOf:n=>'is-c'+colors[n.kind],onOpen:n=>go(n).catch(e=>a.toast(e.message,true)),
          onSelect:n=>{
            if(!local||!near||!query)state.focus=n?.id;
            if(impact)for(const [i,el] of [...trace.querySelectorAll('.im-focus')].entries())el.setAttribute('aria-pressed',String(impact.ids[i]===n?.id));
            show(n);
          }});
        field.querySelector('svg').setAttribute('aria-label','Connections graph. Select an item with Enter, press again to open. Use arrow keys to pan and plus or minus to zoom.');
        if(focus)view.select(focus,false);
        if(camera){view.setCamera(camera);camera=null}
        if(reveal)panel.scrollIntoView({block:'start'});
      };
      if(nodes.length<64||!window.Worker){mountWith(null,'js');return}
      field.replaceChildren(h('p','bk-state','Arranging connections…'));
      try{
        const pending=worker=new Worker('layout-worker.js');
        const finish=(positions,engine)=>{
          pending.terminate();
          if(worker!==pending||seq!==token)return;
          worker=null;mountWith(positions,engine);
        };
        pending.onmessage=e=>finish(e.data.positions,e.data.engine);
        pending.onerror=e=>{e.preventDefault();finish(null,'js')};
        // Only anonymous graph identifiers and topology cross the worker boundary.
        const ids=new Map(nodes.map((n,i)=>[n.id,String(i)]));
        worker.postMessage({nodes:nodes.map(n=>({id:ids.get(n.id),kind:n.kind})),
          edges:edges.map(e=>({from:ids.get(e.from),to:ids.get(e.to),kind:e.kind}))});
      }catch{mountWith(null,'js')}
    }
    search.oninput=()=>{state.text=search.value;state.page=0;draw()};
    mount();
  }
  return {index,memory,render};
})();
