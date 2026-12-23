'use strict';
// Pure on-device interview. Only approved excerpts and answers enter the
// handoff. Keep question text and unused suggestions out of the proposal.
window.BKInterviewLocal = (() => {
  const labels = {offer:'Offer', customers:'Customers', channels:'Channels', goal:'Goal', workflow:'Workflow'};
  const topics = Object.keys(labels);

  function clean(value, limit) {
    if (typeof value !== 'string') return '';
    const scrubbed = window.BKSecrets?.scrub(value).text ?? value;
    return scrubbed.replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f\u200b\u202a-\u202e\u2066-\u2069\ufeff]/g, '')
      .replace(/(?:\b[a-z][a-z\d+.-]*:\/\/|\/\/|www\.|\b(?:mailto|tel|data|javascript):|\b(?:\d{1,3}\.){3}\d{1,3}\b)[^\s<>"']+/gi, ' ')
      .replace(/(^|[^\w@.-])(?:[\p{L}\d-]+\.)+[\p{L}]{2,}(?:[/?#:][^\s<>"]*)?/gu, '$1')
      .replace(/\(\s*\)/g, '').replace(/\s+/g, ' ').trim().slice(0, limit).replace(/[\ud800-\udbff]$/, '').trim();
  }

  function read(draft = {}) {
    const answers = {};
    for (const entry of (Array.isArray(draft.answers) ? draft.answers : []).slice(0, topics.length)) {
      if (topics.includes(entry?.topic)) answers[entry.topic] = clean(entry.answer, 240);
    }
    return {name:clean(draft.name, 80), site:clean(draft.websiteText, 900), answers};
  }

  function handoff({name, site, answers}) {
    const lines = [];
    if (name) lines.push('Business name: ' + name);
    for (const key of topics) if (answers[key]) lines.push(labels[key] + ': ' + answers[key]);
    if (site) lines.push('From the business site: ' + site);
    return lines.join('\n');
  }

  // A trade cue can personalise the questions without guessing a business name.
  const trades = [
    [/\b(?:bakery|baker|home baking|cakes?|bread|sourdough|cookies|pastries|kek|kuih|roti)\b/i,
      'bakery orders', ['Custom cakes','Bread and pastries','Cookies'],
      ['Families','Wedding planners','Cafés','Office teams'],
      ['Track deposits and balances','Plan delivery dates','Check weekly costs','Schedule bakes'],
      ['Enquiry → Deposit paid → Delivered','Order → Baking → Ready → Collected','Quoted → Paid → Baked → Delivered']],
    [/\b(?:photograph(?:y|ers?)?|photo ?shoots?|portraits?|wedding photos?|fotografi|jurugambar)\b/i,
      'shoot bookings', ['Wedding photography','Portrait photography','Product photography'],
      ['Couples','Families','Online shops','Event organisers'],
      ['Manage bookings','Track deposits and balances','Track editing and delivery','Follow up on quotes'],
      ['Enquiry → Booked → Shot → Delivered','Booked → Shot → Edited → Paid','Quoted → Deposit paid → Shoot → Gallery']],
    [/\b(?:design studio|designers?|graphic design|logo design|brand identit(?:y|ies)|branding|pereka grafik)\b/i,
      'design enquiries', ['Brand identities','Graphic design','Logo design'],
      ['Small businesses','New founders','Agencies','Online shops'],
      ['Follow up on quotes','Collect client feedback','Track invoices','Plan deadlines'],
      ['Brief → Quote → Design → Approval','Enquiry → Quoted → Approved → Paid','Draft → Feedback → Approved → Sent']],
    [/\b(?:tutors?|tutoring|tuition|lessons?|teaching|tuisyen|kelas)\b/i,
      'lesson bookings', ['Private lessons','Group tuition','Online tutoring'],
      ['Parents','Primary school pupils','Secondary students','Working adults'],
      ['Track fees','Organise lesson slots','Record attendance','Follow student progress'],
      ['Enquiry → Trial → Enrolled','Booked → Attended → Paid','Trial → Active → Completed']],
    [/\b(?:flowers?|florist|bouquets?|kedai bunga)\b/i,
      'bouquet orders', ['Custom bouquets','Wedding flowers','Flowers for events'],
      ['Gift buyers','Couples','Event planners','Offices'],
      ['Track stock and supplier costs','Plan deliveries','Manage repeat orders','Track deposits'],
      ['Enquiry → Paid → Arranged → Delivered','Order → Packed → Collected','Quoted → Confirmed → Delivered']],
    [/\b(?:cafes?|coffee|espresso|baristas?|kopi|kafe|restaurants?)\b/i,
      'food and drink orders', ['Coffee and snacks','Coffee catering','Café meals'],
      ['Walk-in customers','Office workers','Students','Event organisers'],
      ['Check menu costs','Plan stock orders','Manage pre-orders','Track repeat customers'],
      ['Order → Preparing → Ready','Booked → Prepared → Collected','Enquiry → Confirmed → Served → Paid']],
    [/\b(?:salons?|barbers?|haircuts?|spa|grooming|repairs?|cleaning|appointments?|janji ?temu)\b/i,
      'appointment requests', ['Salon appointments','Home cleaning','Repair services'],
      ['Local residents','Families','Offices','Returning clients'],
      ['Organise appointments','Track deposits','Manage repeat bookings','Collect payments'],
      ['Enquiry → Booked → Completed','Booked → Confirmed → Served → Paid','New → Scheduled → Done → Rebooked']],
    [/\b(?:retail|e-commerce|online shop|boutique|butik|kedai|clothing|jewellery)\b/i,
      'shop orders', ['Online retail','Clothing and accessories','Gifts and homeware'],
      ['Local shoppers','Gift buyers','Resellers','Small businesses'],
      ['Track stock and supplier costs','Organise deliveries','Track repeat customers','Check weekly sales'],
      ['Ordered → Paid → Packed → Sent','Paid → Packed → Delivered','Reserved → Ready → Collected']]
  ];
  const general = [null, 'enquiries', ['Custom cakes','Brand identities','Online retail','Private lessons'],
    ['Individuals','Families','Small businesses','Corporate clients'],
    ['Follow up on enquiries','Track payments','Organise orders','Manage stock'],
    ['New → Contacted → Won','Enquiry → Quote → Paid','Booked → Completed → Paid']];

  // Prefer the first specific trade in an answer over a customer's trade.
  function trade(text) {
    const simple = text.normalize('NFD').replace(/\p{M}/gu, '');
    let best = general, index = Infinity;
    for (const row of trades) {
      const at = simple.search(row[0]);
      if (at >= 0 && at < index) {best = row; index = at;}
    }
    return best;
  }

  // Accept explicit, complete sequences only. Invalid or ambiguous text stays
  // in the description for review and does not overwrite the template stages.
  function stages(text, workflow = false) {
    const marker = text.match(/\b(?:stages|pipeline|workflow|process|steps)\s*(?::|=|are\b|is\b)\s*(.+)/i);
    const raw = (marker?.[1] || text).replace(/[.!?]+$/, '').trim();
    const arrows = /\s*(?:[-=]+>|→|➜|⟶|>)\s*/;
    let list;
    if (arrows.test(raw)) list = raw.split(arrows);
    else if (/^1[.)]\s/.test(raw)) list = raw.slice(2).split(/\s+\d+[.)]\s+/);
    else if (workflow || marker) list = raw.split(/\s*(?:,\s*(?:then|and)\b|[,;]|\bthen\b)\s*/i);
    else return null;
    if (!marker && !arrows.test(raw) && /\b(?:amount|deadline|balance due date|fees?|costs?|dates?|prices?|contacts?|addresses)\b/i.test(raw)) return null;
    const names = list.map(s => s.trim());
    if (names.length < 2 || names.length > 8) return null;
    const seen = new Set();
    for (const name of names) {
      const normal = name.normalize('NFKC');
      const id = normal.toLowerCase().replace(/[\s_()\-‐‑–]+/g, '');
      if (!id || seen.has(id) || name.length > 50 || /^[=+@-]/.test(normal) ||
          /^(?:I |We |please |track |manage |need |want |no |skip )|[?!:]|\.\s/i.test(name)) return null;
      seen.add(id);
    }
    return names;
  }

  function facts({answers, site}) {
    const text = [answers.offer, site, answers.customers, answers.channels, answers.goal].filter(Boolean).join('\n');
    const local = window.BKBusinessLocal.plan(text);
    const inferred = local.profile;
    const pick = pattern => clean(text.match(pattern)?.[1], 240);
    // A short product heading can carry the offer even without a full sentence.
    const heading = site.split(/[.!?•|\n]/).map(part => part.trim().split(/\s+(?:for|via|through|to|untuk|in|di)\s+/i)[0])
      .find(part => part.length < 100 && !/^(?:contact|book|order|shop|welcome|our clients)\b/i.test(part) && trade(part) !== general);
    const offer = inferred.offer || pick(/\b(?:we do|we specialise in|we specialize in)\s+([^.!?\n]+?)(?=[.!?\n]|$|\s+(?:for|via|through|to)\s+)/i) || heading || '';
    const customer = inferred.customers || pick(/\b(?:we serve|our clients include|our customers include|for|kepada|untuk)\s+([^.!?\n]+?)(?=[.!?\n]|$|\s+(?:through|via|on|using|melalui)\s+)/i);
    // “Online shops” describes an audience, and “our website” on its own
    // says nothing about where an enquiry comes in.
    const channels = inferred.channels.split(', ').filter(channel => {
      if (channel === 'Online') return /\b(?:order|book|sell|buy|shop|contact|reservations?|sales|orders?|bookings?)\s+online\b|\bonline (?:orders?|sales|bookings?)\b/i.test(text);
      if (channel === 'Website') return /\b(?:via|on|from|through|using|our online)\s+(?:(?:the|our|my)\s+)?(?:web ?store|website|laman web)\b/i.test(text);
      return true;
    }).join(', ');
    const goal = pick(/\b(?:(?:we|I|saya|kami)\s+(?:need|want|hope|aim|perlu|nak|mahu)\s+(?:to\s+)?|(?:goal|priority|focus|matlamat)\s*(?:is|:)\s*)([^.!?\n]+)/i)
      || pick(/(?:^|[.!?\n])\s*((?:track|organise|manage|pantau|urus)\s+[^.!?\n]+)/i);
    const siteSteps = site.match(/\b(?:stages|pipeline|workflow|process|steps)\s*(?::|=|are\b|is\b)[^.?!]*[→>][^.?!]*/i);
    const sequence = stages(answers.workflow || '', true) ||
      Object.values(answers).map(value => stages(value)).find(Boolean) ||
      (siteSteps && stages(siteSteps[0]));
    return {
      offer:answers.offer || offer,
      customers:answers.customers || (/^(?:a quote|details|more|orders?|delivery|enquiries|bookings?|pick[- ]?up|collection|sale|prices?|custom orders?)\b/i.test(customer) ? '' : customer),
      channels:answers.channels || channels,
      goal:answers.goal || goal,
      workflow:sequence, noCRM:!local.crm
    };
  }

  function question(topic, question, suggestions) {
    return {topic, label:labels[topic], question, suggestions:[...suggestions]};
  }

  function next(draft) {
    if (draft?.answers?.length >= topics.length) return null;
    const data = read(draft);
    const known = facts(data);
    const topic = topics.find(key => !(key in data.answers) && !known[key]);
    if (!topic || (topic === 'workflow' && known.noCRM)) return null;
    const [,requests,offers,customers,goals,steps] = trade([known.offer, data.site, data.name].join('\n'));
    switch (topic) {
      case 'offer': return question(topic, 'What do you sell or do for customers?', offers);
      case 'customers': return question(topic, 'Who usually buys from you?', customers);
      case 'channels': return question(topic, 'Where do most of your ' + requests + ' come from?',
        ['WhatsApp','Instagram','Email','Walk-ins']);
      case 'goal': return question(topic, 'What’s hardest to keep track of right now?', goals);
      case 'workflow': {
        if (/deposit|balance|bayaran muka/i.test(known.goal)) {
          return question(topic, 'Which payment stages should we track for each order or booking?',
            ['Enquiry → Deposit paid → Paid in full','Deposit due → Part paid → Paid','Booked → Deposit paid → Settled']);
        }
        if (/feedback|approv|revision/i.test(known.goal)) {
          return question(topic, 'Which steps take a draft through client review?',
            ['Draft → Feedback → Approved','Proof → Changes → Signed off','Brief → Review → Approved → Sent']);
        }
        if (/invoic|payment|fees|bayaran/i.test(known.goal)) {
          return question(topic, 'Which stages do you use to follow a payment?',
            ['Quoted → Invoiced → Paid','Due → Part paid → Paid','Invoiced → Overdue → Paid']);
        }
        if (/stock|inventory|supplier|stok/i.test(known.goal)) {
          return question(topic, 'Which order stages affect how much stock is available?',
            ['Reserved → Paid → Packed → Delivered','Ordered → Packed → Collected','Reserved → Ready → Sold']);
        }
        return question(topic, 'Which stages should we track for your ' + requests + '?', steps);
      }
    }
  }

  function plan(draft) {
    const data = read(draft);
    const proposed = window.BKBusinessLocal.plan(handoff(data));
    const known = facts(data);
    if (data.name) {
      proposed.name = data.name;
      for (const design of proposed.designs) design.headline = data.name;
    }
    for (const key of ['offer', 'customers', 'channels', 'goal']) proposed.profile[key] = known[key];
    if (proposed.crm && known.workflow) proposed.crm.stages = known.workflow;
    return proposed;
  }
  return {next, description:draft => handoff(read(draft)), plan};
})();
