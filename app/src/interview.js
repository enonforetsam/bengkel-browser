'use strict';
// The draft lives in this browser only. A confirmed business gets its own copy
// of the notes in its private profile, independently of the setup draft.
window.BKInterview=(()=>{
  const draftKey='bengkel.interview.v1',local=BKInterviewLocal;
  const topics={offer:['What you sell','tag'],customers:['Your customers','users'],
    channels:['Where orders come from','message-square'],goal:['What needs attention','list-checks'],
    workflow:['Your process','workflow']};
  const hints={offer:'Products or services',customers:'Who usually buys from you',
    channels:'How people reach you',goal:'The problem to solve first',workflow:'From the first enquiry to delivery'};
  const safe=(s,n)=>BKSecrets.scrub(String(s??'')).text.slice(0,n).replace(/[\ud800-\udbff]$/,'');
  const plain=(s,n)=>safe(s,n).replace(/\s+/g,' ').trim();
  const excerpt=s=>safe(s,4500).replace(/https?:\/\/[^\s]+/gi,'').trim();
  function website(value){
    const raw=value.trim();
    if(!raw)return '';
    let u;
    try{u=new URL(/^[a-z]+:/i.test(raw)?raw:'https://'+raw)}catch{}
    if(!u||u.protocol!=='https:'||u.port||!u.hostname.includes('.')||u.username||u.password||/[?#\\]/.test(raw)||
        u.search||u.hash||/\s/.test(raw)||u.href.length>400||safe(u.href,400)!==u.href)
      throw Error('Use a public HTTPS website without a login, query or fragment.');
    return u.href;
  }
  const empty=()=>({name:'',website:'',websiteText:'',showText:false,steps:[],at:-1});
  function read(key=draftKey){
    try{
      const d=JSON.parse(localStorage.getItem(key));
      if(!d||typeof d.name!=='string'||typeof d.website!=='string'||typeof d.websiteText!=='string'||
        !Array.isArray(d.steps)||d.steps.length>5||!Number.isInteger(d.at)||d.at < -1||d.at>=d.steps.length)return;
      for(const s of d.steps)if(!s||!Object.hasOwn(topics,s.topic)||typeof s.question!=='string'||
        typeof s.answer!=='string'||!Array.isArray(s.suggestions))return;
      return d;
    }catch{}
  }

  function mount({a,main,header,quick,preview,create,existingBusiness}){
    const {h,button,icon,field,input}=a;
    const canRead=!!document.querySelector('meta[name="bengkel-website-reader"][content="enabled"]');
    const key=existingBusiness?draftKey+'.refresh.'+existingBusiness.id:draftKey;
    const version=existingBusiness?BKWorkspace.businessVersion(existingBusiness):undefined;
    const fresh=()=>existingBusiness?{...empty(),version,name:existingBusiness.name,website:existingBusiness.profile.website||''}:empty();
    const draft=read(key);
    let d=draft&&draft.version===version?draft:fresh(),request,disposed=false,sourceError='',usingAI=!!BKBenchAI.connected();
    const guided=()=>!!(usingAI&&window.BKConnect?.plan);
    const currentProfile=()=>{
      if(!existingBusiness)return undefined;
      const {offer,customers,channels,goal}=existingBusiness.profile;
      const titles=[...BKWorkspace.items(existingBusiness.id).map(i=>i.title),...existingBusiness.projects.map(p=>p.name)];
      return {offer,customers,channels,goal,tools:titles.slice(0,12).map(t=>plain(t,80))};
    };
    let previous,available=true;
    try{previous=localStorage.getItem(key)}catch{available=false}
    const status=h('span','bi-state'),tools=h('div','bi-tools');
    status.setAttribute('role','status');
    const clear=button('Start over','rotate-ccw',reset);
    tools.append(status,clear);header.insertBefore(tools,header.lastChild);
    const warning=h('p','bs-error bi-warning');warning.setAttribute('role','alert');
    header.after(warning);
    const get=(state=d,index=state.at)=>({
      name:plain(state.name,80),websiteText:excerpt(state.websiteText),
      answers:state.steps.slice(0,Math.max(index+1,0)).map(({topic,label,question,answer})=>
        ({topic,label,question,answer:plain(answer,240)}))
    });
    function persist(remove=false){
      clear.hidden=false;
      try{
        if(!available)throw Error();
        if(localStorage.getItem(key)!==previous){
          status.textContent='Not saved';
          warning.textContent='Another tab changed the interview. Reload to resume that draft or finish this one in this tab.';
          return;
        }
        if(remove){
          localStorage.removeItem(key);previous=null;status.replaceChildren();clear.hidden=true;return;
        }
        // Never retain provider settings, query parameters or raw page HTML.
        const saved={...d,name:safe(d.name,80),websiteText:excerpt(d.websiteText),website:'',
          steps:d.steps.map(s=>({...s,answer:safe(s.answer,240)}))};
        if(!/[?#@]/.test(d.website))saved.website=safe(d.website,400);
        if(saved.imported!==saved.website)delete saved.imported;
        const text=JSON.stringify(saved);
        localStorage.setItem(key,text);previous=text;
        if(status.textContent!=='Saved in this browser')status.replaceChildren(icon('circle-check'),'Saved in this browser');
        warning.textContent='';
      }catch{
        status.textContent='Not saved';
        warning.textContent='Browser storage is unavailable. Keep this tab open to finish setup.';
      }
    }
    function reset(){
      const m=a.modal('Clear this interview?','bs-dialog');
      m.body.append(h('p','','This removes the draft and its answers from this browser. Existing businesses stay as they are.'));
      m.footer.append(button('Cancel',null,m.close),button('Clear draft','trash-2',()=>{
        request?.abort();request=null;d=fresh();sourceError='';persist(true);m.close();render();
      },'ws-btn danger'));
      m.show();
    }
    function move(index){
      d.at=index;delete d.review;persist();render();
    }
    function profile(){
      const side=h('aside','bs-demo bi-sheet');
      const name=h('h2','',plain(d.name,80)||'Your business');
      const img=h('img');img.src='desk.svg';img.alt='';
      const title=h('div','bs-demo-title',h('small','','Business profile'),name);
      const paper=h('div','bs-demo-paper',h('div','bs-demo-top',title,img));
      const rows=h('div','bi-rows');
      paper.append(rows);side.append(paper);
      function paint(){
        name.textContent=plain(d.name,80)||'Your business';
        const data=get();
        const profile=local.plan(data).profile;
        rows.replaceChildren();
        if(data.websiteText){
          const count=d.pages?.length;
          const copy=count?count+(count===1?' public page':' public pages'):'Website excerpt';
          const info=h('details','bi-evidence',h('summary','',icon('link-2'),copy));
          for(const page of d.pages||[]){
            const link=h('a','',page.title||page.url);
            try{link.href=website(page.url)}catch{continue}
            link.target='_blank';link.rel='noreferrer noopener';
            info.append(link);
          }
          info.append(h('p','',data.websiteText));
          rows.append(info);
        }
        if(guided()&&data.answers.length){
          for(const row of data.answers){
            const answered=!!row.answer;
            const note=h('div','',h('small','',row.question),h('strong','',row.answer||(row===data.answers.at(-1)?'Answering now':'Skipped')));
            rows.append(h('div','bi-line '+(answered?'filled':'here'),h('span','bs-icon',icon(answered?'check':'message-square')),note));
          }
          return;
        }
        for(const [topic,[label,glyph]] of Object.entries(topics)){
          const answer=data.answers.find(r=>r.topic===topic)?.answer||(guided()?existingBusiness?.profile[topic]:profile[topic]);
          const here=topic===d.steps[d.at]?.topic;
          const text=h('div','',h('small','',label),h('strong','',answer||(here?'Answering now':hints[topic])));
          rows.append(h('div','bi-line'+(answer?' filled':'')+(here?' here':''),h('span','bs-icon',icon(glyph)),text));
        }
      }
      paint();
      return {side,paint};
    }
    const questionCount=data=>data.websiteText?4:3;
    function nextTopic(data){
      if(!guided())return local.next(data);
      const i=data.answers.length;
      if(i>=questionCount(data))return null;
      const [topic,question]=(data.websiteText?[
        ['workflow','Which part of your work should we focus on first?'],
        ['channels','How does a typical enquiry turn into a project?'],
        ['goal','What part of this work needs attention first?'],
        ['workflow','Which step, date or decision should the workbench track?']
      ]:[
        ['offer','What do you help your customers do?'],
        ['customers','Who do you usually work with?'],
        ['goal','What would you like to organise first?']
      ])[i];
      return {topic,question,label:topics[topic][0],suggestions:[]};
    }
    function planData(data){return {...data,current:currentProfile()}}
    function promptFor(next,data){
      const base={...data,topic:next.topic,fallback:next.question};
      return guided()?{...base,guided:true,step:data.answers.length,current:currentProfile()}:base;
    }
    function transcript(data){
      const notes=data.answers.filter(x=>x.answer).map(s=>s.question+'\n'+s.answer);
      if(data.websiteText)notes.push('Website text\n'+data.websiteText);
      return safe(notes.join('\n\n'),3200);
    }
    function confirm(plan,method,omit=[],fromBrief=false){
      const data=get(),site=website(d.website),notes=transcript(data);
      if(!d.review){
        if(existingBusiness)plan.name=data.name||existingBusiness.name;
        if(site)plan.profile.website=site;
        if(notes)plan.profile.interview=notes;
      }
      preview(plan,()=>{delete d.review;persist();if(fromBrief)brief();else render()},async payload=>{
        await create(payload);persist(true);
      },method,omit,removed=>{
        d.review={plan,method,omit:removed,fromBrief};
        persist();
      });
    }
    function brief(){
      const data=get(),text=local.description(data);
      quick(text,()=>render(),(plan,method)=>confirm(plan,method,[],true),()=>local.plan(data),usingAI);
    }
    function start(){
      clear.hidden=true;
      if(!available)warning.textContent='Storage is unavailable. Keep this tab open to finish setup.';
      if(previous&&d===draft){
        clear.hidden=false;status.replaceChildren(icon('circle-check'),'Draft resumed');
        if(d.review){
          try{
            const {plan,method,omit,fromBrief}=d.review;
            const valid=BKBusinessPlan.validate(plan,plan.profile.description);
            if(plan.profile.website)valid.profile.website=website(plan.profile.website);
            if(plan.profile.interview)valid.profile.interview=safe(plan.profile.interview,3200);
            return confirm(valid,plain(method,60),Array.isArray(omit)?omit:[],fromBrief);
          }catch{delete d.review}
        }
      }
      render(false);
    }
    function render(focus=true){
      const first=d.at===-1,current=d.steps[d.at];
      const {side,paint}=profile();
      const step=first?'Your business':current.label;
      const connected=BKBenchAI.connected();
      if(!connected)usingAI=false;
      const form=h('section','bi-form'),controls=h('div','bi-content');
      const error=h('p','bs-error');error.setAttribute('role','alert');error.tabIndex=-1;
      const waiting=h('div','bs-row bi-wait');waiting.hidden=true;
      const tag=h('div','bi-tag',icon(usingAI?'sparkles':'message-square'),first?(window.BKConnect?.plan?'Guided setup · ChatGPT':BKChat.hermes?'Guided setup · Hermes included':'Guided setup'):step);
      const title=first?(existingBusiness?h('h1','','Refine ',h('span','',existingBusiness.name)):h('h1','','What’s your ',h('span','','business called?'))):h('h1','bi-question',current.question);
      title.tabIndex=-1;
      const desc=first&&guided()?(existingBusiness?'Let’s explore how you work. Your existing tools and projects stay in place. You’ll review any additions.':
        'Start with a name and an optional website. I’ll use what I learn to ask a few questions about how you work.'):first?(canRead?'Share a website to fill in the basics, or just start with a name. I’ll ask up to five questions about how you work.':
        'Start with a name or paste a few lines from your website. I’ll ask up to five questions about how you work.'):
        guided()?'Choose a suggestion or answer in your own words.':current.ai?'Question from '+current.ai+'. Choose a suggestion or write your own answer.':
        'Choose a suggestion or answer in your own words.';
      controls.append(tag);
      if(!first&&current.observation&&d.websiteText){
        controls.append(h('div','bi-finding',h('strong','',icon('link-2'),d.imported?plain(d.imported,140).split('/')[2]:'From your website text'),h('p','',current.observation)));
      }
      controls.append(title,h('p','bs-lede',desc));
      form.append(controls,error,waiting);
      const back=button('Back','arrow-left',()=>move(d.at-1));
      const actions=h('div','bs-row bi-actions');
      const next=button('',null,()=>advance(false),'ws-btn main');
      const hint=h('div','bi-hint');
      const details=h('details','bs-original');
      const prompt=h('pre','bs-prompt');
      details.append(h('summary','','Review next prompt'),prompt);
      const skip=button('Skip',null,()=>advance(true));
      function inputChanged(){
        sourceError='';error.textContent='';persist();paint();update();
      }
      let mainField,site,box,source,addText,readPage;
      if(first){
        mainField=input(d.name,'e.g. Roti Pagi',80);mainField.autocomplete='organization';
        mainField.oninput=()=>{d.name=mainField.value;d.steps=[];inputChanged()};
        site=input(d.website,'yourbusiness.com',400);site.inputMode='url';site.autocapitalize='none';site.spellcheck=false;
        site.oninput=()=>{
          d.website=site.value;d.steps=[];delete d.pages;
          if(d.imported&&d.imported!==d.website){d.websiteText='';d.showText=false;delete d.imported;box.value=''}
          inputChanged();
        };
        box=h('textarea','ws-input');box.maxLength=4500;box.rows=4;box.value=d.websiteText;
        box.placeholder='Paste a few lines from your About or Services page.';
        box.oninput=()=>{d.websiteText=box.value;d.steps=[];delete d.pages;delete d.imported;inputChanged()};
        addText=button('Paste website text','clipboard-paste',()=>{d.showText=true;inputChanged();box.focus()});
        readPage=button('Read website','link-2',read,'ws-btn outline');
        const linkRow=h('div','bi-link',field('Website (optional)',site),readPage);
        source=h('div','bi-source',field('Website text',box),
          h('div','bs-row',h('small','','Check the text before continuing.'),button('Remove text',null,()=>{
            box.value=d.websiteText='';d.showText=false;delete d.imported;delete d.pages;d.steps=[];inputChanged();site.focus();
          })));
        controls.append(field('Business name',mainField),linkRow,addText,source);
        actions.append(existingBusiness?h('div','ws-spacer'):button('Quick setup',null,()=>quick('',()=>render())),next);
      }else{
        mainField=h('textarea','ws-input bi-answer');mainField.rows=3;mainField.maxLength=240;
        mainField.placeholder='Type your answer…';mainField.value=current.answer;
        mainField.setAttribute('aria-label','Your answer');
        const chips=h('div','bi-options');
        for(const text of current.suggestions){
          const b=button(text,null,()=>{
            mainField.value=text;mainField.oninput();mainField.focus();
          },'ws-btn outline');
          b.setAttribute('aria-pressed',String(text===current.answer));chips.append(b);
        }
        mainField.oninput=()=>{
          current.answer=mainField.value;
          for(const b of chips.children)b.setAttribute('aria-pressed',String(b.textContent===current.answer));
          inputChanged();
        };
        controls.append(chips,mainField);
        actions.append(back,h('div','ws-spacer'),skip,next);
      }
      for(const control of [mainField,site].filter(Boolean))control.onkeydown=e=>{
        if(e.key==='Enter'&&!e.isComposing&&(first||e.ctrlKey||e.metaKey)){e.preventDefault();advance(false)}
      };
      const method=h('div','bi-method');
      const configure=button(connected?'AI settings':'Connect AI',connected?'settings':'sparkles',()=>{
        const modal=BKBenchAI.settings(a);
        modal.addEventListener('close',()=>{
          if(!disposed&&modal.returnValue==='changed'){usingAI=!!BKBenchAI.connected();render(false)}
        },{once:true});
      });
      if(connected){
        const picker=h('select','bs-select');picker.setAttribute('aria-label','Interview method');
        picker.add(new Option('On device','local'));picker.add(new Option(connected,'api'));
        picker.value=usingAI?'api':'local';
        picker.onchange=()=>{usingAI=picker.value==='api';render(false)};
        method.append(h('div','bs-methods',icon(usingAI?'sparkles':'hard-drive'),picker,icon('chevron-down')));
      }else method.append(h('span','bi-device',icon('hard-drive'),'On device'));
      method.append(configure);
      controls.append(hint,actions,method,details);
      if(!first){
        const finish=button(guided()?'Preview with these answers':'Review answers so far',null,()=>guided()?build(get()):brief());
        finish.classList.add('bi-early');
        controls.append(finish);
      }
      if(sourceError){error.textContent=sourceError;sourceError=''}
      main.className='bs-start bi-interview';
      main.replaceChildren(form,side);
      if(first&&!existingBusiness)window.BKConnect?.offer(configure);
      update();
      if(focus){window.scrollTo(0,0);title.focus({preventScroll:true})}

      function update(){
        if(first){
          readPage.hidden=!canRead||!!d.imported||!site.value.trim();
          readPage.disabled=!site.value.trim();
          source.hidden=!d.showText;
          addText.hidden=!!d.showText;
        }
        const data=get(),topic=nextTopic(data);
        if(!first){
          controls.querySelector('.bi-early').hidden=!topic||!(data.answers.some(row=>row.answer)||data.websiteText);
          tag.replaceChildren(icon(usingAI?'sparkles':'message-square'),guided()?'Question '+(d.at+1)+' of '+questionCount(data):topic?step:'Last question · '+step);
        }
        const send=!!(topic&&usingAI);
        const label=guided()?(first?'Start interview':topic?'Continue':'Preview workbench'):send?'Ask '+connected:!topic?(usingAI?'Review answers':'Preview workbench'):first?'Start interview':'Continue';
        next.replaceChildren(label,icon('arrow-right'));
        details.hidden=!usingAI||(!topic&&!guided());
        const pendingRead=first&&guided()&&!!site.value.trim()&&!data.websiteText&&canRead;
        details.firstChild.textContent=pendingRead?'What will be shared?':'Review next prompt';
        if(!details.hidden){
          try{prompt.textContent=pendingRead?'First I’ll read the public website. The relevant text will be included in the first question. Use Read website to inspect the text before starting.':
            topic?BKInterviewAI.instructions(promptFor(topic,data)):BKBusinessPlan.guidedInstructions(planData(data))}
          catch(e){prompt.textContent=e.message}
        }
        hint.replaceChildren();
        if(first&&site.value.trim()&&!data.websiteText)hint.append(h('p','',canRead?
          (guided()?'I’ll read up to four public pages before asking the first question.':'Choose Read website to use the public text, or continue to save only the address.'):
          'Paste text from the website to use it in the interview. This version can only save the link.'));
        if(guided()){
          if(first)hint.append(h('p','','ChatGPT receives your business name, website text and answers'+(existingBusiness?', plus your profile fields and tool and project names':'')+'.'));
          hint.append(BKConnect.usage(a));
        }else if(send)hint.append(h('p','',connected+' receives your name, answers and website text when you ask. Usage charges may apply.'));
        else if(first)hint.append(h('p','',icon('lock-keyhole'),'Your interview is saved in this browser as you go.'));
      }
      async function build(data){
        if(!data.answers.some(s=>s.answer)&&!data.websiteText){
          error.textContent='Add at least one answer to tailor your workbench.';return;
        }
        await run('Preparing your workbench preview…',async signal=>{
          const plan=await BKBusinessPlan.generateGuided(planData(data),signal);
          if(!disposed&&!signal.aborted)confirm(plan,connected);
        });
      }
      async function run(message,job){
        if(request)return;
        const controller=new AbortController();request=controller;
        controls.inert=true;clear.disabled=true;controls.setAttribute('aria-busy','true');error.textContent='';
        const cancel=button('Stop',null,()=>controller.abort());
        const info=h('span','',message);info.setAttribute('role','status');
        waiting.replaceChildren(info,cancel);waiting.hidden=false;cancel.focus({preventScroll:true});waiting.scrollIntoView({block:'nearest'});
        try{await job(controller.signal)}
        catch(e){
          if(disposed||controller!==request)return;
          error.textContent=controller.signal.aborted?'Stopped. Your answers are still here.':e.message;error.focus();
        }finally{
          if(controller===request)request=null;
          controls.inert=false;clear.disabled=false;controls.removeAttribute('aria-busy');waiting.hidden=true;
        }
      }
      async function read(){
        let url;
        try{url=website(site.value)}catch(e){error.textContent=e.message;site.focus();return}
        if(!url)return;
        if(box.value.trim()&&!window.confirm('Replace the current excerpt with text from this website?'))return;
        await run('Reading the website…',signal=>loadWebsite(url,signal));
        if(!disposed&&d.showText&&!error.textContent)box.focus();
      }
      async function loadWebsite(url,signal){
        let result;
        try{
          const response=await fetch('./read-website',{method:'POST',cache:'no-store',credentials:'omit',
            referrerPolicy:'same-origin',redirect:'error',mode:'same-origin',
            headers:{'Content-Type':'application/json','X-Bengkel-Read':'1'},body:JSON.stringify({url}),signal});
          if(!response.ok)throw Error();
          result=await response.json();
          if(typeof result.text!=='string'||!excerpt(result.text))throw Error();
        }catch{
          if(signal.aborted||disposed)throw Error();
          d.showText=true;inputChanged();
          throw Error('Couldn’t read this website. Retry, paste an excerpt, or clear the link to continue without it.');
        }
        if(disposed||signal.aborted)return;
        d.steps=[];d.imported=d.website=url;site.value=url;
        d.pages=(Array.isArray(result.pages)?result.pages:[{url,title:result.title}]).slice(0,4)
          .flatMap(p=>{try{return [{url:website(p.url),title:plain(p.title,110)}]}catch{return []}});
        d.showText=true;box.value=d.websiteText=excerpt(result.text);
        if(!mainField.value.trim()&&result.title){
          mainField.value=d.name=plain(result.title.split(/\s+[|–—-]\s+/)[0],80);
        }
        inputChanged();
      }
      async function advance(skipped){
        if(request)return;
        error.textContent='';
        if(first){
          try{d.website=website(site.value)}catch(e){error.textContent=e.message;site.focus();return}
          d.name=plain(mainField.value,80);d.websiteText=excerpt(box.value);
          if(guided()&&d.website&&!d.websiteText){
            if(canRead){
              persist();
              await run('Reading your website…',signal=>loadWebsite(d.website,signal));
              if(!d.websiteText||disposed||error.textContent)return;
            }else if(guided()){
              d.showText=true;inputChanged();box.focus();
              error.textContent='Paste an excerpt to use your website, or remove the URL to continue without it.';return;
            }
          }
          if(guided()&&!d.name&&!d.websiteText){
            error.textContent='Enter a business name or website to start.';mainField.focus();return;
          }
        }else{
          if(!skipped&&!plain(mainField.value,240)){
            error.textContent='Enter an answer or choose Skip.';mainField.focus();return;
          }
          current.answer=skipped?'':safe(mainField.value,240).trim();
          mainField.value=current.answer;
        }
        persist();
        const data=get(),topic=nextTopic(data);
        if(!topic){
          if(!data.answers.some(s=>s.answer)&&!data.websiteText){
            error.textContent='Add at least one answer to tailor your workbench.';return;
          }
          if(guided())return build(data);
          if(usingAI||skipped&&!existingBusiness)return brief();
          try{
            const plan=BKBusinessPlan.validate(local.plan(data),local.description(data));
            confirm(plan,'On device');
          }catch(e){error.textContent=e.message}
          return;
        }
        const put=question=>{
          if(disposed)return;
          if(guided()){
            const tag=question.topic||topic.topic;
            const previous=d.steps[d.at+1];
            const answer=previous?.question===question.question?previous.answer:'';
            d.steps=d.steps.slice(0,d.at+1).concat({...topic,...question,topic:tag,label:topics[tag][0],answer});
            return move(d.at+1);
          }
          const answer=d.steps.find(s=>s.topic===topic.topic)?.answer||'';
          d.steps=d.steps.slice(0,d.at+1).concat({...topic,...question,answer},d.steps.slice(d.at+1).filter(s=>s.topic!==topic.topic));
          move(d.at+1);
        };
        if(!usingAI||(skipped&&!guided()))return put({});
        await run(guided()?(first&&data.websiteText?'Finding the most useful place to start…':'Preparing the next question…'):connected+' is preparing your next question…',async signal=>{
          try{
            const q=await BKInterviewAI.ask(promptFor(topic,data),signal);
            if(!signal.aborted)put({...q,ai:connected});
          }catch(e){
            if(signal.aborted)throw e;
            if(guided()){
              if(e.name==='HermesError')throw e;
              throw Error('I couldn’t prepare a suitable question. Try again or switch to On device. Your answers are saved.');
            }
            usingAI=false;sourceError='Your AI couldn’t provide a question. Continuing on device with your answers.';
            put({});
          }
        });
      }
    }
    return {start,destroy(){disposed=true;request?.abort()},search(){main.querySelector('input,textarea')?.focus()}};
  }
  return {mount,website,hasDraft:()=>!!read()};
})();
