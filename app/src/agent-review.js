'use strict';
// A connected assistant can offer drafts. Only the owner can commit a draft
// using the active screen and its normal guarded workspace writes.
window.BKAgentReview=(()=>{
  const W=BKWorkspace, screens=new WeakMap();
  let reviewing=false;
  function register(node,screen){
    node.dataset.agentReview='';
    screens.set(node,screen);
    if(window.BKConnections?.active)queueMicrotask(()=>window.dispatchEvent(new Event('bengkel-link')));
  }
  function active(){
    const node=document.querySelector('[data-agent-review]');
    return node&&!node.closest('[hidden]')?screens.get(node):null;
  }
  function setup(node,a,review){
    register(node,{a,review,target:{kind:'setup'}});
  }
  function bench(node,a,id,organiser){
    register(node,{a,organiser,target:id?{kind:'business',id}:null});
  }
  function requireActive(screen){
    if(screen!==active())throw Error('Reopen this suggestion on the original workbench.');
  }
  function changes(screen,data,done){
    const {actions}=data;
    if(!Array.isArray(actions)||!actions.length||actions.length>8||
      actions.some(t=>!t||t.type==='memory'||Object.hasOwn(t,'recordId')))throw Error('Check the suggested actions.');
    const a=screen.organiser(),apply=a.apply;
    a.apply=(...args)=>{requireActive(screen);return apply(...args)};
    // Item IDs and field names may be referenced. The organiser resolves any
    // exact contact match locally and shows existing values before an update.
    const scope=a.items.map(({id,type,data})=>type==='crm'?
      {id,type,stages:data.stages,fields:(data.fields||[]).map(f=>f.label)}:{id,type});
    return BKBenchAI.open(a,'',{actions,scope,done});
  }
  function text(value,max){
    if(typeof value!=='string'||value.length>max)throw Error('Check the suggested text.');
    const clean=BKMemoryCore.clean(value.replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f\u200b\u202a-\u202e\u2066-\u2069\ufeff]/g,''));
    if(!clean||clean.length>max)throw Error('Fill in each field before saving.');
    return clean;
  }
  function edit(screen,owner,data,note,done){
    const {a}=screen,{h,button,field}=a;
    const labels=note?{text:'Business note'}:BKMemoryCore.fields;
    const keys=Object.keys(data),max=note?500:240;
    if(!keys.length||keys.some(key=>!Object.hasOwn(labels,key)))throw Error('Check the suggested fields.');
    const state=note&&W.memory(owner.id);
    if(note&&!state.enabled)throw Error('Memory is paused.');
    const controls=keys.map(key=>{
      const input=h('textarea','ws-input');
      input.value=text(data[key],max);input.maxLength=max;input.rows=note?4:2;
      return [key,input];
    });
    const m=a.modal(note?'Review memory note':'Review profile changes','bs-dialog');
    m.body.append(h('p','ws-hint','Connected assistant · '+owner.name));
    for(const [key,input] of controls){
      m.body.append(field(labels[key],input));
      if(!note)m.body.append(h('p','ws-hint','Current · '+(owner.profile[key]||'Empty')));
    }
    let applied=false;
    m.footer.append(button('Cancel',null,m.close));
    a.submit(m,note?'Save note':'Save profile',async()=>{
      requireActive(screen);
      const fields=Object.fromEntries(controls.map(([key,input])=>[key,text(input.value,max)]));
      m.d.inert=true;
      try{
        if(note)await W.saveMemory(owner.id,BKMemoryCore.addNote(state,fields.text,'Connected assistant'),state);
        else await W.updateBusiness(owner.id,{name:owner.name,profile:{...owner.profile,...fields}},owner);
        applied=true;
        if(screen===active())a.refreshBusiness();
        m.close();
        a.toast(note?'Business note saved.':'Business profile saved.');
      }finally{m.d.inert=false}
    });
    m.d.addEventListener('cancel',e=>{if(m.d.inert){e.preventDefault();e.stopImmediatePropagation()}},true);
    m.d.addEventListener('close',()=>done(applied?'applied':'dismissed'),{once:true});
    m.show(controls[0][1]);
    return m.d;
  }
  function open(kind,data,done){
    const screen=active();
    if(!screen?.target||reviewing||document.querySelector('dialog[open]'))return false;
    reviewing=true;
    let finished=false;
    function finish(status){
      if(finished)return;
      finished=true;reviewing=false;
      if(kind==='workbench'&&status==='applied')done(status,active()?.target?.id);
      else done(status);
    }
    try{
      if(!data||typeof data!=='object'||Array.isArray(data))throw Error('Check the suggested changes.');
      if(screen.target.kind==='setup'&&kind==='workbench')screen.review(data,finish);
      else{
        const {id}=screen.target;
        const owner=id&&W.business(id);
        if(!owner||owner.id!==id)throw Error('Open the original business first.');
        if(kind==='changes')changes(screen,data,finish);
        else if(kind==='profile'||kind==='note')edit(screen,owner,data,kind==='note',finish);
        else throw Error('Unsupported suggestion.');
      }
    }catch(e){
      screen.a.toast(e.message,true);
      finish('invalid');
    }
    return true;
  }
  return {setup,bench,open,current:()=>active()?.target||null,context:()=>active()?.a||null};
})();
