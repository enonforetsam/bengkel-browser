'use strict';
// Pure suggestions, never changes. Only the owner-approved profile and a small
// vocabulary of business terms can reach the proposals, never contact details.
window.BKMemoryRules = (() => {
  const list = value => Array.isArray(value) ? value : [];
  const text = value => typeof value === 'string' ? value : '';
  const key = value => text(value).normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
  const rules = {
    wholesale:['wholesale', /\b(?:whole[- ]?sales?|wholesalers?|bulk (?:orders?|sales?|buyers?)|borong|pemborong|(?:jualan|pesanan|tempahan) pukal)\b/i],
    shopee:['Shopee', /\bshopee\b/i],
    instagram:['Instagram', /\b(?:instagram|insta|ig)\b/i],
    whatsapp:['WhatsApp', /\b(?:whats\s*app|wasap|watsapp)\b/i],
    lazada:['Lazada', /\blazada\b/i],
    tiktok:['TikTok', /\btik\s*tok\b/i],
    facebook:['Facebook', /\b(?:facebook|fb)\b/i],
    recurring:['repeat orders', /\b(?:recurring|subscriptions?|subscribers?|standing orders?|(?:repeat|returning|regular|weekly|monthly) (?:orders?|clients?|customers?|deliveries)|langganan|pelanggan tetap|(?:tempahan|pesanan|penghantaran) (?:berulang|mingguan|bulanan))\b/i],
    delivery:['delivery', /\b(?:deliver(?:y|ies|ing|ed|s)?|dispatch(?:ed|es)?|shipping|couriers?|penghantaran|hantar(?:an)?|dihantar|kurier)\b/i],
    deposits:['deposits', /\b(?:deposits?|down ?payments?|booking fees?|wang pendahuluan|bayaran (?:muka|pendahuluan)|duit muka)\b/i],
    inventory:['stock', /\b(?:inventory|stock|stocktake|restock(?:ed|ing)?|stock levels?|stok|inventori|kehabisan stok)\b/i],
    supplier:['suppliers', /\b(?:suppliers?|vendors?|pembekal)\b/i],
    quote:['quotes', /\b(?:quotes?|quoted|quotations?|sebut[- ]?harga)\b/i]
  };
  const order = Object.keys(rules);
  const uncertain = /\b(?:no|none|never|not|without|skip|avoid|paused?|stop(?:ped)?|ended|cancelled|canceled|closed|discontinued|won['’]?t|can['’]?t|[a-z]+n['’]t|maybe|might|may|perhaps|possibly|potential(?:ly)?|unsure|could|should|if|consider(?:ing)?|explor(?:e|ing)|thinking (?:about|of)|interested in|proposed|planning|plan(?:ning)? to|hope to|wondering|trial|hypothetical|unconfirmed|pending approval|tidak|tak|takyah|tanpa|tiada|bukan|belum|jangan|batal|berhenti|hentikan|mungkin|kalau|jika|nak cuba|bercadang|merancang|mempertimbangkan|belum pasti)\b/i;
  function clauses(value) {
    // A contrast can restart an assertion (“no delivery, but we take deposits”).
    // Don't split ordinary lists: “no delivery, deposits or wholesale” stays negated.
    const input = text(value).slice(0,4000).replace(/\S+/g, word=>/@|^https?:\/\/|^www\./i.test(word) ? ' ' : word);
    return (input.match(/[^.!?;\n]+[?]?/g) || []).flatMap(line => {
      if (line.includes('?')) return [];
      return line.split(/\b(?:but|however|instead|tapi|tetapi|namun|sebaliknya)\b|(?:,|\band\b|\bdan\b)\s*(?=(?:no|not|never|we|i|now|maybe|kami|saya|bukan|tidak|tak|mungkin)\b)/i)
        .filter(part => !uncertain.test(part));
    });
  }
  const isolated = /\b(?:asked about|asked if|one[- ]off|enquired about|sekali sahaja|bertanya tentang)\b/i;
  const matched = parts => order.filter(code => parts.some(part => rules[code][1].test(part)));
  const codes = value => matched(clauses(value).filter(part => !isolated.test(part)));

  // Keep a single, verifiable reason per concept. A note or an applied update
  // is explicit. Activity needs separate records, not repeated words.
  function evidence({items, tasks, notes, signals}) {
    const result = new Map();
    function add(code, rank, source, crm) {
      if (!result.has(code) || result.get(code).rank < rank) result.set(code, {rank, source, crm});
      else if (crm && !result.get(code).crm) result.get(code).crm = crm;
    }
    const counts = new Map();
    for (const signal of list(signals).slice(0,300)) {
      if (order.includes(signal?.code)) counts.set(signal.code, (counts.get(signal.code) || 0) + 1);
    }
    for (const [code,n] of counts) {
      add(code, 40, n === 1 ? 'An applied update mentions '+rules[code][0]+'.' :
        n+' applied updates mention '+rules[code][0]+'.');
    }
    const minimums = new Set();
    for (const note of list(notes).slice(0,100)) {
      const parts = clauses(note?.text).filter(part => !isolated.test(part));
      const found = matched(parts);
      for (const code of found) add(code, 50, 'A saved business note mentions '+rules[code][0]+'.');
      if (found.includes('wholesale')) {
        const minimum = parts.join(' ').match(/\b(?:minimum order(?: quantity)?|moq|tempahan minimum|pesanan minimum)\s*(?:is|of|ialah|:|=)?\s*([1-9]\d{0,5}\s+(?:units?|packs?|boxes|pieces?|pcs|biji))\b/i);
        if (minimum) minimums.add(minimum[1]);
      }
    }
    function count(rows, label, rank, crm) {
      const totals = new Map();
      for (const row of rows) {
        for (const code of matched(clauses(row))) totals.set(code,(totals.get(code) || 0)+1);
      }
      for (const [code,n] of totals) if (n >= 2) {
        add(code, rank + Math.min(n,9), n+' '+label+' mention '+rules[code][0]+'.',crm);
      }
    }
    const personal = /\b(?:name|company|address|email|phone|contact|location|url|website|nama|alamat|telefon)\b/i;
    let budget = 1500;
    for (const item of items) {
      if (budget <= 0) break;
      const data = item.data || {};
      if (item.type === 'crm') {
        const ids = new Set(), rows = [];
        const privateKeys = new Set(list(data.fields).filter(f=>personal.test(f?.label)).map(f=>f.id));
        for (const record of list(data.records).slice(0,budget)) {
          budget--;
          if (!record || record.archived || (record.id && ids.has(record.id))) continue;
          ids.add(record.id);
          const values = Object.entries(record.custom || {}).slice(0,40)
            .filter(([id])=>!privateKeys.has(id) && !personal.test(id)).map(([,v])=>text(v).slice(0,180));
          rows.push([text(record.notes).slice(0,1600),...values].join('\n'));
        }
        // Show familiar template labels only. Custom titles may contain a person's name.
        const label = /^(?:Bakery orders|Client enquiries|Shoot enquiries|Student enquiries|Client appointments|Bouquet customers|Customer orders|Group orders|Customer enquiries|Customers|Sales CRM)$/i.test(item.title)
          ? 'contacts in '+item.title : 'CRM contacts';
        count(rows,label,30,item);
      } else if (item.type === 'sheet') {
        const [headers,...rows] = list(data.rows).slice(0,Math.min(301,budget+1));
        budget -= rows.length;
        const columns = list(headers).slice(0,26).map(h=>!personal.test(h) &&
          /\b(?:order|type|channel|source|notes?|description|details?|category|request|method|platform|status|saluran|catatan|jenis)\b/i.test(h));
        count(rows.map(row=>list(row).slice(0,26).map((v,i)=>columns[i] && !text(v).startsWith('=') ? text(v).slice(0,180) : '').join('\n')),
          'sheet rows',20);
      }
    }
    // New projects contain generated task titles. Only count tasks the owner
    // has actually worked on and never infer a customer group from tasks alone.
    const active = list(tasks).slice(0,500).filter(t=>t && !t.archived &&
      (['built','running','done','doing','in-progress'].includes(t.status) || t.completed || list(t.events).length > 1));
    count(new Set(active.map(t=>text(t.title).slice(0,200).toLowerCase().trim()).filter(Boolean)),'active or completed tasks',10);
    return {result, minimum:minimums.size===1 ? [...minimums][0] : ''};
  }

  function suggest(input = {}) {
    const items = list(input.items).filter(i=>i && !i.archived && !i.removed).slice(0,300);
    const profile = input.profile || {};
    const {result, minimum} = evidence({...input,items});
    if (!result.size) return [];
    const candidates = new Map();
    const titleExists = title => items.some(item=>key(item.title) === key(title));
    function offer(code, weight, suggestion) {
      const reason = result.get(code);
      if (!reason || candidates.has(suggestion.key)) return;
      candidates.set(suggestion.key,{score:reason.rank + weight, proposal:{...suggestion,source:reason.source}});
    }
    // Review one change at a time. Each addition has its own dismissal key
    // and is rebuilt from the current profile after an earlier approval.
    function profileAddition(field, options) {
      const old = text(profile[field]);
      let weight = 30;
      for (const [code,addition,alias] of options) {
        if (!(result.get(code)?.rank >= 20) || rules[code][1].test(old) || alias?.test(old)) continue;
        const value = [old,addition].filter(Boolean).join(', ');
        if (value.length > 240) continue;
        const title = field === 'channels' ? 'Add '+addition+' as a sales channel' : addition;
        offer(code,weight,{key:'profile:'+field+':'+code,kind:'profile',title,field,value});
        weight = 8; // Leave room for tools before another change to the same field.
      }
    }
    function existing(type, alias) {
      return items.some(item=>item.type===type && (alias.test(key(item.title)) ||
        (type==='sheet' && list(item.data?.rows?.[0]).some(h=>alias.test(key(h))))));
    }
    function sheet(code,title,alias,columns,concept=code) {
      if (titleExists(title) || existing('sheet',alias)) return;
      offer(code,20,{key:'sheet:'+concept,kind:'sheet',title,columns});
    }
    function field(code,label,alias) {
      if (!result.has(code)) return;
      const crm = result.get(code).crm || items.find(i=>i.type==='crm');
      if (!crm || !text(crm.id) || list(crm.data?.fields).length >= 8) return;
      if (list(crm.data?.fields).some(f=>alias.test(key(f?.label || f)))) return;
      const id = crm.id.replace(/[^a-z0-9_-]/gi,'_').slice(0,55);
      offer(code,10,{key:'field:'+key(label).replace(/ /g,'-')+':'+id,kind:'field',
        title:'Add '+label+' to the CRM',crmId:crm.id,field:label});
    }
    function doc(code,title,alias,body) {
      if (titleExists(title) || existing('doc',alias)) return;
      offer(code,0,{key:'doc:'+code,kind:'doc',title,text:'# '+title+'\n\n'+body});
    }

    profileAddition('customers',[
      ['wholesale','Wholesale customers',/\bb2b buyers\b/i], ['recurring','Repeat customers',/\breturning\b/i]
    ]);
    const channels = ['shopee','instagram','whatsapp','lazada','tiktok','facebook'];
    profileAddition('channels',channels.map(code=>[code,rules[code][0]]));
    profileAddition('goal',[
      ['delivery','Track deliveries'],['deposits','Track deposits'],['inventory','Monitor stock'],
      ['supplier','Track supplier orders'],['quote','Follow up on quotes']
    ]);

    sheet('wholesale','Wholesale orders',/\b(?:wholesale|borong|bulk orders?)\b/,
      ['Order date','Customer','Item','Quantity','Unit price','Total','Paid','Balance','Dispatch date','Status']);
    field('wholesale','Order type',/\b(?:(?:order|customer|client|sales?) (?:type|category|segment)|wholesale|jenis pesanan)\b/);
    doc('wholesale','Wholesale enquiry reply',/\b(?:wholesale|borong|bulk orders?)\b/,
      'Hi [name],\n\nThanks for asking about wholesale orders. Please confirm the items, quantities and preferred delivery date.\n\n'+
      'Minimum order · '+(minimum || '[quantity]')+'\nUnit price · [price]\nLead time · [time]\n\nWe’ll confirm availability and send a quote.');

    for (const channel of channels) if (result.has(channel)) {
      field(channel,'Sales channel',/\b(?:channel|platform|source|saluran)\b/);
    }
    sheet('recurring','Recurring orders',/\b(?:recurring|repeat orders?|subscriptions?|langganan)\b/,
      ['Customer','Item or service','Frequency','Next order','Quantity','Payment status','Notes']);
    field('recurring','Order frequency',/\b(?:frequency|interval|cadence|recurring|kekerapan)\b/);
    sheet('delivery','Delivery schedule',/\b(?:delivery|deliveries|dispatch|penghantaran)\b/,
      ['Order','Delivery date','Time slot','Area','Courier','Tracking number','Status']);
    field('delivery','Delivery date',/\b(?:delivery|dispatch|penghantaran)\b/);
    sheet('deposits','Deposits and balances',/\b(?:deposits?|down payment|bayaran muka)\b/,
      ['Customer','Order','Total','Deposit paid','Balance','Due date','Status']);
    field('deposits','Deposit paid',/\b(?:deposits?|down payment|bayaran muka)\b/);
    const stock = result.has('inventory') ? 'inventory' : 'supplier';
    sheet(stock,'Stock and supplier costs',/\b(?:stock|inventory|supplier costs?|stok|inventori)\b/,
      ['Item','Supplier','Quantity','Unit cost','Total cost','On hand','Reorder at'],'inventory');
    doc('supplier','Supplier order',/\b(?:supplier|purchase order|pembekal)\b/,
      'Hi [supplier],\n\nPlease confirm availability and unit prices for [items and quantities] by [date].\n\nDelivery to · [location]\nRequested arrival · [date]\n\nPlease include delivery charges in your total.');
    sheet('quote','Quotes and invoices',/\b(?:quotes?|quotations?|sebut ?harga)\b/,
      ['Client','Reference','Quote date','Amount','Paid','Balance','Follow-up date','Status']);
    field('quote','Quote reference',/\b(?:quote|quotation|sebut ?harga)\b/);
    doc('quote','Quote template',/\b(?:quotes?|quotations?|sebut ?harga)\b/,
      'Hi [client],\n\nHere is the quote for [request].\n\n- Items and quantities · [details]\n- Total · [amount]\n- Delivery date · [date]\n- Valid until · [date]\n\nPlease confirm the scope and timing.');
    return [...candidates.values()].sort((a,b)=>b.score-a.score).slice(0,8).map(c=>c.proposal);
  }
  return {codes,suggest};
})();
