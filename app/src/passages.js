'use strict';
// Wiki sources stay project-relative. Reopening an independent backup must
// never dereference the project it was copied from.
window.BKPassages=(()=>{
  const list=v=>Array.isArray(v)?v:[];
  const text=v=>typeof v==='string'?v:'';
  const normal=v=>text(v).replace(/\r\n?/g,'\n');
  const heading=(s,at)=>[...s.slice(0,at).matchAll(/^#{1,6}\s+(.+)/gm)].at(-1)?.[1]?.trim()||'';
  function passage(a,path,quote,start){
    const raw=normal(BKConnected.noteText(a,path));
    const offset=Number.isInteger(start)&&raw.startsWith(quote,start)?start:raw.indexOf(quote);
    return {path,quote,offset,heading:heading(raw,Math.max(offset,0))};
  }
  // A transclusion is plain Markdown. Only explicit local paths can
  // contribute content. Never load an external project or render raw HTML.
  const include=/^!\[\[([^\]#|\n]{1,260}\.md)#([^\]|\n]{1,220})\]\]$/i;
  function excerpt(raw,anchor){
    const s=normal(raw);
    if(anchor.startsWith('^')){
      const rows=[...s.matchAll(/^(.+?)\s+\^([\w-]+)\s*$/gm)].filter(m=>m[2]===anchor.slice(1));
      if(rows.length===1)return {text:rows[0][1],offset:rows[0].index};
      return null;
    }
    const heads=[...s.matchAll(/^(#{1,6})[ \t]+(.+)$/gm)];
    const hits=heads.filter(m=>m[2].trim()===anchor);
    if(hits.length!==1)return null;
    const start=hits[0],end=heads.find(m=>m.index>start.index&&m[1].length<=start[1].length);
    return {offset:start.index,text:s.slice(start.index,end?.index).trim()};
  }
  function sources(a,c,map){
    const seen=new Set(),queue=[c],pages=new Map();
    while(queue.length){
      const card=queue.pop();
      if(!card||seen.has(card.id))continue;
      seen.add(card.id);
      for(const path of BKConnected.paths(card)){
        if(!pages.has(path)||card.passage?.path===path)pages.set(path,card.passage?.path===path?card.passage:null);
      }
      for(const id of [...list(card.dependsOn),card.evidenceId,card.quote?.sourceId])if(id)queue.push(map.get(id));
    }
    const data=[];
    for(const [path,ref] of pages){
      const raw=BKConnected.noteText(a,path);
      let issue=raw==null?'Page unavailable':!raw.trim()?'Empty page':path==='log.md'?'The activity log changes on every review. Cite a saved page instead':'';
      if(raw)for(const line of raw.split(/\r?\n/)){
        const hit=include.exec(line.trim());
        if(!hit)continue;
        const [,source,anchor]=hit;
        if(!pages.has(source))pages.set(source,null);
        if(!excerpt(BKConnected.noteText(a,source),anchor))issue='Embedded passage unavailable';
      }
      data.push({path,text:raw,quote:text(ref?.quote),heading:text(ref?.heading),issue});
    }
    return data;
  }
  async function snapshot(pages){
    return Promise.all(pages.map(async p=>{
      if(p.issue)throw Error(p.issue+' · '+p.path);
      if(!crypto.subtle)throw Error('Open Bengkel over HTTPS to verify Wiki evidence.');
      const bytes=new TextEncoder().encode(p.text);
      const digest=await crypto.subtle.digest('SHA-256',bytes);
      return {...p,fingerprint:[...new Uint8Array(digest)].map(n=>n.toString(16).padStart(2,'0')).join('')};
    }));
  }
  async function verify(a,pages){
    if(!pages.length||a.sample&&BengkelBrowser.store.io.get(a.project.id+'/'+BKBrain.META)==null)return;
    const expected=new Map();
    for(const page of pages){
      const full=a.project.id+'/'+page?.path;
      if(!BKBrain.safeRel(full)||!(/\.md$/i.test(full))||typeof page?.text!=='string'||
          expected.has(full)&&expected.get(full)!==page.text)
        throw Error('Check the referenced pages and review the saved versions again.');
      expected.set(full,page.text);
    }
    let same=false;
    try{same=await BengkelBrowser.store.backend.matches(expected)}catch{}
    if(!same)throw Error('A cited page changed elsewhere or is unavailable. Reload and check the latest version.');
  }
  function compare(card,pages){
    const previous=list(card.reviewPages);
    return pages.length!==previous.length||pages.some(p=>p.issue||
      !previous.some(x=>x?.path===p.path&&x.text===p.text&&x.fingerprint));
  }
  function stale(a,c,map=new Map(a.cards.map(t=>[t.id,t]))){
    return !!(c.checkedAt||c.reviewPages?.length)&&compare(c,sources(a,c,map));
  }
  // Called before registering the storage revision and before commit. Keep
  // old snapshots for comparison. An edit never rewrites a submitted receipt.
  function refresh(a,data){
    const map=new Map(data.cards.map(t=>[t.id,t]));
    let changed=false;
    const cards=data.cards.map(c=>{
      if(!c.checkedAt||!stale(a,c,map))return c;
      changed=true;
      return {...c,checkedBy:'',checkedAt:'',reviewStale:true};
    });
    if(!changed)return data;
    const canvas={...data.canvas,submittedAt:''};
    if(canvas.pack)canvas.pack={...canvas.pack,lock:false,confirmed:false};
    return {...data,cards,canvas};
  }
  async function recheck(a){
    const original={cards:a.cards,canvas:a.canvas},next=refresh(a,original);
    if(next===original)return false;
    await a.commit(next);
    return true;
  }
  function diff(a,before,after,left='Reviewed version',right='Current version'){
    const old=normal(before).split('\n'),now=normal(after).split('\n');
    let start=0,end=0;
    while(start<old.length&&old[start]===now[start])start++;
    if(start===old.length&&start===now.length)return a.h('p','ws-hint','The page text is identical.');
    while(end<Math.min(old.length,now.length)-start&&old.at(-1-end)===now.at(-1-end))end++;
    const box=(name,rows)=>a.h('div','pg-change',a.h('strong','',name),a.h('pre','',rows.slice(start,rows.length-end).join('\n')||'—'));
    return a.h('div','pg-changes',a.h('small','ws-hint','Changes from line '+(start+1)),box(left,old),box(right,now));
  }
  // The index is a disposable projection of the visible workspace. Build
  // once per surface refresh. A draft or archived card cannot enter it.
  function index(a){
    const rows=[],io=BKConnected.io(a);
    const projects=a.sample||!a.projects?[a.project]:a.projects();
    const byId=new Map([...(a.project?[[a.project.id,a.project]]:[]),...projects.map(p=>[p.id,p])]);
    const paths=new Map([...byId.keys()].map(id=>[id,[]]));
    for(const full of io.list()){
      const slash=full.indexOf('/');
      if(slash>0&&BKBrain.safeRel(full)&&/\.md$/i.test(full)&&!full.includes('/.'))
        paths.get(full.slice(0,slash))?.push(full.slice(slash+1));
    }
    for(const {id:project,name:projectName} of byId.values()){
      function add(row){
        rows.push({...row,project,projectName,titleKey:[row.title,row.path].join(' ').toLowerCase(),bodyKey:row.text.toLowerCase()});
      }
      for(const path of paths.get(project)){
        const raw=normal(io.get(project+'/'+path));
        const title=/^#[ \t]+(.+)$/m.exec(raw)?.[1]?.trim().slice(0,120)||path.replace(/\.md$/i,'');
        add({id:path,path,title,text:raw,kind:'page'});
      }
      const cards=project===a.project?.id?a.cards:a.read(project).cards;
      for(const c of cards){
        const body=[c.detail,c.summary,c.tag,c.assignee,c.attachment?.name,c.url,c.source,c.evidence,c.quote?.text,c.passage?.quote,
          ...list(c.checklist).map(item=>item?.text)].filter(x=>typeof x==='string').join('\n');
        add({id:c.id,title:c.title,text:body,kind:'card'});
      }
    }
    return rows;
  }
  function search(a,query,rows=index(a)){
    const q=query.trim().toLowerCase();
    const hits=[];
    for(const row of rows){
      const offset=q?row.bodyKey.indexOf(q):-1;
      if(offset<0&&!row.titleKey.includes(q))continue;
      const start=Math.max(0,offset-32),end=Math.max(0,offset)+Math.max(85,q.length+30);
      const snippet=(start?'…':'')+row.text.slice(start,end).replace(/\s+/g,' ').trim()+(end<row.text.length?'…':'');
      hits.push({...row,snippet,offset});
    }
    return hits;
  }
  async function open(a,hit){
    const api=!hit.project||hit.project===a.project?.id?a:await a.openProject(hit.project,true);
    if(!api)return;
    if(hit.kind==='card')return api.openCard(hit.id);
    await api.showNote(hit.path);
    const surface=document.querySelector('.wk-shell')?.parentElement;
    if(surface?.wikiPath===hit.path&&hit.offset>=0)surface.wikiReveal?.(hit.offset);
  }
  // Drafts are private to this browser. Only redacted Markdown is stored,
  // outside project exports, with an explicit recovery action.
  const prefix='bengkel.wiki.local.v1/';
  function local(a,path){
    const {store}=BengkelBrowser;
    const id=a.project.id;
    let meta;
    try{meta=JSON.parse(store.io.get(id+'/'+BKBrain.META)||'{}')}catch{}
    const scope=[store.backend.kind,store.backend.label,meta?.createdAt||'sample'];
    const key=prefix+encodeURIComponent(id)+'/'+JSON.stringify([...scope,path]);
    const read=()=>{
      try{return JSON.parse(localStorage.getItem(key)||'{}')||{}}catch{return {}}
    };
    function write(value){
      try{
        if(!value.draft&&!value.versions?.length)localStorage.removeItem(key);
        else localStorage.setItem(key,JSON.stringify(value));
        return true;
      }catch{return false}
    }
    const record=raw=>({at:new Date().toISOString(),text:BKSecrets.scrub(raw).text});
    return {
      read,
      draft(raw){return write({...read(),draft:raw==null?null:record(raw)})},
      save(before){
        const versions=[record(before),...list(read().versions)].slice(0,8);
        while(versions.length&&!write({versions}))versions.pop();
        if(!versions.length)write({});
        return !!versions.length;
      }
    };
  }
  function clearLocal(id){
    try{
      const start=id?prefix+encodeURIComponent(id)+'/':prefix;
      for(const key of Object.keys(localStorage))if(key.startsWith(start))localStorage.removeItem(key);
    }catch{}
  }
  return {passage,include,excerpt,sources,snapshot,verify,compare,stale,refresh,recheck,diff,index,search,open,local,clearLocal,forget:clearLocal};
})();
