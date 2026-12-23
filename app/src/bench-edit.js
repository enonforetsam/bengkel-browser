'use strict';
window.BKBenchEdit=(()=>{
  // Small, deliberately bounded sheet grammar. A cell is never executed.
  const list=value=>Array.isArray(value)?value:[];
  // Only Bengkel supplies formulas. Headings from setup remain plain text.
  function calculation(columns){
    const labels=columns.map(s=>String(s).trim().toLowerCase().replace(/\s*\((rm|myr|usd)\)$/,''));
    for(const [target,left,op,right] of [
      ['balance','total','-','deposit paid'],['balance','invoice total','-','paid'],
      ['balance','fee','-','paid'],['balance','fee','-','deposit paid'],
      ['balance','amount','-','paid'],['balance','total','-','paid'],
      ['total cost','quantity','*','unit cost']
    ]){
      const [out,a,b]=[target,left,right].map(label=>labels.indexOf(label));
      if([out,a,b].every(i=>i>=0&&i<26)){
        const label=columns[out]+' = '+columns[a]+(op==='*'?' × ':' − ')+columns[b];
        return {out,a,b,op,label};
      }
    }
  }
  function starterRow(columns,number){
    const row=columns.map(()=>''),calc=calculation(columns);
    const ref=i=>String.fromCharCode(65+i)+number;
    if(calc)row[calc.out]='='+ref(calc.a)+calc.op+ref(calc.b);
    return row;
  }
  function calculate(rows,starter=false){
    const cache=new Map(),active=new Set();
    function read(y,x){
      const key=y+','+x;
      if(cache.has(key))return cache.get(key);
      if(active.has(key)||active.size>100)return '#LOOP';
      const s=String(rows[y]?.[x]??'');
      if(!s.startsWith('='))return s;
      active.add(key);
      const num=(y,x)=>{
        if(rows[y]?.[x]==null)throw '#REF!';
        const val=read(y,x);
        if(String(val).startsWith('#'))throw val;
        if(!Number.isFinite(Number(val)))throw '#VALUE!';
        return Number(val);
      };
      const at=name=>[Number(name.slice(1))-1,name.charCodeAt(0)-65];
      const arg=v=>/^[A-Z]/.test(v)?num(...at(v)):Number(v);
      let value;
      try{
        const formula=s.toUpperCase().replace(/\s/g,'').slice(1);
        const sum=/^SUM\(([A-Z]\d{1,3}):([A-Z]\d{1,3})\)$/.exec(formula);
        const expr=/^([A-Z]\d{1,3}|-?\d+(?:\.\d+)?)(?:([+*/-])([A-Z]\d{1,3}|-?\d+(?:\.\d+)?))?$/.exec(formula);
        if(sum){
          const [y1,x1]=at(sum[1]),[y2,x2]=at(sum[2]);
          if(y2<y1||x2<x1||y2>=rows.length||x2>=26)throw '#REF!';
          value=0;
          for(let i=y1;i<=y2;i++)for(let j=x1;j<=x2;j++)value+=num(i,j);
        }else if(expr){
          const v=arg(expr[1]),op=expr[2],w=op?arg(expr[3]):0;
          if(starter&&op&&[expr[1],expr[3]].every(ref=>{
            const [y,x]=at(ref);return /^[A-Z]/.test(ref)&&rows[y]?.[x]==='';
          }))value='';
          else if(op==='/'&&w===0)throw '#DIV/0!';
          else value=op==='*'?v*w:op==='/'?v/w:op==='+'?v+w:op==='-'?v-w:v;
        }else throw '#FORMULA!';
        if(value!==''){
          if(!Number.isFinite(value))throw '#VALUE!';
          value=String(+value.toFixed(8));
        }
      }catch(e){value=typeof e==='string'?e:'#VALUE!'}
      active.delete(key);cache.set(key,value);return value;
    }
    return read;
  }
  function csv(rows,starter=false){
    const read=calculate(rows,starter);
    return '\uFEFF'+rows.map((row,i)=>row.map((_,j)=>{
      const v=read(i,j);
      return '"'+((/^[\s]*[=+@-]/.test(v)&&!Number.isFinite(Number(v)))?"'":'')+v.replace(/"/g,'""')+'"';
    }).join(',')).join('\r\n');
  }
  function parseCSV(source){
    const rows=[[]];let s='',quoted=false;
    const push=()=>{if(s.length>2000||rows.at(-1).length>=26||rows.length>300)throw Error('Use up to 300 rows, 26 columns and 2,000 characters per cell.');rows.at(-1).push(s);s=''};
    source=source.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n').replace(/\n$/,'');
    for(let i=0;i<source.length;i++){
      const ch=source[i];
      if(ch==='"'&&quoted&&source[i+1]==='"'){s+='"';i++}
      else if(ch==='"')quoted=!quoted;
      else if(!quoted&&(ch===','||ch==='\n')){push();if(ch==='\n')rows.push([])}
      else s+=ch;
    }
    if(quoted)throw Error('Check the closing quotes in this CSV.');
    push();return rows;
  }
  const raw=async file=>{
    if(file.size>10*1024*1024)throw Error('Each original file can be up to 10 MiB.');
    if(!file.size)throw Error('Choose a non-empty file.');
    const base64=await new Promise((resolve,reject)=>{
      const reader=new FileReader();
      reader.onload=()=>resolve(reader.result.split(',')[1]);
      reader.onerror=()=>reject(Error('Could not read this file.'));
      reader.readAsDataURL(file);
    });
    return {name:file.name,mime:file.type||'application/octet-stream',base64};
  };
  async function lukis(f){
    const file=await raw(f);
    try{
      const json=JSON.parse(await f.text());
      if(!json||typeof json!=='object'||!json.version||!Array.isArray(json.products))throw Error();
    }catch{throw Error('Choose a saved .lukis campaign project.')}
    return file;
  }
  async function upload(a,files){
    if(!files.length)return;
    if(files.length>10)throw Error('Choose up to ten files.');
    const base=BKWorkbench.items(a),created=[];
    for(const f of files){
      const title=f.name.replace(/\.[^.]+$/,'').slice(0,80)||f.name;
      if(/\.lukis$/i.test(f.name)){
        const source=await lukis(f);
        created.push(BKWorkbench.make('design',title,{headline:title,subtitle:'Lukis project',theme:'mint',source}));
      }else if(/\.csv$/i.test(f.name)){
        if(f.size>1024*1024)throw Error('Use a CSV under 1 MiB.');
        created.push(BKWorkbench.make('sheet',title,{rows:parseCSV(await f.text()),original:await raw(f)}));
      }else if(/\.(md|txt)$/i.test(f.name)&&f.size<=200000){
        created.push(BKWorkbench.make('doc',title,{text:await f.text()}));
      }else created.push(BKWorkbench.make('file',f.name,await raw(f)));
    }
    BKWorkbench.resetFilter(a.project.id);
    await a.writeItems([...created,...base],base);
    a.toast('Added '+created.length+(created.length===1?' item':' items')+' to the workbench.');
  }
  function pick(a){
    const input=a.h('input');input.type='file';input.multiple=true;
    input.onchange=()=>upload(a,[...input.files]).catch(e=>a.toast(e.message,true));input.click();
  }
  function fileDownload(name,data,mime){
    const link=document.createElement('a');
    link.href=URL.createObjectURL(new Blob([data],{type:mime||'application/octet-stream'}));
    link.download=name.replace(/[/\\\0-\x1f]/g,'-');document.body.append(link);link.click();link.remove();
    setTimeout(()=>URL.revokeObjectURL(link.href),60000);
  }
  function sourceDownload(src){
    const bytes=Uint8Array.from(atob(src.base64),c=>c.charCodeAt(0));
    fileDownload(src.name,bytes);
  }
  function download(i){
    const data=i.data;
    if(i.type==='doc')return fileDownload(i.title+'.md',data.text,'text/markdown');
    if(i.type==='sheet')return fileDownload(i.title+'.csv',csv(data.rows),'text/csv;charset=utf-8');
    if(i.type==='design'&&data.source)return sourceDownload(data.source);
    if(i.type==='file')return sourceDownload(data);
    return fileDownload(i.title+'.json',JSON.stringify(i,null,2),'application/json');
  }
  function art(a,d){
    const {h}=a,proof=h('div','be-proof be-'+(['mint','blue','lilac'].includes(d.theme)?d.theme:'blue'));
    if(/^data:image\/(?:png|jpeg|webp);base64,/.test(d.preview)){
      const image=h('img');image.src=d.preview;image.alt='Imported design preview';proof.append(image);
    }else proof.append(h('div','be-sun'),h('div','be-hills'),h('div','be-hills near'),h('div','be-label',h('b','',d.headline),h('small','',d.subtitle)));
    return proof;
  }
  function sheet(a,m,d){
    const {h,button}=a,wrap=h('div','be-scroll'),summary=h('div','be-status');
    let rows=d.rows.map(r=>r.map(s=>String(s??'')));
    const actions=h('div','be-tools');
    const count=()=>Math.max(1,...rows.map(r=>r.length));
    const newRow=n=>d.businessSheet?starterRow(rows[0],n):[];
    function draw(){
      const grid=h('table','be-grid'),header=h('tr','',h('th','')),width=count();
      for(let c=0;c<width;c++)header.append(h('th','',String.fromCharCode(65+c)));
      grid.append(h('thead','',header));
      const body=h('tbody');
      const recalc=()=>{
        const read=calculate(rows,d.businessSheet);
        for(const cell of grid.querySelectorAll('input')){
          const [i,j]=cell.dataset.pos.split(',').map(Number);
          if(document.activeElement!==cell)cell.value=read(i,j);
          cell.classList.toggle('formula',rows[i][j].startsWith('='));
          cell.classList.toggle('error',read(i,j).startsWith('#'));
        }
      };
      rows.forEach((row,i)=>{
        const tr=h('tr','',h('th','',i+1));
        while(row.length<width)row.push('');
        row.forEach((s,j)=>{
          const ref=String.fromCharCode(65+j)+(i+1);
          const field=h('input');field.maxLength=2000;field.dataset.pos=i+','+j;field.setAttribute('aria-label',ref);
          field.onfocus=()=>{field.value=row[j];summary.textContent=ref+'   '+row[j];field.select()};
          field.oninput=()=>{row[j]=field.value;summary.textContent=ref+'   '+row[j];recalc()};
          field.onblur=()=>{field.value=calculate(rows,d.businessSheet)(i,j);recalc()};
          field.onkeydown=e=>{
            if(e.key==='Enter'&&!e.isComposing){
              e.preventDefault();const next=body.rows[i+1]?.cells[j+1]?.querySelector('input');
              if(next)next.focus();else field.blur();
            }
          };
          field.onpaste=e=>{
            const text=e.clipboardData.getData('text/plain');
            if(!text.includes('\t')&&!text.includes('\n'))return;
            e.preventDefault();const cells=text.trimEnd().split(/\r?\n/).map(r=>r.split('\t'));
            if(i+cells.length>300||cells.some(r=>r.length+j>26||r.some(c=>c.length>2000))){
              m.error.textContent='Paste up to 300 rows, 26 columns and 2,000 characters per cell.';return;
            }
            cells.forEach((r,y)=>{const target=rows[i+y]??=newRow(i+y+1);while(target.length<j)target.push('');r.forEach((v,x)=>target[j+x]=v)});
            draw();
          };
          tr.append(h('td','',field));
        });
        body.append(tr);
      });
      grid.append(body);wrap.replaceChildren(grid);recalc();
      summary.textContent='Select a cell to edit its value or formula.';
    }
    actions.append(button('Row','plus',()=>{if(rows.length>=300)throw Error('Maximum 300 rows.');rows.push(newRow(rows.length+1));draw();wrap.querySelector('tbody tr:last-child input').focus()}),
      button('Column','plus',()=>{if(count()>=26)throw Error('Maximum 26 columns.');rows.forEach(r=>r.push(''));draw();wrap.querySelector('tbody tr td:last-child input').focus()}),
      button('Export CSV','download',()=>fileDownload('sheet.csv',csv(rows,d.businessSheet),'text/csv;charset=utf-8')));
    if(d.original)actions.append(button('Original file','file-down',()=>sourceDownload(d.original)));
    if(d.rows[0]?.[0]==='Drink')actions.append(button('Lukis catalogue','paintbrush',()=>{
      const read=calculate(rows);
      const products=rows.slice(1).map((r,i)=>[read(i+1,0),read(i+1,2)]).filter(([n,p])=>n&&n!=='Total'&&p!=='');
      if(!products.length||products.some(([n,v])=>!(Number(v)>0)))throw Error('Check the prices in column C.');
      const table=[['sku','name_en','name_ms','price_myr','cta_en','cta_ms'],...products.map(([name,price],i)=>[
        'KC'+String(i+1).padStart(2,'0'),({'Kopi O ais':'Iced black coffee','Kopi susu ais':'Iced milk coffee'})[name]||name,name,Number(price).toFixed(2),'Order here','Pesan di sini'])];
      fileDownload('kopi-club.csv',csv(table),'text/csv;charset=utf-8');
    }));
    m.body.append(actions,wrap,summary,h('small','ws-hint','Use two-cell calculations like =B2*C2 or a range like =SUM(D2:D3). CSV exports values.'));draw();
    return ()=>({...d,rows});
  }
  function design(a,m,d){
    const {h,input,field,button}=a,headline=input(d.headline,'Display title',110),subtitle=input(d.subtitle,'Date or line of copy',160);
    const container=h('div','be-banner'),theme=h('select','ws-input');
    for(const [v,label] of [['blue','Midnight'],['mint','Mint'],['lilac','Lilac']])theme.add(new Option(label,v,false,d.theme===v));
    let source=d.source,preview=d.preview;
    const collect=()=>({headline:headline.value,subtitle:subtitle.value,theme:theme.value,source,preview});
    const info=h('div','be-status');
    const draw=()=>{
      container.replaceChildren(art(a,collect()));
      info.textContent=(preview?'Imported preview':'Bengkel cover')+(source?'  ·  '+source.name:'');
      remove.hidden=!preview;
      downloadBtn.hidden=!source;
      headline.disabled=subtitle.disabled=theme.disabled=!!preview;
    };
    function upload(label,accept,read){
      return button(label,'upload',()=>{
        const picker=h('input');picker.type='file';picker.accept=accept;
        picker.onchange=async()=>{
          const file=picker.files[0];if(!file)return;
          try{m.d.inert=true;await read(file);draw();m.error.textContent=''}
          catch(e){m.error.textContent=e.message}finally{m.d.inert=false}
        };
        picker.click();
      },'ws-btn outline');
    }
    const downloadBtn=button('Download .lukis','file-down',()=>sourceDownload(source),'ws-btn outline');
    const remove=button('Use cover','rotate-ccw',()=>{preview=null;draw()});
    const external=h('a','ws-btn outline',a.icon('external-link'),'Open Lukis');external.href='https://lukis.io/editor';external.target='_blank';external.rel='noopener noreferrer';
    const files=h('div','be-tools',external,downloadBtn,upload('Attach .lukis','.lukis',async file=>{source=await lukis(file);preview=null}),
      upload('Add preview','image/png,image/jpeg,image/webp',async file=>{preview=await a.cardImage(file)}),remove);
    m.body.append(container,info,field('Cover headline',headline),h('div','be-pair',field('Subtitle',subtitle),field('Colour',theme)),files,
      h('small','ws-hint','The cover is separate from your Lukis artwork. Open the downloaded file in Lukis and attach the edited project and its preview here. Replacing the source clears the old preview.'));
    headline.oninput=subtitle.oninput=theme.onchange=draw;draw();
    return collect;
  }
  function open(a,item){
    const {h,modal,input,field,button,submit}=a,{data:d,type}=item;
    const m=modal(BKWorkbench.types[type]?.label||'Item','be-dialog be-edit-'+type);
    const title=input(item.title,'Name',100);
    title.setAttribute('aria-label','Item name');title.classList.add('be-title');
    m.body.append(title);
    let collect=()=>d,focus=title;
    if(type==='sheet')collect=sheet(a,m,d);
    else if(type==='design')collect=design(a,m,d);
    else if(type==='doc'){
      const body=h('textarea','ws-input be-writing');body.value=d.text;body.maxLength=200000;body.setAttribute('aria-label','Document text');
      const count=h('small','ws-hint');
      const stats=()=>{count.textContent=(body.value.trim().match(/\S+/g)||[]).length+' words · Markdown'};
      body.oninput=stats;stats();
      const tools=h('div','be-tools');
      for(const [label,prefix,suffix] of [['Heading','## ',''],['Bold','**','**'],['Bullet','- ',''],['Checklist','- [ ] ','']]){
        tools.append(button(label,null,()=>{
          const start=body.selectionStart,end=body.selectionEnd;
          body.setRangeText(prefix+body.value.slice(start,end)+suffix,start,end,'end');
          body.setSelectionRange(start+prefix.length,end+prefix.length);body.focus();stats();
        }));
      }
      tools.append(button('Download','download',()=>fileDownload(title.value+'.md',body.value,'text/markdown')));
      m.body.append(tools,body,count);collect=()=>({...d,text:body.value});focus=body;
    }else if(type==='file'){
      if(/^image\/(png|jpeg|webp)$/.test(d.mime)){
        const image=h('img','be-image');image.alt=item.title;image.src='data:'+d.mime+';base64,'+d.base64;m.body.append(image);
      }
      m.body.append(h('span','be-status',d.name+' · '+Math.ceil(d.base64.length*.75/1024)+' KiB'),button('Download original','download',()=>sourceDownload(d),'ws-btn outline'));
    }else m.body.append(button('Export original','download',()=>download(item)));
    const baseline=JSON.stringify(collect());
    let saving=false;
    const dirty=()=>title.value!==item.title||JSON.stringify(collect())!==baseline;
    function close(e){
      if(saving||dirty()&&!confirm('Discard unsaved changes to this item?')){e.preventDefault();e.stopImmediatePropagation()}
    }
    m.d.addEventListener('cancel',close,true);
    m.d.querySelector('.ws-modal-title button').addEventListener('click',close,true);
    async function save(goWiki){
      if(!title.value.trim())throw Error('Give the item a name.');
      saving=true;m.d.inert=true;
      try{
        if(dirty())await a.save(collect(),title.value.trim());
        m.close();
        if(goWiki)a.showNote(d.path);else a.toast('Saved '+title.value.trim());
      }finally{saving=false;m.d.inert=false}
    }
    if(type==='doc')m.footer.append(button('Save & open Wiki','book-open',()=>save(true)));
    m.footer.append(h('div','ws-spacer'));
    submit(m,'Save',()=>save(false));m.show(focus);
  }
  return {open,upload,pick,art,calculate,download,starterRow,calculation};
})();
