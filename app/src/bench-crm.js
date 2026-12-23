'use strict';
// A CRM is a workbench item. Contacts keep their IDs when stages or fields are renamed.
window.BKBenchCRM=(()=>{
  const dateKey=(offset=0)=>{
    const d=new Date();
    d.setDate(d.getDate()+offset);
    return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
  };
  const money=n=>'RM'+Number(n||0).toLocaleString('en-MY',{minimumFractionDigits:Number.isInteger(n)?0:2,maximumFractionDigits:2});
  const localDate=key=>key?new Date(key+'T12:00:00').toLocaleDateString('en-GB',{day:'numeric',month:'short',...(key.slice(0,4)!==dateKey().slice(0,4)?{year:'numeric'}:{})}):'No date';
  const text=value=>String(value??'').trim();
  const blank=()=>({stages:['Lead','Contacted','Quoted','Won'],fields:[],records:[]});
  function sample(){
    const rows=[
      ['baca','Aina Rahman','Baca Books','Quoted',360,0,'Pop-up','Confirm the counter space and 60 cups for Saturday.'],
      ['meranti','Jason Lim','Studio Meranti','Contacted',840,1,'Office delivery','Send a tasting menu for the monthly team breakfast.'],
      ['rasa','Mei Tan','Rasa Market','Lead',520,3,'Wholesale','Interested in carrying our cold brew on weekends.'],
      ['loka','Iman Zaki','Lokakarya','Won',600,null,'Workshop','100 cups confirmed for the printmaking workshop.'],
      ['ruang','Siti Noor','Ruang Kita','Quoted',1200,2,'Catering','Check whether the event starts at 8 or 9 am.']
    ];
    return {...blank(),fields:[{id:'order',label:'Order type'}],records:rows.map(([id,name,company,stage,value,offset,order,notes])=>({
      id,name,company,stage,value,followUp:offset===null?'':dateKey(offset),notes,phone:'',email:'',custom:{order}
    }))};
  }
  function download(title,fields,records){
    const rows=[['Name','Company','Stage','Value (MYR)','Follow-up','Email','Phone',...fields.map(f=>f.label),'Notes']];
    for(const r of records)rows.push([r.name,r.company,r.stage,r.value,r.followUp,r.email,r.phone,...fields.map(f=>r.custom?.[f.id]),r.notes]);
    // Cells beginning with spreadsheet operators should stay text on opening.
    const escape=value=>{
      const s=String(value??'');
      return '"'+(/^[\s\uFEFF]*[=+@-]|^[\t\r\n]/.test(s)?"'":'')+s.replaceAll('"','""')+'"';
    };
    const csv=rows.map(row=>row.map(escape).join(',')).join('\r\n');
    const link=document.createElement('a');
    link.href=URL.createObjectURL(new Blob(['\uFEFF',csv],{type:'text/csv;charset=utf-8'}));
    link.download=(title||'Contacts').replace(/[^\p{L}\p{N} _-]/gu,'_').slice(0,90)+'.csv';
    document.body.append(link);link.click();link.remove();
    setTimeout(()=>URL.revokeObjectURL(link.href),10000);
  }

  function open(a,item,recordId,newContact=false){
    const {modal,button,tool,h,field,input,icon}=a;
    const m=modal(item.title||'Customers','bc-editor');
    let data=structuredClone(item.data),visible=[];
    data.fields??=[];
    data.stages??=blank().stages;
    data.records??=[];
    const search=input('','Search contacts',160);
    search.type='search';search.setAttribute('aria-label','Search contacts');
    const stage=h('select','ws-input');stage.setAttribute('aria-label','Filter by stage');
    const result=h('div','bc-total'),status=h('span','bc-status'),list=h('div','bc-list');
    for(const el of [result,status])el.setAttribute('role','status');
    const csv=button('Export CSV','download',()=>download(item.title,data.fields,visible));
    m.body.append(
      h('div','bc-toolbar',h('label','bc-find',icon('search'),search),stage,
        button('Customise','settings',customise,'ws-btn outline'),
        button('Add contact','plus',()=>contact(),'ws-btn main')),
      h('div','bc-summary',result,csv),list
    );
    m.footer.append(status,h('span','ws-spacer'),button('Done',null,m.close,'ws-btn outline'));
    const option=(label,value=label)=>{
      const node=h('option','',label);node.value=value;return node;
    };
    function filters(){
      const selected=stage.value;
      stage.replaceChildren(option('All stages',''),...data.stages.map(s=>option(s)));
      if(data.stages.includes(selected))stage.value=selected;
    }
    function draw(){
      const q=search.value.trim().toLowerCase(),today=dateKey();
      visible=data.records.filter(r=>(!stage.value||r.stage===stage.value)&&(!q||
        [r.name,r.company,r.email,r.phone,r.stage,r.notes,...Object.values(r.custom||{})].some(v=>text(v).toLowerCase().includes(q))));
      const sum=visible.reduce((n,r)=>n+Math.round((Number(r.value)||0)*100),0)/100;
      result.replaceChildren(h('strong','',visible.length+' contact'+(visible.length===1?'':'s')),h('span','',money(sum)+' in deals'));
      csv.disabled=!visible.length;
      list.replaceChildren();
      if(!visible.length){
        const clear=button('Clear filters',null,()=>{search.value='';stage.value='';draw();search.focus()},'ws-btn outline');
        list.append(h('div','bc-empty',icon('users'),
          h('h3','',data.records.length?'No matching contacts':'Your first customer'),
          data.records.length?clear:h('p','ws-hint','Add a contact to track the deal and your next conversation.')));
        return;
      }
      const head=h('div','bc-row bc-head',...['Contact','Stage','Deal value','Follow-up'].map(t=>h('span','',t)));
      head.setAttribute('aria-hidden','true');list.append(head);
      for(const r of visible){
        const row=button('',null,()=>contact(r),'ws-btn bc-row bc-contact');
        const initials=text(r.name||r.company).split(/\s+/).slice(0,2).map(s=>s.slice(0,1)).join('').toUpperCase();
        const date=r.followUp,when=date===today?'Today':date===dateKey(1)?'Tomorrow':localDate(date);
        const tone=/^(won|paid|closed won)$/i.test(r.stage)?'won':data.stages.indexOf(r.stage)%3;
        row.append(
          h('span','bc-identity',h('span','bc-avatar',initials),h('span','bc-who',h('strong','',r.name||r.company),h('small','',r.name&&r.company||''))),
          h('span','bc-stage bc-tone-'+tone,r.stage),
          h('span','bc-value',money(r.value)),
          h('span','bc-date'+(date&&date<today?' bc-late':date===today?' bc-today':''),icon('calendar-days'),when),
          icon('chevron-right')
        );
        list.append(row);
      }
    }
    async function commit(next,message){
      await a.save(structuredClone(next));
      data=next;filters();draw();status.textContent=message;
    }
    // Keep draft controls alive on validation, quota and stale-tab errors.
    function editor(title){
      const e=modal(title,'bc-detail');
      const cancel=button('Cancel',null,e.close);
      e.footer.append(cancel);
      let pending=false;
      function action(label,run,primary=false){
        const b=button(label,null,async()=>{
          if(pending)return;
          pending=true;e.error.textContent='';e.d.setAttribute('aria-busy','true');
          e.body.inert=true;e.footer.inert=true;
          const closer=e.d.querySelector('.ws-modal-title button');closer.disabled=true;
          b.textContent='Saving…';
          try{await run();e.close()}
          finally{
            b.textContent=label;pending=false;closer.disabled=false;
            e.d.removeAttribute('aria-busy');e.body.inert=false;e.footer.inert=false;
          }
        },primary?'ws-btn main':'ws-btn outline');
        e.footer.append(b);
      }
      e.d.addEventListener('cancel',ev=>{if(pending){ev.preventDefault();ev.stopImmediatePropagation()}},true);
      return {...e,action};
    }
    function contact(existing){
      const r=existing??{id:crypto.randomUUID(),stage:stage.value||data.stages[0],value:0};
      const e=editor(existing?'Edit contact':'Add contact');
      const name=input(r.name,'Full name',100),company=input(r.company,'Business name',120);
      const email=input(r.email,'Email address',254),phone=input(r.phone,'+60',45);
      const deal=input(r.value??0,'0.00',16),due=input(r.followUp,'',10),notes=h('textarea','ws-input');
      const select=h('select','ws-input',...data.stages.map(s=>option(s)));
      select.value=r.stage;email.type='email';phone.type='tel';due.type='date';
      deal.type='number';deal.min='0';deal.max='999999999999';deal.step='0.01';deal.inputMode='decimal';
      notes.value=r.notes||'';notes.maxLength=6000;notes.rows=3;
      const custom=data.fields.map(f=>[f,input(r.custom?.[f.id],'',360)]);
      const grid=h('div','bc-grid',field('Name',name),field('Company',company),field('Email',email),field('Phone',phone),
        field('Stage',select),field('Deal value (RM)',deal),field('Follow-up date',due),...custom.map(([f,i])=>field(f.label,i)));
      const related=existing&&a.related(r.id);
      if(related?.length){
        let edited=false;
        e.body.addEventListener('input',()=>{edited=true});
        const links=h('div','bc-links');
        for(const link of related){
          links.append(button(link.title,link.icon,()=>{
            if(edited)throw Error('Save your contact changes before opening a linked item.');
            e.close();m.close();link.open();
          },'ws-btn outline'));
        }
        e.body.append(links);
      }
      e.body.append(grid,field('Notes',notes));
      let saved=existing;
      async function save(andTask){
        if(!name.value.trim()&&!company.value.trim())throw Error('Enter a name or company.');
        if(!email.validity.valid)throw Error('Enter a valid email address or clear the field.');
        if(!deal.validity.valid)throw Error('Enter a positive deal value or zero, with up to two decimals.');
        if(!select.value)throw Error('Select a stage.');
        if(!due.validity.valid)throw Error('Choose a valid follow-up date.');
        const record={...r,name:name.value.trim(),company:company.value.trim(),email:email.value.trim(),phone:phone.value.trim(),
          stage:select.value,value:Number(deal.value),followUp:due.value,notes:notes.value.trim(),
          custom:Object.fromEntries(custom.map(([f,i])=>[f.id,i.value.trim()]))};
        if(!saved||JSON.stringify(saved)!==JSON.stringify(record)){
          const next=structuredClone(data);
          if(saved)next.records[next.records.findIndex(c=>c.id===record.id)]=record;
          else next.records.unshift(record);
          await commit(next,'Contact saved.');
          saved=record;search.value='';stage.value='';draw();
        }
        if(andTask){
          try{
            await a.task('Follow up with '+(record.name||record.company)+(record.company&&record.name?' · '+record.company:''),record.id,record.followUp);
            status.textContent='Follow-up added to Board.';
          }catch(error){throw Error('Contact saved. Task failed. '+error.message)}
        }
      }
      e.action('Save & create task',()=>save(true));
      e.action('Save contact',()=>save(false),true);
      e.show(name);
    }

    function customise(){
      const e=editor('Customise CRM');
      const stages=[],fields=[];
      function group(title,addTitle,rows){
        const section=h('div','bc-options');
        function add(value,id){
          const control=input(value,'',60);
          const row={control,id};
          const remove=tool('Remove '+(value||'new entry'),'trash-2',()=>{
            const inUse=data.records.some(r=>rows===stages?r.stage===id:text(r.custom?.[id]));
            if(inUse)throw Error(rows===stages?'Move contacts to another stage first.':'This field still has contact data.');
            if(rows===stages&&rows.length===1)throw Error('Keep at least one stage.');
            rows.splice(rows.indexOf(row),1);wrap.remove();renumber();
          });
          const wrap=h('div','bc-option',control,remove);
          rows.push(row);section.append(wrap);renumber();
          return control;
        }
        function renumber(){
          rows.forEach((row,i)=>row.control.setAttribute('aria-label',(rows===stages?'Stage ':'Field ')+(i+1)));
        }
        e.body.append(h('div','bc-group',h('h3','',title),button(addTitle,'plus',()=>add('',rows===stages?null:crypto.randomUUID()).focus())),section);
        return add;
      }
      const addStage=group('Deal stages','Add stage',stages);
      for(const s of data.stages)addStage(s,s);
      const addField=group('Custom fields','Add field',fields);
      for(const f of data.fields)addField(f.label,f.id);
      e.body.append(h('p','ws-hint','Renaming a stage or field updates it for every contact. Only empty ones can be removed.'));
      e.action('Save settings',async()=>{
        function labels(rows,reserved=[]){
          const seen=new Set(reserved);
          return rows.map(row=>{
            const v=row.control.value.trim(),k=v.toLowerCase();
            if(!v||seen.has(k))throw Error('Give each stage and field a unique, non-empty name.');
            seen.add(k);return v;
          });
        }
        const stageNames=labels(stages);
        const fieldNames=labels(fields,['name','company','stage','deal value','value (myr)','follow-up','email','phone','notes']);
        const stageMap=new Map(stages.map((s,i)=>[s.id,stageNames[i]]));
        const next=structuredClone(data);
        next.stages=stageNames;
        next.fields=fields.map((f,i)=>({id:f.id,label:fieldNames[i]}));
        for(const record of next.records){
          record.stage=stageMap.get(record.stage)||next.stages[0];
          record.custom=Object.fromEntries(fields.map(f=>[f.id,record.custom?.[f.id]??'']));
        }
        await commit(next,'CRM settings saved.');
      },true);
      e.show(stages[0].control);
    }
    search.addEventListener('input',draw);stage.addEventListener('change',draw);
    filters();draw();m.show(search);
    const match=recordId&&data.records.find(r=>r.id===recordId);
    if(match)contact(match);else if(newContact)contact();
    return m;
  }
  return {sample,blank,open};
})();
