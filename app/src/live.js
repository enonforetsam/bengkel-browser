'use strict';
// A temporary two-person board. No signaling service, camera, account or auto-save.
// The host owns the ordered list. Only title + stage cross the data channel.
window.BKLive=(()=>{
  const names={idea:'Idea',upcoming:'To do',running:'Doing',built:'Done'};
  const clean=v=>typeof v==='string'?window.BKSecrets.scrub(v.slice(0,200)).text.replace(/[\u0000-\u001f\u202a-\u202e\u2066-\u2069]/g,' ').trim().slice(0,200):'';
  const valid=ok=>{if(!ok)throw Error('Invalid session data. Check the full code with your partner.')};
  const stage=v=>typeof v==='string'&&Object.hasOwn(names,v);
  // Network addresses are sensitive. Share codes privately and only for this call.
  function encode(desc){
    const s=desc.sdp;
    valid(s.length<=15000);
    return '1.'+btoa(s).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
  }
  function decode(raw,type){
    const s=raw.trim();
    valid(s.length<=20002&&/^1\.[A-Za-z0-9_-]+$/.test(s));
    let sdp;
    try{sdp=atob(s.slice(2).replace(/-/g,'+').replace(/_/g,'/'))}catch{valid(false)}
    const media=sdp.match(/^m=.+/gm)||[];
    valid(sdp.startsWith('v=0')&&media.length===1&&media[0].startsWith('m=application ')&&sdp.includes('webrtc-datachannel'));
    return {sdp,type};
  }
  function open(api,invite){
    if(!window.RTCPeerConnection)throw Error('This browser does not support peer sessions. Try a snapshot instead.');
    const {h,button,field,input}=api;
    const m=api.modal(invite?'Join a live session':'Live session','lv-dialog');
    const host=!invite;
    const network=h('input');network.type='checkbox';
    const status=h('p','ws-hint');status.setAttribute('role','status');
    const info=h('p','ws-hint','For two people on the same network. Both browsers must stay open. Exchange codes privately with someone you trust. Connection details can reveal network addresses.');
    const setting=h('label','fn-check',network,'Try other networks with Cloudflare STUN. This shares your IP with Cloudflare. Some networks block direct connections.');
    const original=[],rows=[];
    let pc,channel,active=false,ended=false,timeout;
    const controls=h('div','lv-controls');
    const say=msg=>{status.textContent=msg};
    const close=()=>{
      clearTimeout(timeout);ended=true;channel?.close();pc?.close();
    };
    m.d.addEventListener('close',close,{once:true});
    function disconnect(){
      if(ended)return;
      close();say('Session ended. '+(active?'You can still save this copy.':'Close and try again or use a snapshot.'));
      if(active)draw();
    }
    function send(data){
      if(ended||channel?.readyState!=='open'||channel.bufferedAmount>500000){disconnect();return}
      channel.send(JSON.stringify(data));
    }
    function apply(change){
      const i=change.add?rows.length:change.index;
      valid(Number.isInteger(i)&&i>=0&&i<=rows.length&&i<40&&stage(change.status));
      const title=clean(change.title);valid(title);
      rows[i]={title,status:change.status};
      draw();send({rows});
    }
    function update(change){
      if(host)apply(change);else send(change);
    }
    function draw(){
      // Preserve a draft when a remote change arrives during local typing.
      const focus=document.activeElement;
      const typing=controls.contains(focus)&&focus.tagName==='INPUT';
      const key=typing?focus.dataset.key:null;
      const dirty=typing&&focus.value!==focus.defaultValue;
      const draft=dirty?focus.value:'';
      const start=typing?focus.selectionStart:null;
      const end=typing?focus.selectionEnd:null;
      controls.replaceChildren();
      for(const [index,row] of rows.entries()){
        const select=h('select','ws-input');select.setAttribute('aria-label','Stage for '+row.title);
        for(const [key,val] of Object.entries(names))select.add(new Option(val,key,false,row.status===key));
        select.disabled=ended;
        const title=input(row.title,'Card title',200);
        title.dataset.key=String(index);title.defaultValue=row.title;
        title.disabled=ended;title.setAttribute('aria-label','Shared title '+(index+1));
        const sendChange=()=>{
          const next=clean(title.value);
          if(!next){title.value=row.title;return}
          update({index,title:next,status:select.value});
        };
        title.onchange=sendChange;select.onchange=sendChange;
        controls.append(h('div','lv-card',title,select));
      }
      if(!ended&&rows.length<40){
        const value=input('','New shared card',200);
        value.dataset.key='new';
        const add=button('Add','plus',()=>{
          const title=clean(value.value);if(!title)return;
          value.value='';update({add:true,title,status:'upcoming'});
        },'ws-btn outline');
        value.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing)add.click()};
        controls.append(h('div','lv-card',value,add));
      }
      if(typing&&!ended){
        const input=Array.from(controls.querySelectorAll('input')).find(t=>t.dataset.key===key);
        if(input){
          if(dirty)input.value=draft;
          input.focus({preventScroll:true});input.setSelectionRange(start,end);
        }
      }
    }
    function start(){
      if(active||ended)return;
      active=true;clearTimeout(timeout);
      say('Connected · '+(host?'Hosting':'Guest')+' · Changes appear for both of you.');
      m.body.replaceChildren(status,h('p','ws-hint','Edit a title or stage, or add a card. Edits are shared when you leave the field. The latest change wins. Save before closing to keep changes.'),controls);
      m.footer.replaceChildren(button('Leave session',null,m.close));
      api.submit(m,host?'Apply to project':'Save as new project',async()=>{
        const snapshot=rows.slice();valid(snapshot.length);
        const changes=snapshot.filter((r,i)=>!original[i]||r.title!==clean(original[i].title)||r.status!==original[i].status);
        if(host&&changes.length){
          const check=api.modal('Review session changes','lv-dialog');
          check.body.append(h('p','ws-hint','Only these changes will be saved to your project. Any later edits in the session are excluded.'));
          for(const r of changes)check.body.append(h('p','fn-source',r.title+' · '+names[r.status]));
          check.footer.append(button('Cancel',null,check.close));
          const confirmed=await new Promise(resolve=>{
            check.footer.append(button('Save changes',null,()=>{resolve(true);check.close()},'ws-btn main'));
            check.d.addEventListener('close',()=>resolve(false),{once:true});check.show();
          });
          if(!confirmed)return;
        }
        if(host){
          const cards=api.cards.map(card=>{
            const i=original.findIndex(c=>c.id===card.id);
            if(i===-1)return card;
            const next=snapshot[i];
            if(next.status===card.status&&next.title===clean(card.title))return card;
            return {...api.stage(card,next.status),title:next.title===clean(card.title)?card.title:next.title};
          });
          for(const item of snapshot.slice(original.length)){
            const at=new Date().toISOString();
            cards.push({id:crypto.randomUUID(),project:api.project.id,title:item.title,status:item.status,tag:'Live session',
              detail:'',createdAt:at,events:[{at,text:'Added in a live session.'}]});
          }
          await api.commit({cards,canvas:api.canvas});
        }else await api.create({name:'Live session',cards:snapshot});
        close();m.close();api.toast('Session saved in this workspace.');
      });
      draw();
    }
    function attach(dc){
      if(channel||dc.label!=='bengkel-v1'){dc.close();return}
      channel=dc;
      dc.onclose=dc.onerror=disconnect;
      dc.onopen=()=>{if(host){start();send({rows})}else say('Connected. Opening the shared cards…')};
      dc.onmessage=e=>{
        try{
          valid(typeof e.data==='string'&&e.data.length<=20000);
          const msg=JSON.parse(e.data);
          if(host)apply(msg);
          else{
            valid(Array.isArray(msg.rows)&&msg.rows.length>=1&&msg.rows.length<=40);
            const next=msg.rows.map(c=>{
              const title=clean(c.title);valid(stage(c.status)&&title);
              return {title,status:c.status};
            });
            rows.splice(0,rows.length,...next);
            if(active)draw();else start();
          }
        }catch{disconnect()}
      };
    }
    function offerField(label,code){
      const box=h('textarea','ws-input');box.value=code;box.readOnly=true;box.rows=2;
      const copy=button('Copy '+label.toLowerCase(),'copy',async()=>{
        try{await navigator.clipboard.writeText(code);say('Copied. Send privately to your partner.')}
        catch{box.focus();box.select();say('Copy the selected text manually.')}
      },'ws-btn outline');
      m.body.append(field(label,box),copy);
    }
    async function setup(){
      const remote=host?null:decode(invite,'offer');
      pc=new RTCPeerConnection({iceServers:network.checked?[{urls:'stun:stun.cloudflare.com:3478'}]:[]});
      pc.onconnectionstatechange=()=>{if(['closed','failed'].includes(pc.connectionState))disconnect()};
      say('Preparing a direct connection…');
      if(host)attach(pc.createDataChannel('bengkel-v1'));
      else{pc.ondatachannel=e=>attach(e.channel);await pc.setRemoteDescription(remote)}
      await pc.setLocalDescription(host?await pc.createOffer():await pc.createAnswer());
      if(pc.iceGatheringState!=='complete')await new Promise(resolve=>{
        const id=setTimeout(resolve,6000);
        pc.onicegatheringstatechange=()=>{if(pc.iceGatheringState==='complete'){clearTimeout(id);resolve()}};
      });
      if(ended||!m.d.open)return;
      const local=encode(pc.localDescription);
      m.body.replaceChildren(status);m.footer.replaceChildren();
      say('Keep this window open until your partner connects.');
      if(host){
        offerField('Invitation',location.origin+location.pathname+'#/live/'+local);
        const answer=h('textarea','ws-input');answer.rows=2;answer.maxLength=20002;
        m.body.append(field('Reply code',answer));
        api.submit(m,'Connect',async()=>{
          const remote=decode(answer.value,'answer');
          await pc.setRemoteDescription(remote);
          if(!active){m.footer.replaceChildren();say('Connecting…');timeout=setTimeout(disconnect,30000)}
        });
      }else{
        offerField('Reply code',local);
        m.body.append(h('p','ws-hint','Send this reply to the host. They paste it into Bengkel and choose Connect.'));
      }
    }
    const picks=[];
    m.body.append(info,setting,status);
    if(host){
      m.body.append(h('p','ws-hint','Choose up to 40 cards. Your partner can read and edit only these titles and stages. Review the exact text below for anything private.'));
      for(const c of api.cards){
        const title=clean(c.title);if(!title)continue;
        const tick=h('input');tick.type='checkbox';tick.checked=api.selected.includes(c.id);
        picks.push({c,tick,title});
        m.body.append(h('label','fn-check',tick,title+' · '+names[c.status]));
      }
    }else m.body.append(h('p','ws-hint','Only cards in the session are exchanged. Your existing projects stay private. Join only if you trust the host.'));
    api.submit(m,host?'Create invitation':'Create reply',async()=>{
      if(host){
        const keep=picks.filter(r=>r.tick.checked);
        if(!keep.length||keep.length>40)throw Error('Choose 1 to 40 cards first.');
        for(const {c,title} of keep){original.push(c);rows.push({title,status:c.status})}
      }
      try{await setup()}catch(error){close();m.footer.replaceChildren();throw error}
    });
    m.show();
  }
  return {open};
})();
