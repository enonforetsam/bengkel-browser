// Counter widgets read the existing till. Prices are always totalled in sen.
const counterViews=new WeakMap();
function counterView(){if(!counterViews.has(p))counterViews.set(p,{});return counterViews.get(p)}
work.addEventListener('click',e=>{
  const button=e.target.closest('[data-sales-view]');
  if(!button||draft)return;
  const mode=button.dataset.salesView;
  counterView().mode=mode;
  const view=button.closest('.ct-totals');
  view.querySelectorAll('[data-sales-view]').forEach(el=>el.setAttribute('aria-pressed',String(el===button)));
  view.querySelectorAll('[data-sales-pane]').forEach(el=>el.hidden=el.dataset.salesPane!==mode);
});
work.addEventListener('change',e=>{
  if(!e.target.matches('[data-ct-method]')||draft)return;
  counterView().method=e.target.value;dashboard();
  work.querySelector('[data-ct-method]')?.focus({preventScroll:true});
});
work.addEventListener('input',e=>{
  if(!e.target.matches('[data-ct-find]')||draft)return;
  const query=e.target.value.toLowerCase().trim();
  const till=e.target.closest('.surface').querySelector('.rk-till');
  let found=0;
  for(const b of till.querySelectorAll('[data-live-shop^="add:"]')){
    const product=rkBy(rkGoods(),+b.dataset.liveShop.split(':')[1]);
    b.hidden=![product.name,product.code].some(t=>String(t||'').toLowerCase().includes(query));
    if(!b.hidden)found++;
  }
  e.target.parentElement.nextElementSibling.textContent=found?'':'No matching product. Try a name or item code.';
});
function counterWidget(key,card){
  const live=p.live;
  if(key==='pos'){
    const search=live&&rkGoods().length>6?'<label class="ct-search">Find a product<input type="search" placeholder="Name or item code" data-ct-find></label><small role="status"></small>':'';
    return search+(live?rkTill():pos());
  }
  if(key==='stock'){
    const goods=live?rkGoods():catalog;
    const low=goods.map((g,i)=>({g,i})).filter(({g})=>rkLow(g)).sort((a,b)=>a.g.stock-b.g.stock);
    const listing=low.slice(0,4).map(({g,i})=>{
      const desc=[live?g.code:g.unit,'Min '+g.min].filter(Boolean).join(' · ');
      const text=(live?'':productArt(i))+info(g.name,desc)+'<strong class="warn">'+(g.stock?g.stock+' left':'Sold out')+'</strong>'+icon('right');
      return live?rkButton('edit:'+g.id,text,'stock-row rk-row'):button('stock',i,text,'stock-row');
    }).join('');
    const blank=!goods.length?'Set a minimum stock level when you add a product.':'Every product is above its minimum.';
    const label=low.length>4?'View all '+low.length+' low items':'Manage inventory';
    return (listing||'<p class="wh-empty">'+blank+'</p>')+(live?rkButton('stock',label+icon('right'),'wh-add'):button('inventory','',label+icon('right'),'wh-add'));
  }
  const amount=r=>live?rkSum(r.lines):Math.round(r.amount*100);
  const rows=live?p.retail.sales:receipts;
  if(key==='receipts'){
    const methods=[...new Set(rows.map(r=>r.method))].sort();
    const filter=methods.includes(counterView().method)?counterView().method:'';
    const matches=filter?rows.filter(r=>r.method===filter):rows;
    const label=filter?filter+' receipts':'Receipts';
    const selection=methods.length>1?'<label class="ct-method">Payment<select data-ct-method><option value="">All methods</option>'+
      methods.map(m=>'<option'+(filter===m?' selected':'')+'>'+esc(m)+'</option>').join('')+'</select></label>':'';
    const summary=rows.length?'<div class="ct-row"><small>'+label+' · '+Math.min(4,matches.length)+' of '+matches.length+'</small>'+selection+'</div>':'';
    const table=matches.slice(-4).reverse().map(r=>{
      const title='#'+r.id+(r.ref?' · '+r.ref:'');
      const stamp=[live?dayLabel(r.date):'',r.time].filter(Boolean).join(' · ');
      const line='<b>'+esc(title)+'</b><small>'+esc(stamp)+'</small><span>'+esc(r.method)+'</span>'+
        '<b class="'+(r.voided?'warn':'')+'">'+(r.voided?'Voided':rkMoney(amount(r)))+'</b>'+icon('right');
      return live?rkButton('receipt:'+r.id,line,'ct-sale'):button('receipt',r.id,line,'ct-sale');
    }).join('');
    return summary+(table||'<p class="wh-empty">Recorded sales and imported receipts will appear here.</p>')+
      '<div class="ct-actions">'+(live?rkNewSale()+rkImport():'')+(rows.length?(live?rkButton('receipts','All receipts '+icon('right'),'plain'):button('history','','All receipts '+icon('right'),'plain')):'')+'</div>';
  }
  const paid=live?rkTodaySales(rkDate()):rows;
  const n=paid.length,totalSen=sum(paid.map(amount));
  const headline='<div class="ct-summary"><strong>'+rkMoney(totalSen)+'</strong><small>'+n+(n===1?' sale':' sales')+
    (n?' · '+rkMoney(Math.round(totalSen/n))+' average':'')+'</small></div>';
  const daily=live?rkButton('sales','Daily totals '+icon('right'),'wh-add'):'';
  if(!n)return headline+'<p class="wh-empty">Today’s paid receipts count toward this total. Voided sales stay in the receipt history.</p>'+daily;
  const methods=rkPaymentMethods().map(name=>({name,rows:paid.filter(r=>r.method===name)})).filter(g=>g.rows.length);
  const byMethod=methods.map(({name,rows})=>{
    const value=sum(rows.map(amount));
    return '<div class="ct-pay"><span>'+esc(name)+'</span><meter min="0" max="'+Math.max(1,totalSen)+'" value="'+value+'" aria-label="'+esc(name)+' sales in sen"></meter><b>'+rkMoney(value)+'</b></div>';
  }).join('');
  const timed=paid.every(r=>/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(r.time));
  if(!timed)return headline+byMethod+daily;
  const buckets=Array(24).fill(0);
  for(const r of paid)buckets[Number(r.time.slice(0,2))]+=amount(r);
  const first=Math.min(...paid.map(r=>Number(r.time.slice(0,2))));
  const last=Math.max(...paid.map(r=>Number(r.time.slice(0,2))));
  const peak=Math.max(...buckets);
  const hours=buckets.slice(first,last+1).map((value,i)=>{
    const time=String(first+i).padStart(2,'0'),label=time+':00 · '+rkMoney(value);
    return '<span title="'+label+'"><i style="height:'+Math.round(100*value/Math.max(1,peak))+'%"></i><small>'+((last-first<9||i%3===0)?time:'')+'</small><span class="cc-reader">'+label+'</span></span>';
  }).join('');
  const mode=counterView().mode||'method';
  const byHour='<div class="ct-chart" role="group" aria-label="Sales by hour">'+hours+'</div><small>'+
    (peak?'Peak hour · '+String(buckets.indexOf(peak)).padStart(2,'0')+':00 · '+rkMoney(peak):'No revenue recorded')+'</small>';
  return '<div class="ct-totals">'+headline+'<div class="ct-tabs" role="group" aria-label="Break down sales">'+
    button('sales-view','method','Payment method','',mode==='method')+button('sales-view','hour','By hour','',mode==='hour')+'</div>'+
    '<div data-sales-pane="method" '+(mode==='method'?'':'hidden')+'>'+byMethod+'</div><div data-sales-pane="hour" '+(mode==='hour'?'':'hidden')+'>'+byHour+'</div>'+daily+'</div>';
}
