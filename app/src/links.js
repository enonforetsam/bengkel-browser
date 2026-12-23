'use strict';
// Build once per view refresh. A bare title never searches another project's
// private pages. Explicit project/path links only resolve in the visible set.
window.BKLinks=(()=>{
  const clean=s=>String(s||'').split(/[|#]/,1)[0].trim().normalize('NFC').toLowerCase().replace(/\.md$/i,'');
  const slug=s=>clean(s).replace(/[^\p{L}\p{N}\p{M}]+/gu,'-').replace(/^-|-$/g,'');
  function aliases(text){
    const fm=/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/.exec(text)?.[1]||'';
    const items=[];
    let reading=false;
    for(const line of fm.split(/\r?\n/)){
      const key=/^aliases?:[ \t]*(.*)$/i.exec(line);
      if(key)reading=true;
      else if(!reading||!/^\s*-\s+/.test(line)){reading=false;continue}
      const raw=key?key[1]:line.replace(/^\s*-\s+/,'');
      for(const field of raw.replace(/^\[|\]$/g,'').split(',')){
        const s=field.trim().replace(/^['"]|['"]$/g,'');
        if(s)items.push(s);
      }
    }
    return items;
  }
  function catalog(a,knownFiles){
    const projects=a.sample||!a.projects?[a.project]:a.projects(),io=BKConnected.io(a);
    const files=knownFiles||new Map(projects.map(p=>[p.id,[]]));
    if(!knownFiles)for(const full of io.list()){
      const cut=full.indexOf('/'),id=full.slice(0,cut);
      if(cut>0&&files.has(id)&&BKBrain.safeRel(full)&&/\.md$/i.test(full)&&!full.includes('/.'))files.get(id).push(full.slice(cut+1));
    }
    const catalogs=new Map(),ids=new Map(projects.map(p=>[p.id.toLowerCase(),p]));
    function lookup(project,key){
      if(!project)return null;
      const {id,name}=project;
      if(!catalogs.has(id)){
        const exact=new Map(),titles=new Map();
        function add(map,k,item){
          if(!k)return;
          if(!map.has(k))map.set(k,new Set());
          map.get(k).add(item);
        }
        for(const path of files.get(id)||[]){
          const file=path.split('/').at(-1),text=io.get(id+'/'+path)||'';
          const title=/^#\s+([^\n]+)/m.exec(text)?.[1]?.trim().slice(0,150);
          const entry={id,path,label:name+' / '+path.replace(/\.md$/i,'')};
          add(exact,clean(path),entry);
          for(const alt of [file,title,...aliases(text)])add(titles,slug(alt),entry);
        }
        catalogs.set(id,{exact,titles});
      }
      const {exact,titles}=catalogs.get(id);
      const group=exact.get(key)||(!key.includes('/')&&titles.get(slug(key)));
      if(!group)return null;
      return group.size===1?[...group][0]:{choices:[...group]};
    }
    return (origin,target,localOnly=false)=>{
      const k=clean(target),slash=k.indexOf('/');
      if(!k)return null;
      const local=lookup(ids.get(origin.toLowerCase()),k);
      if(local||slash<=0||localOnly)return local;
      return lookup(ids.get(k.slice(0,slash)),k.slice(slash+1));
    };
  }
  return {catalog,resolve:(id,target,a)=>catalog(a)(id,target),clean,aliases};
})();
