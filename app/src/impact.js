'use strict';
// Every chain is computed from current source records. There are no inferred
// dependencies and exploring a path never edits dates, reviews or the canvas.
window.BKImpact=(()=>{
  const inverse=new Set(['references','wiki','page','pin','parent']);
  // A plain drawing is discoverable in Nearby and Find path, not evidence
  // that one item must change when another one changes.
  function allows(edge,origin,direction){
    if(direction==='any')return true;
    if(edge.kind==='related')return false;
    if(edge.kind==='contradicts')return true;
    const downstream=(edge.from===origin)!==inverse.has(edge.kind);
    return downstream===(direction==='down');
  }
  function walk(data,start,direction='any',depth=Infinity,destination){
    const steps=new Map(),queue=[start];
    if(!data.nodes.has(start))return steps;
    steps.set(start,{depth:0});
    for(let i=0;i<queue.length;i++){
      const id=queue[i],level=steps.get(id).depth;
      if(level>=depth||id===destination)break;
      for(const edge of data.byNode.get(id)||[]){
        const next=edge.from===id?edge.to:edge.from;
        if(steps.has(next)||!allows(edge,id,direction))continue;
        steps.set(next,{previous:id,edge,depth:level+1});
        queue.push(next);
      }
    }
    return steps;
  }
  function path(steps,destination){
    const chain=[];
    for(let id=destination;steps.has(id);id=steps.get(id).previous)chain.push(id);
    return chain.reverse();
  }
  function describe(a,n){
    const c=n.card;
    if(!c)return n.project+' / '+n.path;
    const review=c.reviewStale?'Review again':c.checkedAt?'Reviewed':c.required?'Review required':'';
    return [c.tag==='Decision'?'Decision':n.stage||a.names[c.status],c.assignee||'Unassigned',c.due&&'Due '+c.due,review].filter(Boolean).join(' · ');
  }
  function trace(a,data,state,labels,redraw,go){
    const {button,h,field}=a;
    const origin=data.nodes.get(state.origin);
    if(!origin)return;
    const direction=state.direction;
    const steps=walk(data,origin.id,direction==='path'?'any':direction,direction==='path'?Infinity:state.depth,state.dest);
    const ids=direction==='path'?path(steps,state.dest):[...steps.keys()];
    const controls=h('div','im-controls'),info=h('div','im-summary'),list=h('ol','im-trail');
    const box=h('section','im-trace',h('div','co-row',h('h2','','Impact of '+origin.label),
      button('Close impact','x',()=>{state.focus=origin.id;state.origin=null;state.dest=null;redraw()})),controls,info,list);
    const select=(name,values,selected,fn)=>{
      const el=h('select','ws-input');
      el.setAttribute('aria-label',name);
      for(const [val,label] of values)el.add(new Option(label,val,false,val===selected));
      el.addEventListener('change',()=>{fn(el.value);redraw()});
      controls.append(field(name,el));
    };
    select('Explore',[['down','Affected work'],['up','Sources & prerequisites'],['path','Find path']],direction,value=>{
      state.direction=value;state.dest=null;state.focus=origin.id;
    });
    if(direction==='path'){
      const options=[...data.nodes.values()].filter(n=>n.kind!=='project'&&n!==origin)
        .map(n=>[n.id,n.label+' · '+n.project+' / '+(n.card?.tag||n.kind)]);
      select('Path to',[['','Choose another item'],...options],state.dest,value=>{state.dest=value;state.focus=value||origin.id});
    }else select('Depth',[[1,'Direct only'],[2,'2 steps'],[3,'3 steps'],[5,'5 steps'],[10,'10 steps'],[Infinity,'All steps']],state.depth,v=>state.depth=Number(v));
    const affected=ids.slice(1).map(id=>data.nodes.get(id)),all=affected.map(n=>n.card).filter(Boolean);
    const owners=[...new Set(all.map(c=>c.assignee).filter(Boolean))];
    const stale=all.filter(c=>c.reviewStale).length;
    const summary=direction==='path'?(!state.dest?'Choose a destination to see the shortest connection.':ids.length?
      (ids.length-1)+' steps · Shortest path':'No path between these items.'):
      !affected.length?'No connections in this direction. Try another direction or depth.':
      [affected.length+' linked items',stale&&stale+' to review again',owners.length&&'Owners · '+owners.join(', ')].filter(Boolean).join(' · ');
    info.setAttribute('role','status');
    info.append(h('strong','',summary),h('p','ws-hint',direction==='path'?'Paths can follow either direction.':'Only Blocks affects scheduling. Review the links before changing work.'));
    function row(id){
      const n=data.nodes.get(id),step=steps.get(id),c=n.card;
      const prev=data.nodes.get(step.previous),e=step.edge;
      const why=prev?prev.label+' → '+labels[e.kind][e.from===prev.id?0:1]:'Starting point';
      const focus=button('',null,()=>{state.focus=id;redraw(true)},'ws-btn im-focus');
      focus.setAttribute('aria-pressed',String(id===state.focus));
      focus.append(h('span','im-level',String(step.depth)),h('span','im-name',h('small','',why),h('strong','',n.label),h('small','',describe(a,n))));
      const li=h('li','',focus);
      if(n.kind!=='outside'){
        const open=a.tool('Open '+n.label,c?'pencil':'book-open',()=>go(n));
        li.append(open);
      }
      if(c?.passage?.quote)li.append(h('blockquote','',c.passage.quote.slice(0,250)));
      return li;
    }
    const entries=ids.length?ids:[origin.id];
    let count=0;
    const more=button('Show more connections',null,append);
    function append(){
      more.remove();
      for(const id of entries.slice(count,count+60))list.append(row(id));
      count+=60;if(count<entries.length)box.append(more);
    }
    append();
    return {box,ids:entries,steps};
  }
  // Edits always operate on the actual source item and require an explicit
  // confirmation. Recheck the text after asynchronous project materialization.
  async function write(a,n,before,after){
    if(n.project!==a.project.id)throw Error('Open this project to edit its page.');
    if(before===after)throw Error('The link is no longer in this text. Open the source to check it.');
    if(n.card){
      if(a.cards.find(c=>c.id===n.card.id)?.detail!==before)throw Error('This card changed. Reopen the graph.');
      await a.patch(n.card.id,{detail:BKSecrets.scrub(after).text});
    }else{
      await a.materialize();
      const full=n.project+'/'+n.path;
      if(BengkelBrowser.store.io.get(full)!==before)throw Error('This page changed. Reopen the graph.');
      await BengkelBrowser.brain.writeNote(a.project,full,after);
      BKPassages.local(a,n.path).save(before);
      await BKPassages.recheck(a);
    }
  }
  function repair(a,n,near,refresh){
    const {h,modal,field,submit}=a,m=modal('Repair link','ws-menu');
    const sources=near.filter(({other,e})=>other.project===a.project.id&&['wiki','pin','page','parent'].includes(e.kind));
    if(!sources.length){m.d.remove();throw Error('Switch to the source project to repair this link.')}
    const source=h('select','ws-input'),destination=h('select','ws-input');
    for(const {other} of sources)source.add(new Option(other.label,other.id));
    const paths=[...new Set([...(n.choices||[]).filter(v=>v.id===a.project.id).map(v=>v.path),...BKConnected.pages(a)])];
    for(const p of paths)destination.add(new Option(p,p));
    m.body.append(h('p','',n.label),field('Source',source),field('Use page',destination),h('p','ws-hint','Replaces matching references in the selected source. Headings and display names stay intact.'));
    submit(m,'Repair link',async()=>{
      const {other,e}=sources.find(x=>x.other.id===source.value),p=destination.value;
      if(!BKConnected.pages(a).includes(p))throw Error('Choose an existing page.');
      if(e.kind==='page'||e.kind==='pin'){
        const c=other.card;
        const fields=e.kind==='pin'?{notePath:p}:{notePaths:c.notePaths.map(x=>x===n.path?p:x)};
        if(c.passage?.path===n.path)fields.passage={...c.passage,path:p};
        await a.patch(c.id,fields);
      }else{
        const text=other.card?other.card.detail:BKConnected.noteText(a,other.path);
        let next=text.replace(/\[\[([^\]|#\n]+)([^\]\n]*)\]\]/g,(whole,address,suffix)=>
          BKLinks.clean(address)===BKLinks.clean(n.path)?'[['+p.slice(0,-3)+suffix+']]':whole);
        if(e.kind==='parent')next=next.replace(/^(parent:[ \t]*)(.*)$/mi,(_,key)=>key+JSON.stringify(p));
        await write(a,other,text,next);
      }
      m.close();refresh(p);a.toast('Link repaired.');
    });
    m.show(destination);
  }
  function mentions(a,n,near){
    if(n.project!==a.project.id||n.kind!=='note')return;
    const known=new Set(near.filter(x=>x.e.kind==='wiki'&&!x.out).map(x=>x.other.path));
    const {h,button}=a,m=a.modal('Unlinked mentions','ws-menu');
    const content=BKConnected.noteText(a,n.path)||'';
    const titles=[n.label,/^#[ \t]+(.+)$/m.exec(content)?.[1],...BKLinks.aliases(content)].filter(s=>s&&s.length>2);
    let count=0;
    for(const path of BKConnected.pages(a)){
      if(path===n.path||known.has(path)||path==='log.md')continue;
      const text=BKConnected.noteText(a,path);
      // Keep front matter, links, code and URLs intact.
      const masked=text.replace(/^---\r?\n[\s\S]*?\n---(?:\r?\n|$)|~~~[\s\S]*?~~~|\x60\x60\x60[\s\S]*?\x60\x60\x60|\x60[^\x60\n]*\x60|\[\[[^\n]*?\]\]|https?:\/\/\S+|^# .+$/gm,s=>' '.repeat(s.length));
      const lower=masked.toLowerCase();
      const name=titles.find(t=>lower.includes(t.toLowerCase()));
      if(!name)continue;
      const i=lower.indexOf(name.toLowerCase()),label=text.slice(i,i+name.length);
      const snippet=text.slice(Math.max(i-42,0),i+name.length+42);
      const link=button('Link mention','link-2',async()=>{
        link.disabled=true;
        try{
          const next=text.slice(0,i)+'[['+n.path.slice(0,-3)+'|'+label+']]'+text.slice(i+name.length);
          await write(a,{project:a.project.id,path},text,next);m.close();a.drawAlternate();a.toast('Mention linked.');
        }finally{link.disabled=false}
      },'ws-btn outline');
      m.body.append(h('div','co-event',h('strong','',path),h('p','ws-hint',snippet),link));count++;
    }
    if(!count)m.body.append(h('p','ws-hint','No new mentions of this page in the project.'));
    m.show();
  }
  return {walk,path,trace,repair,mentions};
})();
