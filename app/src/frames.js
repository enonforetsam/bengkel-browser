'use strict';
// Present from the live canvas. A guest gets a separate allowlisted snapshot,
// never the host DOM, project metadata, Wiki excerpts or attachment contents.
window.BKFrames=(()=>{
  const list=a=>Array.isArray(a)?a:[];
  const requireValue=(ok,why='Check the complete invitation or reply code.')=>{if(!ok)throw Error(why)};
  const hint=(a,s)=>a.h('p','ws-hint',s);
  const label=(a,c)=>BKBoard.columnLabel(a,c)||a.names[c.status]||'Idea';
  const indexOf=(deck,id)=>Math.max(0,deck.findIndex(f=>f.id===id));
  function order(a,scenes){
    const {h,button,tool}=a,m=a.modal('Present frames','fr-order');
    const entries=h('ol','fr-list'),status=hint(a,'');
    status.setAttribute('role','status');
    let pending=false;
    function play(id){
      if(pending)return;
      m.close();present(a,scenes,id);
    }
    function draw(){
      const frames=scenes.regions();
      entries.replaceChildren();
      frames.forEach((f,i)=>{
        async function move(delta){
          if(pending)return;
          pending=true;
          try{
            const next=frames.slice(),j=i+delta;
            [next[i],next[j]]=[next[j],next[i]];
            await a.commit({cards:a.cards,canvas:{...a.canvas,frames:next}});
            if(!m.d.open)return;
            draw();
            const row=entries.children[j];
            row.querySelector(delta<0?'[data-up]:enabled':'[data-down]:enabled')?.focus({preventScroll:true});
            row.scrollIntoView({block:'nearest'});
            status.textContent=f.title+' is now frame '+(j+1)+' of '+frames.length+'.';
          }finally{pending=false}
        }
        const up=tool('Move '+f.title+' earlier','arrow-up',()=>move(-1));
        const down=tool('Move '+f.title+' later','arrow-down',()=>move(1));
        up.disabled=!i;down.disabled=i===frames.length-1;up.dataset.up='';down.dataset.down='';
        const jump=button(f.title,'presentation',()=>play(f.id));
        jump.setAttribute('aria-label','Present from '+f.title);
        entries.append(h('li','',h('span','fr-number',i+1),jump,up,down));
      });
    }
    draw();
    m.body.append(hint(a,'Use the arrows to save a new order. Tap a frame to begin there. Cards stay where they are on the canvas.'),entries,status);
    m.footer.append(button('Guest review','share-2',()=>{m.close();review(a,scenes)}),
      button('Start presentation','presentation',()=>play(),'ws-btn main'));
    m.show();
  }

  // Both renderers use the same responsive viewport. World coordinates remain
  // in canvas units, including strokes, node geometry and detours on arrows.
  function viewport(a,bounds){
    const world=a.h('div','bki-world');
    const el=a.h('div','fr-sheet bki bki-free',world);
    const ink=document.createElementNS('http://www.w3.org/2000/svg','svg');
    ink.setAttribute('class','bki-ink');ink.setAttribute('aria-hidden','true');world.append(ink);
    function fit(){
      const w=el.clientWidth,h=el.clientHeight;
      if(!w||!h)return;
      const k=Math.min((w-12)/bounds.w,(h-12)/bounds.h,2.6);
      const x=(w-k*bounds.w)/2-k*bounds.x,y=(h-k*bounds.h)/2-k*bounds.y;
      world.style.transform='translate('+x+'px,'+y+'px) scale('+k+')';
    }
    return {el,world,ink,fit,bounds};
  }
  function drawEdge(ink,points,kind,implicit){
    if(!points.length)return;
    const line=BKIdeas.path(points,'bki-link');
    if(implicit)line.classList.add('inferred');
    ink.append(line);
    if(!kind)return;
    line.dataset.kind=kind;
    const tag=document.createElementNS(ink.namespaceURI,'text'),i=points.length===7?1:0;
    tag.setAttribute('class','bki-edge-name');tag.textContent=String(kind).slice(0,24);
    tag.setAttribute('x',(points[i][0]+points[i+1][0])/2);
    tag.setAttribute('y',(points[i][1]+points[i+1][1])/2-8);
    ink.append(tag);
  }
  function liveSlide(a,scenes,f,members){
    const edges=scenes.edges(members);
    const bends=edges.flatMap(edge=>edge.points.map(([x,y])=>({x,y:y-16,w:0,h:16})));
    const stage=viewport(a,scenes.bounds([f,...members,...bends],8));
    stage.el.setAttribute('aria-hidden','true');
    for(const edge of edges)drawEdge(stage.ink,edge.points,edge.kind,edge.implicit);
    // Clip ink to this frame rather than including neighbouring sketches.
    const sketch=document.createElementNS(stage.ink.namespaceURI,'svg');
    for(const [k,value] of Object.entries({x:f.x,y:f.y,width:f.w,height:f.h,viewBox:[f.x,f.y,f.w,f.h].join(' ')}))sketch.setAttribute(k,value);
    sketch.setAttribute('overflow','hidden');sketch.setAttribute('class','fr-sketch');
    for(const stroke of scenes.strokes())sketch.append(scenes.path(stroke));
    stage.ink.append(sketch);
    for(const b of members){
      const card=b.node.cloneNode(true);
      card.classList.remove('bki-pick','bki-origin');
      card.removeAttribute('data-idea-id');
      card.querySelectorAll('.bki-badges,.bki-quick,.bki-resize,.bki-unfold,.bki-foot>*:not(.bki-stage),.bki-embed button,audio,video').forEach(node=>node.remove());
      card.inert=true;stage.world.append(card);
    }
    return stage;
  }
  function present(a,scenes,start){
    const {h,button,tool}=a,deck=scenes.regions();
    requireValue(deck.length,'Create a frame first.');
    const m=a.modal('Storyboard','fr-present'),heading=m.d.querySelector('h2');
    const count=h('span','fr-number'),frameButton=h('select','ws-input');
    frameButton.setAttribute('aria-label','Go to frame');
    deck.forEach((f,i)=>frameButton.add(new Option((i+1)+' · '+f.title,i)));
    const prev=tool('Previous frame','chevron-left',()=>show(index-1));
    const next=tool('Next frame','chevron-right',()=>show(index+1));
    const limit=h('select','ws-input'),clock=h('output');
    limit.setAttribute('aria-label','Rehearsal length');
    for(const n of [1,2,3,5,10,15,20])limit.add(new Option(n+' min',n,false,n===2));
    let timer,end=0,index=indexOf(deck,start),stage;
    const observer=new ResizeObserver(()=>stage?.fit());
    // Keep the whole drawing visible initially. On a phone, a second scale
    // makes the labels legible and native scrolling pans in both directions.
    const magnify=tool('Zoom frame','zoom-in',()=>{
      const enlarged=magnify.getAttribute('aria-pressed')!=='true';
      magnify.setAttribute('aria-pressed',String(enlarged));
      const {bounds,el}=stage,scale=Math.min(4,Math.max(1.15,Math.min(
        m.body.clientWidth/bounds.w,m.body.clientHeight/bounds.h)*2));
      el.style.minWidth=enlarged?Math.min(16000,Math.ceil(bounds.w*scale+12))+'px':'';
      el.style.minHeight=enlarged?Math.min(16000,Math.ceil(bounds.h*scale+12))+'px':'';
      stage.fit();
    });
    heading.after(magnify);
    function tick(){
      const left=Math.ceil((end-Date.now())/1000),n=Math.abs(left);
      clock.textContent=(left<0?'+':'')+Math.floor(n/60)+':'+String(n%60).padStart(2,'0');
      clock.classList.toggle('fn-alert',left<0);
    }
    function run(){
      limit.disabled=true;toggle.textContent='Stop';timer=setInterval(tick,250);tick();
    }
    const toggle=button('Rehearse',null,()=>{
      if(timer){clearInterval(timer);timer=null;limit.disabled=false;toggle.textContent='Rehearse';return}
      end=Date.now()+Number(limit.value)*60000;run();
    },'ws-btn outline');
    function inspect(items){
      const pause=timer?Date.now():0;
      if(pause)clearInterval(timer);
      const detail=a.modal('In this frame','fr-details');
      const byId=new Map(a.cards.map(c=>[c.id,c]));
      function card(c){
        detail.body.replaceChildren(h('h3','',c.title),
          hint(a,[label(a,c),c.assignee,BKExtras.dateLabel(c.due)].filter(Boolean).join(' · ')));
        if(c.detail)detail.body.append(h('p','fr-copy',c.detail));
        if(c.notePath)detail.body.append(h('p','fr-copy',BKConnected.noteText(a,c.notePath)||'Page unavailable.'));
        for(const step of list(c.checklist))detail.body.append(hint(a,(step.done?'✓ ':'○ ')+step.text));
        const waiting=BKFinish.waiting(c,byId);
        if(waiting)detail.body.append(hint(a,waiting));
        for(const id of list(c.dependsOn)){
          const dependency=byId.get(id);
          if(dependency)detail.body.append(button('Open '+dependency.title,'arrow-right',()=>card(dependency),'ws-btn outline'));
        }
        detail.body.scrollTop=0;
      }
      function listCards(){
        detail.body.replaceChildren(hint(a,pause?'Rehearsal paused. Return to resume.':'Inspect a card or its prerequisites.'));
        for(const b of items){
          const c=b.card;
          const row=h('div','fr-entry',button(c.title,'arrow-right',()=>card(c)),hint(a,label(a,c)));
          detail.body.append(row);
        }
      }
      listCards();
      detail.footer.append(button('All cards','layers',listCards),button('Back to frame','arrow-left',detail.close,'ws-btn main'));
      detail.d.addEventListener('close',()=>{
        if(pause&&m.d.open){end+=Date.now()-pause;run()}
      },{once:true});
      detail.show();
    }
    const inspectBtn=button('Cards','layers',()=>inspect(scenes.members(deck[index])));
    function show(i){
      index=Math.max(0,Math.min(i,deck.length-1));
      const f=deck[index],items=scenes.members(f);
      heading.textContent=f.title;count.textContent=(index+1)+' / '+deck.length;frameButton.value=String(index);
      prev.disabled=!index;next.disabled=index===deck.length-1;
      inspectBtn.disabled=!items.length;
      magnify.setAttribute('aria-pressed','false');
      observer.disconnect();
      stage=liveSlide(a,scenes,f,items);
      m.body.replaceChildren(stage.el);m.body.scrollTo(0,0);observer.observe(stage.el);stage.fit();
    }
    frameButton.onchange=()=>show(Number(frameButton.value));
    m.footer.append(h('div','fn-timer',limit,toggle,clock),frameButton,inspectBtn,prev,count,next,
      button('End',null,m.close,'ws-btn outline'));
    m.d.onkeydown=e=>{
      if(e.target.matches('select'))return;
      if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();show(index+(e.key==='ArrowRight'?1:-1))}
    };
    m.d.addEventListener('close',()=>{clearInterval(timer);observer.disconnect()},{once:true});
    show(index);m.show();stage.fit();
  }

  // One review = one invitation and one accepted reply. A link is readable
  // by anyone who receives it, never proof of identity or a private channel.
  const prefix='#/frame/1.',code='BFR1.',limit=48000;
  const labels={idea:'Idea',upcoming:'To do',running:'Doing',built:'Done'};
  function clean(v,n){
    requireValue(typeof v==='string'&&v.length<=n);
    return BKSecrets.scrub(v.replace(/[\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069]/g,' ')).text.trim().slice(0,n);
  }
  function encode(obj){
    const bytes=new TextEncoder().encode(JSON.stringify(obj));
    requireValue(bytes.length<limit*.75,'Select fewer cards or thumbnails to shorten this link.');
    return btoa(String.fromCharCode(...bytes)).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
  }
  function decode(raw,tag){
    try{
      requireValue(raw.length<=limit&&raw.startsWith(tag));
      const text=raw.slice(tag.length);
      requireValue(/^[\w-]+$/.test(text));
      return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(Uint8Array.from(atob(text.replaceAll('-','+').replaceAll('_','/')),x=>x.charCodeAt(0))));
    }catch{throw Error('Incomplete or damaged code. Ask for a fresh copy.')}
  }
  const hash=async obj=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',
    new TextEncoder().encode(JSON.stringify(obj)))),n=>n.toString(16).padStart(2,'0')).join('');
  function request(data){
    requireValue(typeof data?.token==='string'&&/^[a-f0-9-]{36}$/.test(data.token));
    const title=clean(data.title,80);
    requireValue(title&&list(data.cards).length>=1&&data.cards.length<=20,'Choose 1 to 20 cards.');
    const cards=data.cards.map(c=>{
      const name=clean(c?.title,200);
      requireValue(name&&Object.hasOwn(labels,c.status)&&typeof c.status==='string'&&
        [c.x,c.y,c.w,c.h].every(n=>Number.isInteger(n)&&Math.abs(n)<1000000)&&
        c.w>=80&&c.h>=50&&c.w<=1600&&c.h<=1200);
      const color=['butter','lilac','melon','mint'].includes(c.color)?c.color:'butter';
      const shape=typeof c.shape==='string'&&Object.hasOwn(BKIdeas.figures,c.shape)?c.shape:'';
      const image=c.image||'';
      requireValue(typeof image==='string'&&image.length<=18000&&(!image||/^data:image\/jpeg;base64,[a-zA-Z0-9+/=]+$/.test(image)));
      return {title:name,status:c.status,color,shape,x:c.x,y:c.y,w:c.w,h:c.h,image};
    });
    const index=n=>Number.isInteger(n)&&n>=0&&n<cards.length;
    requireValue(Array.isArray(data.links)&&data.links.length<=200);
    const links=data.links.map(l=>{
      requireValue(index(l?.from)&&index(l.to)&&l.from!==l.to);
      return {from:l.from,to:l.to};
    });
    return {token:data.token,title,cards,links};
  }
  function validateReply(q,version,r){
    requireValue(r?.version===version&&r.token===q.token,'This reply does not match the active invitation.');
    requireValue(Number.isInteger(r.vote)&&r.vote>=0&&r.vote<q.cards.length,'Vote for one card.');
    requireValue(Array.isArray(r.comments)&&r.comments.length===q.cards.length);
    return {token:q.token,version,vote:r.vote,comments:r.comments.map(t=>clean(t,300))};
  }
  function address(q){
    const url=location.origin+location.pathname+prefix+encode(q);
    requireValue(url.length<=limit,'Select fewer cards or thumbnails to shorten the link.');
    return url;
  }
  async function thumbnail(src){
    requireValue(/^data:image\/(jpeg|webp|png);base64,[a-z0-9+/=]+$/i.test(src),'Only local card images can be shared.');
    const pic=new Image();pic.src=src;await pic.decode();
    const k=Math.min(1,180/pic.naturalWidth,128/pic.naturalHeight),small=document.createElement('canvas');
    small.width=Math.max(1,Math.round(pic.naturalWidth*k));small.height=Math.max(1,Math.round(pic.naturalHeight*k));
    const ctx=small.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,small.width,small.height);
    ctx.drawImage(pic,0,0,small.width,small.height);
    return small.toDataURL('image/jpeg',.65);
  }
  // Use indices, never host card IDs. Titles, geometry, internal lines and
  // explicitly selected thumbnails are the entire public data model.
  function snapshot(scenes,frame,selected,images,token){
    const ids=new Map(selected.map((b,i)=>[b.id,i]));
    return request({token,title:frame.title,cards:selected.map((b,i)=>({
      title:b.card.title,status:b.card.status,color:b.node.dataset.color,shape:b.node.dataset.shape,
      x:Math.round(b.x-frame.x),y:Math.round(b.y-frame.y),w:b.w,h:b.h,image:images[i]
    })),links:scenes.edges(selected).map(e=>({from:ids.get(e.from),to:ids.get(e.to)}))});
  }
  async function verify(a,scenes,pending){
    const stale='The frame changed. Check the selected cards and create a new invitation.';
    requireValue(a.canvas.frameReview===pending,stale);
    const q=request(pending.data),f=scenes.regions().find(r=>r.id===pending.frame);
    requireValue(f&&Array.isArray(pending.ids)&&pending.ids.length===q.cards.length,stale);
    const all=new Map(scenes.members(f).map(b=>[b.id,b]));
    const selected=pending.ids.map(id=>all.get(id));
    requireValue(selected.every(Boolean)&&new Set(pending.ids).size===selected.length,stale);
    const check=snapshot(scenes,f,selected,q.cards.map(c=>c.image),q.token);
    const media=selected.map((b,i)=>q.cards[i].image?b.card.image:'');
    requireValue(await hash([check,media])===pending.revision,stale);
    return q;
  }
  function copyBox(a,name,value){
    const {h,button}=a,box=h('textarea','ws-input');
    box.readOnly=true;box.value=value;box.setAttribute('aria-label',name);
    const status=hint(a,'');status.setAttribute('role','status');
    return h('div','fr-stack',box,h('div','fr-row',button(name,'copy',async()=>{
      try{await navigator.clipboard.writeText(value);status.textContent='Copied.'}
      catch{box.focus();box.select();status.textContent='Copy the selected text.'}
    },'ws-btn outline'),status));
  }
  function diagram(a,q){
    const {h}=a;
    const x=Math.min(...q.cards.map(c=>c.x)),y=Math.min(...q.cards.map(c=>c.y));
    const w=Math.max(...q.cards.map(c=>c.x+c.w))-x,hgt=Math.max(...q.cards.map(c=>c.y+c.h))-y;
    const stage=viewport(a,{x,y,w,h:hgt});
    stage.el.classList.add('fr-small');stage.el.setAttribute('aria-hidden','true');
    for(const l of q.links)drawEdge(stage.ink,BKIdeas.arrow(q.cards[l.from],q.cards[l.to]));
    for(const [i,c] of q.cards.entries()){
      const node=h('article','bki-note',h('div','bki-label',(i+1)+' · '+c.title));
      node.dataset.color=c.color;
      if(c.shape)node.dataset.shape=c.shape;
      if(c.image){
        const pic=h('img');pic.src=c.image;pic.alt='';
        node.dataset.object='photo';node.prepend(pic);
      }
      Object.assign(node.style,{width:c.w+'px',height:c.h+'px',left:c.x+'px',top:c.y+'px'});
      stage.world.append(node);
    }
    // Show the same compact diagram on the host and the guest.
    const observer=new ResizeObserver(stage.fit);
    observer.observe(stage.el);
    const watch=new MutationObserver(()=>{
      if(!stage.el.isConnected){observer.disconnect();watch.disconnect()}
    });
    watch.observe(document.body,{childList:true,subtree:true});
    return stage.el;
  }
  function entry(a,c,i){
    const {h}=a,row=h('div','fr-entry',h('b','',(i+1)+' · '+c.title),hint(a,labels[c.status]));
    if(c.image){
      const pic=h('img','fr-image');pic.src=c.image;pic.alt='Shared thumbnail for '+c.title;
      row.append(pic);
    }
    return row;
  }
  function describe(a,q,r){
    return q.cards.map((c,i)=>{
      const row=entry(a,c,i);
      if(r.vote===i)row.append(a.h('strong','fr-vote','Guest choice'));
      if(r.comments[i])row.append(a.h('p','fr-copy',r.comments[i]));
      return row;
    });
  }
  async function guest(raw,a){
    const {h,button,field}=a;
    const root=document.getElementById('app');
    const page=h('main','share-view fr-stack fr-guest',h('div','share-brand',h('span','bk-wordmark','Bengkel'),h('span','ws-caption','Frame review')));
    const error=h('div','ws-error');error.setAttribute('role','alert');
    root.replaceChildren(page);document.title='Frame review · Bengkel';
    try{
      const q=request(decode(raw,prefix)),version=await hash(q),edit=h('div','fr-stack'),panel=h('section','fr-stack',edit);
      const choices=[],comments=[];
      for(const [i,c] of q.cards.entries()){
        const pick=h('input');pick.type='radio';pick.name='fr-vote';
        const comment=h('textarea','ws-input');comment.maxLength=300;comment.rows=2;
        const row=entry(a,c,i);
        row.append(h('label','fn-check',pick,'Vote for '+c.title),field('Comment on '+c.title,comment));
        choices.push(pick);comments.push(comment);edit.append(row);
      }
      const send=button('Preview reply',null,()=>{
        try{
          error.textContent='';
          const r=validateReply(q,version,{version,token:q.token,vote:choices.findIndex(c=>c.checked),comments:comments.map(c=>c.value)});
          panel.replaceChildren(h('h3','','Your reply'),...describe(a,q,r),hint(a,'Send the code back to the host privately. Anyone with the code can read it. No message has been sent.'),
            copyBox(a,'Copy reply code',code+encode(r)),button('Edit reply','arrow-left',()=>panel.replaceChildren(edit)));
          panel.scrollIntoView({block:'start'});
        }catch(e){error.textContent=e.message}
      },'ws-btn main');
      edit.append(send);
      page.append(h('h1','',q.title),hint(a,'One frame only. Vote for one option and add comments to any cards. Leave private information out.'),diagram(a,q),panel);
    }catch(e){error.textContent=e.message}
    page.append(error,button('My workspace','arrow-right',()=>{location.hash='#/'}));
  }
  function review(a,scenes,frameId){
    const {h,field,button,input}=a,m=a.modal('Guest review','fr-review');
    const pending=a.canvas.frameReview,frames=scenes.regions();
    const select=h('select','ws-input');
    select.setAttribute('aria-label','Frame to review');
    frames.forEach((f,i)=>select.add(new Option(f.title,i,false,i===indexOf(frames,frameId||pending?.frame))));
    const listBox=h('div','fr-stack'),hintText=s=>hint(a,s);
    let picks=[];
    function reset(...nodes){
      m.body.replaceChildren(...nodes);m.body.scrollTop=0;
      m.footer.replaceChildren();m.error.textContent='';
    }
    function render(){
      const frame=frames[Number(select.value)];
      listBox.replaceChildren();
      picks=scenes.members(frame).map(b=>{
        const item=h('input');item.type='checkbox';item.checked=true;
        const media=h('input');media.type='checkbox';
        const row=h('div','fr-entry',h('label','fn-check',item,clean(b.card.title,200)),hintText(labels[b.card.status]));
        if(b.card.image)row.append(h('label','fn-check',media,'Include thumbnail of '+b.card.title));
        item.onchange=()=>{media.disabled=!item.checked;if(!item.checked)media.checked=false};
        listBox.append(row);return {item,media,b};
      });
      if(!picks.length)listBox.append(hintText('No cards in this frame. Move a card inside it first.'));
    }
    select.onchange=render;
    function choose(){
      reset(field('Frame to review',select),hintText('Choose up to 20 visible cards. Only their titles, stages, positions, colours, shapes, connecting lines and selected thumbnails can be shared. Wiki text, descriptions, drawings, files and other cards stay private.'),listBox);
      if(pending)m.body.prepend(hintText('A new invitation replaces the current one. Old links remain readable.'));
      a.submit(m,'Preview invitation',async()=>{
        const kept=picks.filter(p=>p.item.checked),selected=kept.map(p=>p.b);
        requireValue(kept.length>0&&kept.length<=20,'Choose 1 to 20 cards.');
        const f=frames[Number(select.value)],images=[],media=kept.map(p=>p.media.checked?p.b.card.image:'');
        for(const src of media)images.push(src?await thumbnail(src):'');
        const q=snapshot(scenes,f,selected,images,crypto.randomUUID()),url=address(q);
        const packet={frame:f.id,ids:selected.map(b=>b.id),data:q,revision:await hash([q,media])};
        reset(h('h3','',q.title),diagram(a,q),...q.cards.map((c,i)=>entry(a,c,i)),hintText('The guest sees this snapshot. Anyone with the link can read it, even after you replace it. One reply can be accepted. Send privately to one person.'));
        if(url.length>3800)m.body.append(hintText('Long link. Some chats may truncate it. Deselect thumbnails or cards for a shorter link.'));
        m.footer.append(button('Edit selection','arrow-left',choose));
        a.submit(m,'Create invitation',async()=>{
          await a.commit({cards:a.cards,canvas:{...a.canvas,frameReview:packet}});
          showPending(a.canvas.frameReview);
        });
      });
    }
    function showPending(p){
      reset(hintText('Send the link privately. Return to Guest review to paste the reply. A reply code does not verify identity.'));
      m.footer.append(button('New invitation','plus',choose));
      try{
        const q=request(p.data),raw=h('textarea','ws-input');raw.maxLength=limit;
        m.body.prepend(h('h3','',q.title),diagram(a,q));
        m.body.append(copyBox(a,'Copy invitation',address(q)),field('Reply code',raw));
        a.submit(m,'Review reply',async()=>{
          const current=await verify(a,scenes,p);
          const r=validateReply(current,await hash(current),decode(raw.value.trim(),code));
          decision(p,current,r);
        });
      }catch{m.error.textContent='This invitation is unavailable. Create a new one.'}
    }
    function decision(p,q,r){
      const voted=q.cards[r.vote],why=h('textarea','ws-input'),owner=input('','Who will do this?',60),due=h('input','ws-input');
      why.maxLength=500;due.type='date';
      const name=input(('Follow up on '+voted.title).slice(0,200),'Next step',200);
      reset(h('h3','',q.title),hintText('Check who sent this reply. Accepting saves a decision page and one linked task. The guest cannot change your project.'),
        ...describe(a,q,r),field('Decision rationale',why),field('Follow-up task',name),field('Owner',owner),field('Due date',due));
      m.footer.append(button('Back','arrow-left',()=>showPending(p)));
      a.submit(m,'Accept decision',async()=>{
        const rationale=clean(why.value,500),title=clean(name.value,200),assignee=clean(owner.value,60);
        requireValue(rationale&&title&&assignee,'Add a rationale, a follow-up task and an owner.');
        await verify(a,scenes,p);
        // A stable path also prevents replay if Undo restores a pending request.
        const path='decision-'+(BKBrain.slug(q.title)||'frame')+'-'+q.token.slice(0,12)+'.md';
        requireValue(BKConnected.noteText(a,path)==null,'This reply already has a decision page.');
        const source=p.ids[r.vote],at=new Date().toISOString();
        // Do not turn an untrusted comment into a live wiki link or embed.
        const literal=s=>s.replace(/[\[\]{}<>*_~`|\\]/g,v=>String.fromCharCode(v.charCodeAt(0)+0xfee0));
        const text=['# Decision · '+literal(q.title),'','Chosen · '+literal(voted.title),'',literal(rationale),'',
          '## Guest review','',BKBrain.stamp(at)+' · One unverified guest reply','',
          ...q.cards.map((c,i)=>'- '+(i===r.vote?'Selected · ':'Alternative · ')+literal(c.title)+(r.comments[i]?' — '+literal(r.comments[i]):'')),
          '','## Next step','',literal(title)+' · '+literal(assignee)+(due.value?' · '+due.value:''),'','{{tasks:linked}}',''].join('\n');
        const task={id:crypto.randomUUID(),title,status:'upcoming',tag:'Decision',assignee,due:due.value,
          detail:'Chosen · '+voted.title+'\n'+rationale,createdAt:at,events:[{at,text:'Accepted a frame review.'}],
          canvasPin:true,color:'mint',...BKConnected.placement(a,null,source),notePaths:[path]};
        const canvas={...a.canvas,links:[...a.canvas.links,{from:task.id,to:source,kind:'references'}]};
        delete canvas.frameReview;
        await a.commit({cards:[...a.cards,task],canvas,newNote:{path,text}});
        reset(h('h3','','Decision saved'),hintText('The Board task is pinned to Canvas and links to both the chosen card and the decision page.'),
          button('Open decision','book-open',()=>{m.close();a.showNote(path)},'ws-btn outline'),
          button('View task on Board','columns-3',()=>{m.close();a.onBoard(task.id)},'ws-btn outline'),
          button('See connections','network',()=>{m.close();a.graph({id:task.id})},'ws-btn outline'));
        m.footer.append(button('Done',null,m.close,'ws-btn main'));
      });
    }
    render();if(pending&&(!frameId||frameId===pending.frame))showPending(pending);else choose();
    m.show();
  }
  return {order,present,review,guest};
})();
