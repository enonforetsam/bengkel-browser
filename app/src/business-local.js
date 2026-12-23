'use strict';
// No network or storage. Each call returns a fresh, editable proposal.
// Classification selects working templates. Only the owner's words fill in
// the business profile, with missing facts left blank for review.
window.BKBusinessLocal=(()=>{
  const line=(value,max=240)=>String(value??'').replace(/\s+/g,' ').trim().slice(0,max).replace(/[\ud800-\udbff]$/, '').trim();
  const phrase=value=>line(value).replace(/^['"“”‘’\s:–—-]+|['"“”‘’\s,.!?:–—-]+$/g,'');
  const first=(source,pattern)=>phrase(source.match(pattern)?.[1]);
  const sheet=(title,...columns)=>({title,columns});
  const project=(name,...tasks)=>({name,tasks});
  const doc=(title,...paragraphs)=>({title,text:['# '+title,...paragraphs].join('\n\n')});
  const crm=(title,stages,...fields)=>({title,stages,fields});
  const channels=[
    ['WhatsApp',/\b(?:whats\s*app|wasap|watsapp|whatsapp business)\b/i],
    ['Instagram',/\b(?:instagram|insta|ig)\b/i],
    ['Facebook',/\b(?:facebook|fb)\b/i],
    ['TikTok Shop',/\btik\s*tok shop\b/i],
    ['TikTok',/\btik\s*tok\b(?!\s+shop)/i],
    ['Shopee',/\bshopee\b/i],['Lazada',/\blazada\b/i],
    ['GrabFood',/\bgrab\s*food\b/i],['foodpanda',/\bfood\s*panda\b/i],
    ['Email',/\be-?mail\b/i],['Referrals',/\b(?:referrals?|word of mouth)\b/i],
    ['Website',/\b(?:website|web\s*store|laman web)\b/i],
    ['Online',/\b(?:online|dalam talian)\b/i],
    ['In store',/\b(?:in[- ](?:(?:our|my|the) )?(?:store|shop)|walk[- ]?ins?|di kedai)\b/i]
  ];
  function profile(description){
    const action=first(description,/\b(?:(?:I|we)\s+(?:sell|bake|make|teach|offer|design|create|supply|provide|deliver|photograph)|(?:kami|saya)\s+(?:jual|menjual|buat|menyediakan|ajar|mengajar)|(?:services?|products?|offer|produk|servis)\s*[:=])\s*([^.!?;\n]+)/i);
    const offer=phrase(action.split(/[, ]+(?:for|to|via|through|online|on|using|at|in|from|untuk|kepada|melalui|di|secara|and (?:I |we )?(?:need|want))\b/i)[0]);
    const audience=first(description,/\b(?:our (?:clients|customers)|my (?:clients|customers)|target (?:market|audience)|customers|clients|pelanggan(?: kami| saya)?)\s*(?:are\b|include\b|:|=|ialah\b|adalah\b)\s*([^.;!?\n]+)/i)
      ||first(action,/\b(?:for|to|kepada|untuk)\s+([^.;!?\n]+)/i);
    const customers=phrase(audience.split(/\s+(?:via|through|online|on|using|at|melalui|and (?:I |we )?(?:need|want))\b/i)[0]);
    const goal=first(description,/\b(?:(?:(?:I|we|saya|kami)\s+)?(?:need|want|hope|aim|trying|perlu|nak|mahu)\s+(?:help (?:with |to )?|to |untuk )?|(?:my |our )?(?:goals?|priorities|priority|focus|matlamat|sasaran)\s*(?:is|are|:|=|ialah)\s*)([^.!?;\n]+)/i)
      ||first(description,/(?:^|[.!?;\n]\s*)((?:track|organise|manage|plan|pantau|urus)\s+[^.!?;\n]+)/i);
    const sources=channels.filter(([,re])=>re.test(description)).map(([label])=>label);
    return {description,offer,customers,channels:line(sources.join(', ')),goal};
  }
  function businessName(source,fallback){
    const explicit=first(source,/\b(?:called|named|bernama)\s+([^,.;!?\n–—]+)/i)
      ||first(source,/\b(?:(?:my |our )?(?:business|company|shop|brand|studio) name\b(?: is)?\s*[:=]?|(?:my|our) (?:business|company|shop|brand) is|nama (?:bisnes|perniagaan|kedai|syarikat)(?: kami| saya)?(?: ialah| adalah)?\s*[:=]?|(?:business|company|brand|bisnes)\s*[:=])\s*([^,.;!?\n–—]+)/i);
    const run=first(source,/\b(?:(?:I|we)\s+(?:run|own|manage|started|founded|operate)|(?:saya|kami)\s+(?:urus|mengurus|jalankan|menjalankan|pemilik))\s+([^,.;!?\n–—]+)/i);
    const intro=first(source,/^([^,.;!?\n–—]{1,80}?)\s+(?:is (?:a|an|my|our)|ialah|adalah|[-–—] )/i);
    const name=phrase((explicit||run||intro).split(/\s+(?:in|based|from|with|where|for|that|which|selling|di|yang|dari|is an?|adalah|and (?:I|we|sell|need|want|offer|make|provide)|via|through|online|dan (?:saya|kami|jual|nak|perlu))\b/i)[0]);
    if(!name||name.length>80||/^(?:a|an|the only|some|this|sebuah|satu|I|we|saya|kami)\b/i.test(name))return fallback;
    if(!explicit&&/^(?:my|our)\b/i.test(name))return fallback;
    if(!explicit&&!/[\p{Lu}\d]/u.test(name))return fallback;
    if(!/^[\p{L}\p{M}\d][\p{L}\p{M}\d &+'’.-]*$/u.test(name))return fallback;
    return name;
  }
  // Apply exclusions to a short list, e.g. “no CRM or designs, just orders”.
  function preferences(source){
    const omitted={};
    const pattern=/\b(?:no|without|skip|omit|exclude|avoid|leave out|(?:do not|don['’]t|not)\s+(?:want|need|add|create|include|use|make)|tak (?:nak|perlu|mahu)|tidak (?:perlu|mahu)|tanpa|jangan(?: buat| tambah)?)\s+([^.;!\n?]+)/gi;
    const positive=source.replace(pattern,(_,rest)=>{
      const part=rest.split(/(?:\b(?:but|except|only|just|please|cuma|hanya|tapi|sahaja)\b|(?:,| and| dan)\s+(?:I|we|add|include|create|need|want|give|saya|kami|buat|nak)\b)/i)[0];
      if(/\b(?:crms?|contacts?|customer (?:lists?|tracking|database)|sales pipeline|senarai pelanggan)\b/i.test(part))omitted.crm=true;
      if(/\b(?:sheets?|spreadsheets?|tables?|worksheets?|excel|jadual|hamparan)\b/i.test(part))omitted.sheets=true;
      if(/\b(?:docs?|documents?|templates?|dokumen)\b/i.test(part))omitted.docs=true;
      if(/\b(?:projects?|tasks?|boards?|kanban|projek|tugasan)\b/i.test(part))omitted.projects=true;
      if(/\b(?:designs?|posters?|visuals?|flyers?|graphics?|artwork|lukis|reka bentuk)\b/i.test(part))omitted.designs=true;
      return rest.slice(part.length);
    });
    return {positive,omitted};
  }

  const types=[
    ['photo','Photography',/\b(?:photograph(?:y|ers?)?|photo ?shoots?|wedding photos?|portrait studio|jurugambar|fotografi)\b/i],
    ['design','Design studio',/\b(?:designer|design studio|graphic design|branding agency|brand identit(?:y|ies)|freelance design|pereka grafik|reka bentuk grafik)\b/i],
    ['tutor','Tutoring',/\b(?:tutors?|tutoring|tuition|teach(?:ing)?|lessons?|tuisyen|mengajar|cikgu|kelas)\b/i],
    ['bakery','Bakery',/\b(?:baker(?:y|ies|s)?|bake|baking|cakes?|pastries|cookies|sourdough|bread|bak[e]?ri|kek|kuih|roti|biskut)\b/i],
    ['cafe','Coffee shop',/\b(?:caf[eé]s?|coffee|espresso|baristas?|kopi|kafe|kedai makan|restaurants?)\b/i],
    ['flowers','Flower shop',/\b(?:florist|flowers?|bouquets?|kedai bunga|jambangan)\b/i],
    ['service','Appointments',/\b(?:salons?|lashes|barber(?:shop)?|nails?|haircuts?|spa|groom(?:er|ing)|massages?|repairs?|clean(?:er|ing)|appointments?|servis|janji ?temu|gunting rambut)\b/i],
    ['retail','Shop',/\b(?:retail(?:er)?|e[- ]?commerce|resell(?:er)?|shops?|stores?|boutique|merchandise|shopee|lazada|kedai|butik)\b/i]
  ];
  const invoices=()=>sheet('Quotes and invoices','Client','Job','Quote','Invoice number','Invoice total','Due date','Paid','Balance','Status');
  const money=()=>sheet('Weekly costs','Week of','Category','Supplier','Item','Quantity','Unit cost','Total cost','Paid');
  const dates=()=>sheet('Bookings and deposits','Date','Time','Client','Service','Total','Deposit paid','Balance','Status');
  const stock=()=>sheet('Stock and supplier costs','Item','Supplier','Unit cost','Opening stock','Received','Sold','On hand','Reorder at','Order date');
  const approval=()=>project('Client review and sign-off','Send a proof with a clear feedback deadline','Collect changes in one list and check them against the quote','Get approval for the final version before handover');
  const payment=()=>project('Collect outstanding payments','Check invoices against payments received','Flag overdue balances and prepare a reminder','Record each payment and confirm the new balance');
  const retention=()=>project('Repeat customers','Identify customers who asked to hear from you again','Review what they bought and when','Draft a personal follow-up and check consent before sending');
  const delivery=()=>project('Delivery schedule','Sort confirmed orders by delivery date','Check the address and time slot for each order','Plan packing and delivery in route order');
  const quote=()=>doc('Quote template','Hi [client],','Thank you for your enquiry about [project]. The quote covers [deliverables] for [fee].',
    '## Included\n- [Scope and quantities]\n- [Milestones and delivery date]\n- [Feedback rounds and exclusions]',
    '## Payment\n[Deposit, balance and payment dates]','Please confirm the scope and timing before work begins.');
  const review=()=>doc('Client feedback','Project · [name]\nVersion · [link or filename]\nReviewer · [name]',
    '## Changes requested\n- [Location] — [change] — [owner] — [due date]','## Final approval\nApproved version · [link]\nApproved by · [name and date]');
  const followUp=()=>doc('Follow-up message','Hi [name],','I’m following up on [request]. Would [next step] work for you?',
    'If anything has changed, please let me know what you need.');

  function kit(type,p){
    const incoming=p.channels?'Check '+line(p.channels,85)+' for new enquiries':'Collect new enquiries in one place';
    switch(type){
      case 'bakery':return {
        crm:crm('Bakery orders',['Enquiry','Quoted','Deposit paid','Baking','Ready','Delivered'],'Order details','Delivery date','Collection or delivery','Deposit paid'),
        sheet:sheet('Orders and deposits','Order date','Customer','Order','Quantity','Total','Deposit paid','Balance','Delivery date','Delivery slot','Status'),
        doc:doc('Order confirmation','Hi [name], please check your order before we confirm the booking.',
          '- Order · [flavour, size, quantity and decoration]\n- Collection or delivery · [date, time and place]\n- Total · [amount]\n- Deposit received · [amount]\n- Balance due · [amount and date]',
          'Please let us know about any changes or dietary requirements.'),
        project:project('Weekly baking schedule',incoming,'Confirm the order details, deposit and delivery date','Group orders into batches and list the ingredients needed','Check each order against the booking before dispatch')
      };
      case 'design':return {
        crm:crm('Client enquiries',['Enquiry','Brief received','Quoted','Designing','For review','Approved','Paid'],'Deliverables','Deadline','Quote reference','Review date'),
        sheet:invoices(),
        doc:doc('Creative brief','Client · [business]\nProject · [name]','## Audience and purpose\nWho should this reach? What should they do next?',
          '## Deliverables\n- [Design, size, format and due date]\n- [Brand files and references]',
          '## Review\nWho approves the work? How many rounds are included in the quote?'),
        project:project('Enquiry to handover',incoming,'Agree on the brief, quote and revision limits','Collect client feedback and record the approved version','Deliver the agreed files and check the invoice')
      };
      case 'photo':return {
        crm:crm('Shoot enquiries',['Enquiry','Quoted','Booked','Shot','Editing','Delivered'],'Shoot date','Location','Package','Gallery due'),
        sheet:sheet('Shoots and payments','Shoot date','Client','Location','Package','Fee','Deposit paid','Balance','Gallery due','Status'),
        doc:doc('Shoot brief','Client · [name]\nVenue · [address]\nDate and time · [booking]','## Shot list\n- [Must-have moments]\n- [People or products]\n- [Reference images]',
          '## Delivery\n[Image count, edits, usage rights, file formats and gallery deadline]'),
        project:project('Shoot to gallery','Confirm the date, location and deposit','Agree on the shot list and usage rights','Back up the originals and prepare a shortlist','Deliver the edited gallery and check the balance')
      };
      case 'tutor':return {
        crm:crm('Student enquiries',['Enquiry','Trial booked','Enrolled','Active','Completed'],'Subject','Level','Lesson slot','Learning goal'),
        sheet:sheet('Attendance and fees','Lesson date','Student','Subject','Attendance','Fee','Paid','Balance','Next session'),
        doc:doc('Lesson plan','Subject · [topic]\nLearning goal · [skill]','## Session\n- Review [previous work]\n- Demonstrate [example]\n- Practise [exercise]',
          '## Progress\n[What the student can now do]\n[What to practise before the next lesson]'),
        project:project('Prepare the next lessons','Confirm available lesson slots','Check each student’s current goal and prepare exercises','Record attendance, progress and any fees due')
      };
      case 'service':return {
        crm:crm('Client appointments',['Enquiry','Booked','Confirmed','Completed','Rebooked'],'Service','Appointment time','Location','Preferences'),
        sheet:dates(),
        doc:doc('Booking confirmation','Hi [name], please confirm your appointment for [service].',
          '- When · [date and time]\n- Where · [location]\n- Duration · [time needed]\n- Fee · [amount and any deposit]',
          'If the time no longer works, please reply with an alternative.'),
        project:project('Upcoming appointments',incoming,'Check availability and confirm each appointment','Prepare the supplies needed for each service','Record payment and offer a follow-up appointment')
      };
      case 'flowers':
      case 'retail':{
        const florist=type==='flowers';
        return {
          crm:crm(florist?'Bouquet customers':'Customer orders',['Enquiry','Ordered','Paid','Packed','Fulfilled'],'Last order','Preferred items','Next occasion','Contact permission'),
          sheet:stock(),
          doc:doc('Supplier order','Supplier · [name]\nRequested delivery · [date and place]',
            florist?'## Flowers and supplies\n- [Variety, colour, stem count and quoted cost]\n- [Wrapping and accessories]':'## Items\n- [SKU, variant, quantity and quoted unit cost]',
            'Please confirm stock, delivery charges and the total before dispatch.'),
          project:project(florist?'Flower stock and orders':'Stock and fulfilment',
            florist?'Count usable stems and note any wastage':'Count stock by item and variant',
            'Match reservations to current stock','Compare supplier costs and prepare the reorder list','Reconcile fulfilled orders with the remaining stock')
        };
      }
      case 'cafe':return {
        crm:crm('Group orders',['Enquiry','Quoted','Confirmed','Preparing','Fulfilled'],'Event date','Order details','Number of servings','Collection or delivery'),
        sheet:sheet('Menu costs and prices','Menu item','Batch cost','Servings','Cost per serving','Packaging','Selling price','Margin'),
        doc:doc('Shift handover','Date · [shift]\nPrepared by · [name]','## Before opening\n- Check stock and prep quantities\n- Review confirmed orders',
          '## At close\n- Record sales and wastage\n- List items to restock\n- Flag orders for the next shift'),
        project:project('Menu and daily prep','Check ingredient prices and portion sizes','Review menu prices against costs','Confirm pre-orders and update the prep list')
      };
      default:return {
        crm:crm('Customer enquiries',['New','Contacted','Quoted','Confirmed','Completed'],'Request','Source','Next step'),
        sheet:sheet('Sales and payments','Date','Customer','Item or service','Amount','Paid','Balance','Due date'),
        doc:followUp(),
        project:project('Customer follow-ups',incoming,'List what each customer needs and agree on a next step','Set a follow-up date for unanswered requests')
      };
    }
  }
  function plan(value){
    const input=String(value??'').trim();
    const source=(window.BKSecrets?.scrub(input).text??input).slice(0,3000).replace(/[\ud800-\udbff]$/, '');
    const {positive,omitted:omit}=preferences(source);
    const p={...profile(positive),description:source};
    // Prefer a trade to a generic word like “shop” and the first trade
    // when a description also mentions what the owner's customers do.
    const search=positive.normalize('NFD').replace(/\p{M}/gu,'');
    let [type,fallback]=['other','My business'], firstMatch=Infinity;
    for(const [id,label,re] of types){
      const index=search.search(re);
      if(index<0||index>=firstMatch||(id==='retail'&&type!=='other'))continue;
      [type,fallback,firstMatch]=[id,label,index];
    }
    const name=businessName(source,type==='bakery'&&/home|rumah/i.test(source)?'Home bakery':fallback);
    const base=kit(type,p);
    const sheets=[base.sheet],docs=[base.doc],projects=[base.project],designs=[];
    const add=(group,entry)=>{if(group.length<2&&!group.some(x=>(x.title||x.name)===(entry.title||entry.name)))group.push(entry)};
    const priorities=positive;
    const cost=/\b(?:costs?|costing|expenses?|spending|budget|kos|belanja|perbelanjaan|bajet)\b/i.test(priorities);
    const inventory=/\b(?:stock|inventory|restock|stok|inventori)\b/i.test(priorities);
    const invoice=/\b(?:invoices?|invoicing|invois|bills?|quotes?|quotations?|sebut harga)\b/i.test(priorities);
    const feedback=/\b(?:feedback|revisions?|sign.off|approvals?|maklum balas)\b/i.test(priorities);
    const repeat=/\b(?:repeat|returning|retention|loyalty|re-?book|pelanggan tetap)\b/i.test(priorities);
    const balance=/\b(?:payments?|outstanding|overdue|invoices?|invoicing|invois|bayaran|tunggakan)\b/i.test(priorities);
    const marketing=/\b(?:marketing|promotion|social posts?|social media|poster|banner|flyer|campaign|promo|pemasaran|promosi)\b/i.test(positive);
    if(type==='other'&&(inventory||invoice||cost)){
      sheets[0]=inventory?stock():invoice?invoices():money();
      projects[0]=inventory?project('Restock products','Count available stock','Compare current supplier costs','Make a reorder list for low stock'):
        invoice?payment():project('Weekly expenses','Collect the receipts for this week','Group expenses by supplier and category','Check totals against the payments made');
    }
    if(inventory)add(sheets,stock());
    if(cost&&!inventory&&!['retail','flowers'].includes(type))add(sheets,money());
    if(invoice){add(sheets,invoices());add(docs,quote())}
    if(feedback){add(docs,review());add(projects,approval())}
    if(repeat){add(projects,retention());add(docs,followUp())}
    if(/\b(?:delivery|deliveries|dispatch|penghantaran|hantar)\b/i.test(priorities))add(projects,delivery());
    if(balance)add(projects,payment());
    if(marketing){
      add(projects,project('Prepare a promotion','Choose one offer and audience','Prepare the artwork and caption','Check the details and choose a publishing date'));
    }
    if(!omit.designs&&(marketing||/\b(?:designs?|artwork|graphic|lukis|reka bentuk)\b/i.test(p.goal)||['bakery','cafe','flowers','retail'].includes(type))){
      const title=type==='cafe'?'Menu board':type==='bakery'?'Bakery order card':type==='flowers'?'Bouquet collection':'Product or service spotlight';
      designs.push({title,headline:name,subtitle:line(p.offer||'Enquire for details',140)});
    }
    return {name,profile:p,crm:omit.crm?null:base.crm,sheets:omit.sheets?[]:sheets,docs:omit.docs?[]:docs,
      projects:omit.projects?[]:projects,designs};
  }
  return {plan};
})();
