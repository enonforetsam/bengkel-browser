'use strict';
// One card ID per item. A canvas pin is a placement, never a second task.
window.BKConnected=(()=>{
  const list=v=>Array.isArray(v)?v:[];
  const unique=xs=>[...new Set(xs.filter(Boolean))];
  const paths=c=>unique([c?.notePath,...list(c?.notePaths)]).filter(x=>typeof x==='string');
  const typed={blocks:['Blocks','Depends on'],supports:['Supports','Supported by'],contradicts:['Contradicts','Contradicted by'],references:['References','Referenced by']};
  const rel=(a,path)=>path?.startsWith(a.project.id+'/')?path.slice(a.project.id.length+1):path;
  function io(a){
    const store=BengkelBrowser.store.io;
    if(a.sample?.files&&store.get(a.project.id+'/'+BKBrain.META)==null)
      return {list:()=>[...a.sample.files.keys()],get:k=>a.sample.files.get(k)};
    return store;
  }
  function pages(a){
    const prefix=a.project.id+'/';
    return io(a).list().filter(p=>p.startsWith(prefix)&&BKBrain.safeRel(p)&&/\.md$/i.test(p)&&!p.includes('/.'))
      .map(p=>p.slice(prefix.length)).sort();
  }
  function noteText(a,path){
    path=rel(a,path);
    if(!path||!BKBrain.safeRel(path)||!/\.md$/i.test(path)||path.split('/').some(s=>s.startsWith('.')))return null;
    return io(a).get(a.project.id+'/'+path)??null;
  }
  const noteLabel=p=>p.replace(/\.md$/i,'').replace(/[-_]+/g,' ');
  function requirePage(a,path){
    const key=rel(a,path);
    if(!pages(a).includes(key))throw Error('Page unavailable. Check the wiki first.');
    return key;
  }
  function pagePicker(a,title,apply,id){
    const m=a.modal(title,'ws-menu'),box=a.h('div','ws-list');
    for(const path of pages(a)){
      const linked=paths(a.cards.find(c=>c.id===id)).includes(path);
      const row=a.button(noteLabel(path),linked?'check':'file-text',async()=>{await apply(path);m.close()});
      row.disabled=linked;box.append(row);
    }
    if(!box.childElementCount)box.append(a.h('p','ws-hint','Save a wiki page first.'));
    m.body.append(box);m.show();
  }
  async function linkNote(a,path,id){
    const key=requirePage(a,path),card=a.cards.find(c=>c.id===id);
    if(!card)throw Error('Choose a card in this project.');
    if(!paths(card).includes(key))await a.patch(id,{notePaths:unique([...list(card.notePaths),key])});
    a.toast('Linked to '+noteLabel(key)+'.');
  }
  // Wiki edits can run with a hidden canvas. Use persisted world coordinates,
  // including pins and the board, instead of the zero-sized hidden viewport.
  function placement(a,path,source){
    const boxes=a.cards.filter(c=>(c.status==='idea'||c.canvasPin)&&Number.isFinite(c.x)&&Number.isFinite(c.y));
    const near=boxes.find(c=>source?c.id===source:paths(c).includes(path));
    const origin=near||a.center();
    const occupied=boxes.map(c=>({x:c.x,y:c.y,w:c.canvasWidth||(c.notePath?310:250),h:c.canvasHeight||(c.notePath?210:160)}));
    if(a.canvas.board)occupied.push({...a.canvas.board,w:1050,h:750});
    for(let row=0;row<occupied.length+5;row++){
      for(const offset of (near?[1,-1,0,2,-2]:[0,1,-1,2,-2])){
        const x=Math.round(origin.x+offset*355),y=Math.round(origin.y-row*256);
        if(occupied.every(b=>x+330<b.x||x>b.x+b.w+20||y+230<b.y||y>b.y+b.h+20))return {x,y};
      }
    }
    return {x:origin.x,y:Math.min(origin.y,...boxes.map(c=>c.y))-256};
  }
  async function pinNote(a,path){
    if(!path)return pagePicker(a,'Pin a wiki page',p=>pinNote(a,p));
    const key=requirePage(a,path);
    let card=a.cards.find(c=>c.notePath===key);
    if(!card)[card]=await a.addCards([{title:noteLabel(key).slice(0,200),notePath:key,canvasPin:true,...placement(a,key),tag:'Wiki',status:'idea',color:'mint'}]);
    await a.locate(card.id);
    return card;
  }
  async function taskFromNote(a,path,text,start){
    const key=requirePage(a,path);
    const quote=BKSecrets.scrub(String(text||'')).text.trim();
    const title=quote.replace(/\s+/g,' ').slice(0,200)||noteLabel(key);
    const passage=quote?BKPassages.passage(a,key,quote,start):null;
    const id=crypto.randomUUID();
    const [result]=await a.addCards([{id,title,passage,notePaths:[key],status:'upcoming',canvasPin:true,...placement(a,key)}]);
    a.toast('Task added to Board and Canvas.');return result;
  }
  // Integrate dependencies made in the editor with explicit arrows.
  function prepare(before,next){
    const previous=new Map(before.cards.map(c=>[c.id,c]));
    let cards=next.cards;
    const byId=new Map(cards.map(c=>[c.id,c]));
    const links=list(next.canvas.links).filter(l=>{
      if(!byId.has(l.from)||!byId.has(l.to)||l.from===l.to)return false;
      return l.kind!=='blocks'||list(byId.get(l.to).dependsOn).includes(l.from);
    });
    const conflicts=new Map();
    for(const l of links)if(l.kind==='contradicts'){
      for(const [first,other] of [[l.from,l.to],[l.to,l.from]]){
        if(!conflicts.has(first))conflicts.set(first,[]);
        conflicts.get(first).push(other);
      }
    }
    cards=cards.map(c=>{
      const prev=previous.get(c.id);
      if(prev?.status==='idea'&&c.status!=='idea')c={...c,canvasPin:true};
      const disputedBy=conflicts.get(c.id)||[];
      if(JSON.stringify(list(c.disputedBy))!==JSON.stringify(disputedBy))c={...c,disputedBy};
      return c;
    });
    return {cards,canvas:{...next.canvas,links}};
  }
  function wouldLoop(cards,from,to){
    const index=new Map(cards.map(c=>[c.id,c])),seen=new Set(),todo=[from];
    while(todo.length){
      const k=todo.pop();
      if(k===to)return true;
      if(seen.has(k))continue;
      seen.add(k);todo.push(...list(index.get(k)?.dependsOn));
    }
    return false;
  }
  async function update(a,from,to,kind,remove=false){
    const src=a.cards.find(c=>c.id===from),dst=a.cards.find(c=>c.id===to);
    if(!src||!dst||src===dst||!Object.hasOwn(typed,kind))throw Error('Choose two different items in this project.');
    if(kind==='blocks'&&!remove&&wouldLoop(a.cards,from,to))throw Error('This would make a dependency loop. Choose another relationship.');
    const same=l=>l.from===from&&l.to===to&&(l.kind===kind||(!l.kind&&!remove));
    const links=list(a.canvas.links).filter(l=>!same(l));
    if(!remove)links.push({from,to,kind});
    const cards=a.cards.map(c=>{
      if(c!==dst||kind!=='blocks')return c;
      const deps=list(c.dependsOn).filter(id=>id!==from);
      return {...c,dependsOn:remove?deps:[...deps,from]};
    });
    await a.commit({cards,canvas:{...a.canvas,links}});
    a.toast(remove?'Relationship removed.':'Relationship saved.');
  }
  function link(a,from,to){
    const {h,field,modal}=a,m=modal('Connect cards','ws-menu');
    const choose=(value,label)=>{
      const select=h('select','ws-input');
      select.setAttribute('aria-label',label);
      a.cards.forEach(c=>select.add(new Option(c.title,c.id,false,c.id===value)));
      return select;
    };
    if(a.cards.length<2){m.close();m.d.remove();a.toast('Add a second card to connect it.');return}
    const left=choose(from,'From card'),right=choose(to||a.cards.find(c=>c.id!==from)?.id,'To card');
    const kind=h('select','ws-input');
    kind.setAttribute('aria-label','Relationship');
    for(const k of ['references','supports','blocks','depends','contradicts'])kind.add(new Option(k==='depends'?'Depends on':typed[k][0],k));
    const hint=h('p','ws-hint');
    const describe=()=>{hint.textContent=({supports:'Connect supporting work. Choose the formal evidence separately in Final checks.',blocks:'The second task will wait for the first in Today and Final checks.',depends:'The first task will wait for the second in Today and Final checks.',references:'Keep a reference without changing the schedule.',contradicts:'Both items need review. Remove this relationship after resolving the conflict.'})[kind.value]};
    kind.onchange=describe;describe();
    m.body.append(field('From card',left),field('Relationship',kind),field('To card',right),hint);
    a.submit(m,'Save relationship',async()=>{
      if(kind.value==='depends')await update(a,right.value,left.value,'blocks');
      else await update(a,left.value,right.value,kind.value);
      m.close();
    });
    m.show(kind);
  }
  function unlink(a,from,to,kind){
    const m=a.modal('Remove relationship','ws-menu');
    const say=id=>a.cards.find(c=>c.id===id)?.title||'Missing card';
    m.body.append(a.h('p','',say(from)+' → '+(typed[kind]?.[0]||'Related')+' → '+say(to)),
      a.h('p','ws-hint',kind==='blocks'?'This also removes the prerequisite.':kind==='contradicts'?'Only remove a contradiction once you have resolved it. A fresh review is still required.':'Both cards will remain.'));
    a.submit(m,'Remove relationship',async()=>{await update(a,from,to,kind,true);m.close()});m.show();
  }
  async function taskFromCard(a,c,selection){
    const [task]=await a.addCards([{title:(selection||c.title).trim().slice(0,200),id:crypto.randomUUID(),
      status:'upcoming',canvasPin:true,...placement(a,null,c.id),evidenceId:c.id,notePaths:paths(c)}]);
    a.toast('Linked task created.');return task;
  }
  function inspector(a,c,m){
    const {h,button}=a;
    const pathsHere=paths(c);
    const lines=list(a.canvas.links).filter(l=>l.from===c.id||l.to===c.id);
    const box=h('details','co-fields',h('summary','','Connections & sources'));
    // Navigation actions close the current editor only with a clean form.
    let dirty=false;
    m.body.addEventListener('input',()=>{dirty=true});
    const launch=fn=>()=>{
      if(dirty)throw Error('Save or cancel the card edits before following a connection.');
      m.close();return fn();
    };
    const actions=h('div','co-row',button('Show me why','network',launch(()=>a.graph({id:c.id})),'ws-btn outline'),
      a.showImpact&&button('Show impact','network',launch(()=>a.showImpact({id:c.id}))),
      button('Locate on canvas','focus',launch(()=>a.locate(c.id))),
      button('Connect cards','link-2',launch(()=>link(a,c.id))),
      button('Link wiki page','book-open',launch(()=>pagePicker(a,'Link wiki page',p=>linkNote(a,p,c.id),c.id))));
    if(c.status==='idea')actions.append(button('Make linked task','plus',launch(()=>taskFromCard(a,c))));
    box.append(actions);
    const source=c.passage;
    if(source?.quote&&pathsHere.includes(source.path)){
      const current=noteText(a,source.path)?.replace(/\r\n?/g,'\n');
      const offset=current?.startsWith(source.quote,source.offset)?source.offset:current?.indexOf(source.quote)??-1;
      box.append(h('strong','','Original passage'+(source.heading?' · '+source.heading:'')),
        h('blockquote','fn-source',source.quote),
        offset<0&&h('small','fn-alert','The saved text is no longer at the source.'),
        current!=null&&button('Open passage','book-open',launch(()=>BKPassages.open(a,{path:source.path,offset}))));
    }
    for(const p of pathsHere){
      const row=h('div','co-row',button(noteLabel(p),'file-text',launch(()=>a.showNote(p))));
      row.append(button(c.notePath===p?'Detach page':'Unlink page','x',launch(()=>a.patch(c.id,{notePath:c.notePath===p?null:c.notePath,notePaths:list(c.notePaths).filter(x=>x!==p),passage:c.passage?.path===p?null:c.passage}))));
      box.append(row);
    }
    for(const l of lines){
      const other=a.cards.find(k=>k.id===(l.from===c.id?l.to:l.from));
      if(other)box.append(h('div','co-row',button((typed[l.kind]?.[l.from===c.id?0:1]||'Related')+' · '+other.title,'link-2',launch(()=>a.openCard(other.id))),
        typed[l.kind]&&a.tool('Remove relationship with '+other.title,'x',launch(()=>unlink(a,l.from,l.to,l.kind)))));
    }
    m.body.append(box);
  }
  return {prepare,placement,paths,io,pages,noteText,noteLabel,linkNote,pinNote,taskFromNote,taskFromCard,link,unlink,inspector,typed};
})();
