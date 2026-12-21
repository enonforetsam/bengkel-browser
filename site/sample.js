// Standalone demo. All edits live in this page and never access workshop data.
(() => {
  const demo = document.querySelector('#demo');
  const sample = demo.querySelector('#sample');
  const message = demo.querySelector('#feedback');
  const progress = demo.querySelector('#demo-progress');
  const detail = document.querySelector('#card-detail');
  const names = ['Ideas','To do','Doing','Done'];
  const states = ['lightbulb','circle-dashed','circle-dot','circle-check'];
  const moves = ['Make task','Start','Finish','Reopen'];
  const icons = ['arrow-down','arrow-right','check','rotate-ccw'];
  // Fictional, self-contained projects. Each topic links to card indices in its own board.
  const projects = {
    student: {
      title:'Study Hub', subtitle:'Urban planning', badge:'/emojis/bookworm.png', pack:'student', centre:'Study Hub',
      heading:'Kuala Lumpur after dark',
      intro:'How does the walk from the train station change after sunset? Compare two streets for Friday’s urban planning seminar.',
      days:['Wednesday','Thursday','Friday'],
      cards:[
        {
          title:'Map the walk home', state:0, tag:'Fieldwork', day:0,
          excerpt:'Trace two routes from Pasar Seni station.',
          brief:'Walk both routes with a classmate. Mark crossings, streetlights and places where the pavement ends.',
          steps:['Print a street map','Measure each walk','Mark the crossings'], done:1
        },
        {
          title:'Interview night vendors', state:0, tag:'Research', day:1,
          excerpt:'Ask how the street changes after sunset.',
          brief:'Ask two stall owners where customers gather after dark. Check if they are happy to be quoted in the report.',
          steps:['Draft two questions','Ask for permission','Write up the answers'], done:0
        },
        {
          title:'Make a photo essay', state:0, tag:'Seminar', day:2,
          excerpt:'Pair daytime photos with the same views at night.',
          brief:'Pick three places on the route that look different after sunset. Put each pair on a slide with a one-line observation.',
          steps:['Choose three pairs','Add captions','Check slide order'], done:0
        },
        {
          title:'Compare the two routes', state:1, tag:'Analysis', day:1,
          excerpt:'Plot walking time against lighting.',
          brief:'Compare walking time, working lights and crossings for both routes. Add the chart to the report.',
          steps:['Enter walking times','Count lights','Label the axes'], done:1
        },
        {
          title:'Rehearse the presentation', state:1, tag:'Seminar', day:2,
          brief:'Allow four minutes for the fieldwork and one minute for questions.',
          steps:['Time the first run','Check the closing slide'], done:0
        },
        {
          title:'Draft the field report', state:2, tag:'Assignment', day:1, cover:'/art/urban.svg',
          brief:'Open with the difference between the two walks. Include your route map, photos and one quote from the interviews.',
          steps:['Set the research question','Design the cover','Write the findings','Check references'], done:2
        },
        {
          title:'Collect night photographs', state:3, tag:'Fieldwork', day:0, cover:'/art/skyline.svg',
          brief:'The contact sheet includes street corners, lit walkways and a skyline view for the opening slide.',
          steps:['Plan the shots','Photograph the route','Sort by location'], done:3
        },
        {
          title:'Summarise the readings', state:3, tag:'Research', day:0,
          brief:'Two papers on lighting and pedestrian traffic give us a starting point for the field observations.',
          steps:['Note key findings','Save citations'], done:2
        }
      ],
      topics:[
        {title:'Fieldwork', ids:[0,6], note:'Keep the map and photographs together so each observation has a location.'},
        {title:'Research and writing', ids:[7,1,3,5], note:'Compare the readings with the interviews and timed walks.'},
        {title:'Friday seminar', ids:[2,4], note:'Use the paired photos to tell the story in five minutes.'}
      ]
    },
    entrepreneur: {
      title:'Founder HQ', subtitle:'Ruang · Beta launch', badge:'/emojis/prototype.png', pack:'startup', centre:'Founder HQ',
      heading:'Ruang’s first campus launch',
      intro:'Ruang helps students book a study room between classes. This week we want five groups to complete a booking without our help.',
      days:['Monday','Tuesday','Wednesday'],
      cards:[
        {
          title:'Test a referral perk', state:0, tag:'Growth', day:2,
          excerpt:'Offer an extra hour for inviting a study group.',
          brief:'Try the offer with one library partner and compare completed bookings with the standard invite.',
          steps:['Agree on the offer','Draft the invite','Count new bookings'], done:0
        },
        {
          title:'Run a campus demo', state:0, tag:'Launch', day:1,
          excerpt:'Let students book a room between lectures.',
          brief:'Set up a table by the library. Give students a QR code and watch where they pause in the booking flow.',
          steps:['Book a table','Print the QR code','Recruit five groups'], done:1
        },
        {
          title:'Try a waitlist', state:0, tag:'Product', day:2,
          excerpt:'Notify the next group when a room opens up.',
          brief:'Mock up the full-room state and ask testers how long they would be willing to wait.',
          steps:['Sketch the sign-up','Draft a notification','Watch a tester'], done:0
        },
        {
          title:'Invite the first 20 testers', state:1, tag:'Launch', day:1,
          excerpt:'Start with two campus societies.',
          brief:'Send the private beta link to the two society leads. Invite ten people from each group.',
          steps:['Confirm the two leads','Prepare invites','Track replies'], done:1
        },
        {
          title:'Follow up with the library', state:1, tag:'Partners', day:2,
          brief:'Check room availability for next week and agree on a pilot review date.',
          steps:['Share feedback','Confirm the next session'], done:0
        },
        {
          title:'Build the launch page', state:2, tag:'Brand', day:1, cover:'/art/ruang.svg',
          brief:'Explain how Ruang finds a free study room. Show the booking screen and give students a way to join the beta.',
          steps:['Choose the logo','Write the headline','Add the beta form','Test on a phone'], done:2
        },
        {
          title:'Prototype room booking', state:3, tag:'Product', day:0, cover:'/art/booking.svg',
          brief:'The prototype lets a group pick a room, select an available time and confirm a booking.',
          steps:['Draw the room list','Add available slots','Test confirmation'], done:3
        },
        {
          title:'Interview eight students', state:2, tag:'Research', day:0,
          brief:'Students needed a quick answer to one question. Which room is free before the next lecture?',
          steps:['Talk to study groups','Summarise common problems','Share notes with the team'], done:2
        }
      ],
      topics:[
        {title:'Product research', ids:[7,6,2], note:'Check whether groups can find an open room and book it independently.'},
        {title:'Beta launch', ids:[5,3,1], note:'Use the campus demo and society invites to recruit the first testers.'},
        {title:'Growth and partners', ids:[4,0], note:'Ask the library about extending the pilot and testing referrals.'}
      ]
    },
    small: {
      title:'Kopi Club', subtitle:'Saturday pop-up', badge:'/emojis/kopi.png', pack:'shop', centre:'Operations Hub',
      heading:'Saturday at the bookshop',
      intro:'We’re serving kopi and kuih from nine until noon. Open a linked card to update the plan.',
      days:['Thursday','Friday','Saturday'],
      cards:[
        {
          title: 'Pair kopi with kuih', state: 0, tag: 'Menu', day: 1,
          excerpt: 'Kopi and two slices of kuih lapis for RM8.',
          brief: 'Try a breakfast set for RM8. Serve two slices of kuih lapis with a hot kopi on a banana leaf.',
          steps: ['Call the bakery', 'Order 20 slices', 'Taste the pairing'], done: 1
        },
        {
          title: 'Make a stamp card', state: 0, tag: 'Loyalty', day: 1,
          excerpt: 'Seven stamps on a bookmark earn a free drink.',
          brief: 'Give regulars a stamp card that doubles as a bookmark. Collect seven stamps and the eighth drink is on us.',
          steps: ['Sketch a coffee bean stamp', 'Test the ink on card stock', 'Cut 30 bookmarks'], done: 0
        },
        {
          title: 'Take pre-orders', state: 0, tag: 'Orders', day: 2,
          excerpt: 'Reserve breakfast sets for early pickup.',
          brief: 'Take up to 20 orders before Friday. Confirm the number of breakfast sets with the bakery and label each bag for pickup.',
          steps: ['Set an order limit', 'Send the final count', 'Label pickup bags'], done: 0
        },
        {
          title: 'Print the counter menu', state: 1, tag: 'Menu', day: 1,
          excerpt: 'Two A5 copies on cream stock.',
          brief: 'Print two A5 menus on warm cream paper. Put one beside the till and one by the bookshop door.',
          steps: ['Check prices against the list', 'Print two copies', 'Fit them in the stands'], done: 1
        },
        {
          title: 'Restock ice and cups', state: 1, tag: 'Supplies', day: 2,
          brief: 'Collect supplies on the way to the bookshop. Keep the ice in the blue cooler under the counter.',
          steps: ['Buy 50 cups with lids', 'Collect two bags of ice'], done: 0
        },
        {
          title: 'Draw the window sign', state: 2, tag: 'Design', day: 1, cover: '/art/sign.svg',
          brief: 'Set the name across 900 mm of glass. Check the lettering from across the street before painting the inside of the window.',
          steps: ['Measure the front window', 'Proof the lettering at full size', 'Trace the design on glass', 'Check it from the street'], done: 2
        },
        {
          title: 'Confirm the bookshop spot', state: 3, tag: 'Venue', day: 0, cover: '/art/bookshop.svg',
          brief: 'The bookseller saved us the front window for Saturday morning. Set up at eight and serve from nine until noon.',
          steps: ['Agree on opening hours', 'Measure the front counter', 'Find a socket for the kettle'], done: 3
        },
        {
          title: 'Set drink prices', state: 3, tag: 'Menu', day: 0,
          brief: 'Kopi is RM4, kopi ais is RM5 and teh is RM3. Keep the prices in whole ringgit for quick change.',
          steps: ['Check the cost per cup', 'Send prices to the printer'], done: 2
        }
      ],
      topics:[
        { title:'Menu and pricing', ids:[0,7,3], note:'Try a breakfast set for RM8. Confirm prices before the menu goes to print.' },
        { title:'At the bookshop', ids:[6,5,4], note:'Set up by the front window at eight. Check the lettering from across the street.' },
        { title:'For regulars', ids:[1,2], note:'Give readers a reason to return, with advance orders and a stamp card.' }
      ]
    }
  };
  const resetCards = project => project.cards.map((c,id) => ({
    ...c, id, checked: c.steps.map((_,i) => i < c.done)
  }));
  const boards = new Map();
  const narrow = matchMedia('(max-width: 760px)');
  const board = demo.querySelector('#demo-board');
  const windowBox = demo.querySelector('.window');
  const centreLink = demo.querySelector('#open-centre');
  const centreButtons = demo.querySelectorAll('[data-centre]');
  const classic = document.querySelector('#classic-samples');
  const hack = document.querySelector('#hack');
  const switches = demo.querySelectorAll('.compact button');
  let centre, project, cards, view, drag = null, didDrag = false;
  // A shared demo link selects a project, never any of the visitor’s edits.
  const requested = new URLSearchParams(location.search).get('demo');
  const linkedCentre = Object.hasOwn(projects, requested) ? requested : null;
  let desktopCentre = linkedCentre || 'student';

  function selectCentre(key) {
    if (detail.open) detail.close();
    if (centre) boards.set(centre, {cards,view});
    centre = key;
    project = projects[key];
    const saved = boards.get(key);
    cards = saved?.cards ?? resetCards(project);
    view = saved?.view ?? 'board';
    for (const btn of centreButtons) btn.setAttribute('aria-pressed',String(btn.dataset.centre===key));
    const heading = board.querySelector('h2');
    const badge = heading.querySelector('.print-mark');
    badge.href = '/emojis/#'+project.pack;
    badge.title = 'Browse '+project.title+' emojis in a new tab';
    badge.setAttribute('aria-label',badge.title);
    badge.querySelector('img').src = project.badge;
    const subtitle = document.createElement('small');
    subtitle.textContent = project.subtitle;
    heading.querySelector('span').replaceChildren(project.title,subtitle);
    centreLink.href = '/workshop/#centre-'+key;
    centreLink.querySelector('span').textContent = 'Open '+project.centre;
    render();
  }

  // Both layouts use one board, so rotating a device never duplicates a project.
  function placeDemo() {
    if (narrow.matches) {
      classic.before(demo);
      windowBox.append(hack);
      hack.hidden = switches[1].getAttribute('aria-pressed') !== 'true';
      board.hidden = !hack.hidden;
      selectCentre(linkedCentre || 'small');
      switches[0].textContent = project.title + ' board';
    } else {
      const hero = document.querySelector('.hero');
      if (hero.nextElementSibling !== demo) hero.after(demo);
      if (hack.parentNode !== classic) classic.append(hack);
      board.hidden = hack.hidden = false;
      selectCentre(desktopCentre);
    }
  }

  const clamp = n => Math.min(1, Math.max(0,n));
  const svg = key => '<svg class="ic" aria-hidden="true"><use href="#i-'+key+'"/></svg>';

  // Practice timings stay on these two elements until reset or reload. No identifiers or storage.
  const started = new Map([[board, performance.now()], [hack, performance.now()]]);
  const clock = panel => Math.round(performance.now() - started.get(panel));
  const start = panel => {
    started.set(panel, performance.now());
    delete panel.dataset.firstMs;
    delete panel.dataset.omissionMs;
  };
  const observer = new IntersectionObserver(entries => {
    if (!entries.some(e => e.isIntersecting)) return;
    if (!board.hidden && !board.dataset.firstMs) start(board);
    observer.disconnect();
  });
  observer.observe(board);
  for (const btn of centreButtons) btn.addEventListener('click', () => {
    desktopCentre = btn.dataset.centre;
    if (location.protocol === 'http:' || location.protocol === 'https:') {
      const url = new URL(location.href);
      url.searchParams.set('demo', desktopCentre);
      url.hash = 'demo';
      history.replaceState(history.state, '', url);
    }
    if (desktopCentre === centre) return;
    selectCentre(desktopCentre);
    start(board);
    message.textContent = 'Showing '+project.title+', '+project.subtitle+'.';
  });
  for (const btn of switches) btn.addEventListener('click', () => {
    const panel = document.getElementById(btn.getAttribute('aria-controls'));
    if (!panel.hidden) return;
    board.hidden = panel !== board;
    hack.hidden = panel !== hack;
    for (const b of switches) b.setAttribute('aria-pressed', String(b === btn));
    if (!panel.dataset.firstMs) start(panel);
    if (panel === board) connectors();
  });

  const checks = hack.querySelector('.checks');
  const initialChecks = checks.cloneNode(true);
  const results = {
    cutoff: 'Saturday · 16:00 MYT',
    video: '1:58 · Within the 2:00 limit',
    code: 'Public code repo added to sample'
  };
  hack.addEventListener('click', e => {
    if (e.target.closest('[data-retry]')) {
      start(hack);
      checks.replaceChildren(...initialChecks.cloneNode(true).childNodes);
      message.textContent = 'Hackathon checks reset.';
      return;
    }
    const btn = e.target.closest('[data-fix]');
    if (!btn || btn.disabled) return;
    const field = btn.dataset.fix;
    const status = checks.querySelector('#check-progress');
    if (field === 'slides') {
      status.textContent = 'The organisers asked for source code. Try the other link.';
      return;
    }
    const elapsed = clock(hack);
    if (!hack.dataset.firstMs) hack.dataset.firstMs = elapsed;
    if (field === 'code') hack.dataset.omissionMs = elapsed;
    const row = btn.closest('.checks > div');
    row.querySelector('p').textContent = results[field];
    row.classList.add('fixed');
    if (field === 'code') row.querySelector('[data-fix="slides"]').hidden = true;
    btn.innerHTML = svg('check') + ' Fixed';
    btn.disabled = true;
    const left = checks.querySelectorAll(':scope > div:not(.fixed)').length;
    status.textContent = results[field] + '. ' + (left ? left + (left === 1 ? ' check left.' : ' checks left.') :
      'All checks passed in this sample. Nothing was submitted.');
    if (!e.detail) (checks.querySelector('button:enabled:not([hidden])') || hack.querySelector('a')).focus();
  });

  function artwork(c) {
    if (!c.cover) return '';
    return '<img class="cover" width="600" height="212" src="'+c.cover+'" draggable="false" alt="">';
  }
  function count(c) {
    return c.checked.filter(Boolean).length + '/' + c.steps.length;
  }
  function card(c, compact = false) {
    const {id, title, state} = c;
    const description = c.excerpt && !compact ? '<span class="excerpt">'+c.excerpt+'</span>' : '';
    const open = '<button data-open aria-haspopup="dialog" aria-label="Open '+title+'">'+artwork(c)+'<b>'+title+'</b>'+description+'</button>';
    const action = '<button '+(state ? 'data-advance' : 'data-promote')+' aria-label="'+moves[state]+' '+title+'">'+
      moves[state]+svg(icons[state])+'</button>';
    if (!state) {
      return '<article data-card="'+id+'" class="paper '+['sky','mint','lilac'][id]+'">'+open+
        '<div class="note-tools"><span class="note-tag">'+c.tag+'</span>'+action+'<span class="grip" aria-hidden="true">'+svg('grip-vertical')+'</span></div></article>';
    }
    const label = compact ? svg(states[state])+names[state] : svg('calendar-days')+project.days[c.day].slice(0,3);
    return '<article data-card="'+id+'" class="task state-'+state+'">'+open+
      '<div class="work-meta"><span class="stage">'+label+'</span><span class="tally">'+svg('square-check')+
      '<span data-count>'+count(c)+'</span><span class="sr"> checklist items complete</span></span>'+action+'</div></article>';
  }
  function group(n) {
    const items = cards.filter(c=>c.state===n);
    return '<section class="lane" data-lane="'+n+'"><h3>'+svg(states[n])+names[n]+'<small>'+items.length+'</small></h3>'+
      (items.map(c=>card(c)).join('') || '<p class="empty">Drop a card here</p>')+'</section>';
  }
  function timeline() {
    return '<div class="dates">'+project.days.map((day,index) => {
      const items = cards.filter(c=>c.state && c.day===index);
      return items.length ? '<section><h3>'+svg('calendar-days')+day+'</h3>'+items.map(c=>card(c,true)).join('')+'</section>' : '';
    }).join('')+'</div>';
  }

  // Notes and the connection map point to the same cards used by the other views.
  function linkedCard(id) {
    const c = cards[id];
    return '<div class="linked state-'+c.state+'" data-card="'+id+'">'+
      '<button data-open aria-haspopup="dialog"><b>'+c.title+'</b><span>'+svg(states[c.state])+names[c.state]+
      ' · <span data-count>'+count(c)+'</span><span class="sr"> checklist items complete</span></span></button></div>';
  }
  function projectNotes() {
    return '<article class="demo-wiki"><h3>'+project.heading+'</h3>'+
      '<p>'+project.intro+'</p>'+
      project.topics.map(t=>'<section><h4>'+t.title+'</h4><p>'+t.note+'</p>'+t.ids.map(linkedCard).join('')+'</section>').join('')+
      '</article>';
  }
  function projectGraph() {
    return '<div class="demo-graph"><h3>'+project.title+'</h3><div class="branches">'+
      project.topics.map(t=>'<section><h4>'+t.title+'</h4>'+t.ids.map(linkedCard).join('')+'</section>').join('')+
      '</div></div>';
  }

  function openDetail(c) {
    const date = c.state ? svg('calendar-days')+project.days[c.day] : '';
    detail.dataset.id = c.id;
    detail.querySelector('.detail-body').innerHTML =
      '<div class="detail-bar">'+svg(states[c.state])+names[c.state]+'<span>·</span>'+c.tag+'<span class="due">'+date+'</span></div>'+
      (c.cover ? '<div class="detail-art">'+artwork(c)+'</div>' : '')+
      '<h2 id="detail-title">'+c.title+'</h2><p>'+c.brief+'</p>'+
      '<div class="checklist"><h3>Checklist <span data-count>'+count(c)+'</span></h3>'+
      c.steps.map((text,i)=>'<label><input type="checkbox" data-step-id="'+i+'"'+(c.checked[i]?' checked':'')+
        '><span>'+text+'</span></label>').join('')+'</div>';
    detail.querySelector('[data-move]').innerHTML = moves[c.state]+svg(icons[c.state]);
    detail.showModal();
  }
  detail.addEventListener('change',e => {
    if (!e.target.matches('[data-step-id]')) return;
    const c = cards[detail.dataset.id];
    c.checked[e.target.dataset.stepId] = e.target.checked;
    detail.querySelector('[data-count]').textContent = count(c);
    const tally = sample.querySelector('[data-card="'+c.id+'"] [data-count]');
    if (tally) tally.textContent = count(c);
  });
  detail.addEventListener('click',e => {
    if (e.target.closest('[data-move]')) {
      const c = cards[detail.dataset.id];
      detail.close();
      advance(c, true);
    } else if (e.target.closest('[data-close]') || e.target===detail) {
      detail.close();
    }
  });

  // Plane coordinates are stored as ratios of the available travel on each axis.
  function connectors(){
    const plane=sample.querySelector('.plane');
    if(!plane)return;
    const fan=plane.querySelector('svg.fan');
    const notes=plane.querySelectorAll('.paper');
    const w=plane.clientWidth,h=plane.clientHeight;
    if(!w||!h)return;
    const compact=matchMedia('(max-width: 600px)').matches;
    const hub=plane.querySelector('.hub');
    const sx=w/2, sy=hub.offsetTop+hub.offsetHeight/2;
    const paths=[];
    notes.forEach((node,i)=>{
      const c=cards[node.dataset.card];
      const x=(c.x??(notes.length === 1 ? .5 : i/(notes.length-1)*.92+.04))*(w-node.offsetWidth);
      const y=(c.y??(compact ? .04+i*.32 : (i===1 ? .32 : .08)))*(h-node.offsetHeight);
      node.style.left=x+'px';node.style.top=y+'px';
      const ex=x+node.offsetWidth/2,ey=y+node.offsetHeight/2;
      paths.push('<path d="M'+sx+' '+sy+' C '+sx+' '+(sy-72)+','+ex+' '+(ey+90)+','+ex+' '+ey+'"/>');
    });
    fan.innerHTML=paths.join('');
  }
  const resize = new ResizeObserver(connectors);
  function render() {
    resize.disconnect();
    const ideas = cards.filter(c=>!c.state);
    const free = view==='canvas' && ideas.length;
    const completed = cards.filter(c=>c.state===3).length;
    progress.textContent = completed+' of '+(cards.length-ideas.length)+' done';
    const helper = view==='timeline' ? 'Tasks grouped by due date' : 'Open a card or drag a note into a column';
    const tip = !ideas.length ? 'All ideas are on the board' : 'Tap a card for details';
    const tools = view==='canvas'
      ? '<a class="open-canvas" href="/app/#/canvas">Open full canvas '+svg('arrow-up-right')+'</a>'
      : '<p><span>'+(ideas.length?helper:tip)+'</span><span>'+tip+'</span></p>';
    const label = '<div class="ideas-label"><h3>Ideas<small>'+ideas.length+'</small></h3>'+tools+'</div>';
    const connections = '<svg aria-hidden="true" class="fan"></svg><div class="hub">'+project.title+'</div>';
    sample.classList.toggle('by-date', view==='timeline');
    if (view==='wiki') sample.innerHTML = projectNotes();
    else if (view==='graph') sample.innerHTML = projectGraph();
    else sample.innerHTML = label+'<div class="'+(free?'plane':'stickies')+'">'+(free?connections:'')+ideas.map(c=>card(c)).join('')+'</div>'+
      (view==='timeline'?timeline():'<div class="columns">'+[1,2,3].map(group).join('')+'</div>');
    if (free) {
      connectors();
      resize.observe(sample.querySelector('.plane'));
    }
    for (const btn of demo.querySelectorAll('[data-view]')) {
      btn.setAttribute('aria-pressed',String(btn.dataset.view===view));
    }
  }
  function advance(c, focus) {
    moveCard(c.id, c.state===3 ? 1 : c.state+1, focus);
  }
  function moveCard(id,dest,focus=false) {
    const c = cards[id];
    if (c.state===dest) return;
    if (!c.state && dest === 1 && !board.dataset.firstMs) board.dataset.firstMs = clock(board);
    c.state = dest;
    render();
    const moved = sample.querySelector('[data-card="'+id+'"]');
    moved.classList.add('arrived');
    message.textContent = c.title+' moved to '+names[dest]+'.';
    if (focus) (moved.querySelector('[data-advance]') || moved.querySelector('[data-open]')).focus();
  }
  demo.addEventListener('click',e=>{
    const btn = e.target.closest('button');
    if (btn?.hasAttribute('data-reset')) {
      view = 'board';
      start(board);
      cards = resetCards(project);
      render();
      message.textContent = 'Sample reset.';
      return;
    }
    if (btn?.dataset.view) {
      view = btn.dataset.view;
      render();
      message.textContent = 'Showing '+view+'.';
      return;
    }
    const item = e.target.closest('[data-card]');
    if (!item || (e.detail && didDrag)) return;
    const c = cards[item.dataset.card];
    if (btn?.matches('[data-advance],[data-promote]')) {
      advance(c, e.detail===0);
    } else {
      openDetail(c);
    }
  });
  function position(node,x,y) {
    const card=cards[node.dataset.card],parent=node.parentNode;
    card.x=clamp(x/Math.max(1,parent.clientWidth-node.offsetWidth));
    card.y=clamp(y/Math.max(1,parent.clientHeight-node.offsetHeight));
    connectors();
  }
  sample.addEventListener('keydown',e=>{
    const node=e.target.closest('.plane .paper');
    const change={ArrowLeft:[-12,0],ArrowRight:[12,0],ArrowUp:[0,-12],ArrowDown:[0,12]}[e.key];
    if(!node||!change)return;
    e.preventDefault();
    position(node,node.offsetLeft+change[0],node.offsetTop+change[1]);
  });
  sample.addEventListener('pointerdown',e=>{
    didDrag=false;
    const item=e.target.closest('[data-card]');
    if(!item||e.button!==0||!e.isPrimary||e.target.closest('[data-promote],[data-advance]')||
      (view!=='board' && view!=='canvas')||
      (e.pointerType==='touch'&&!e.target.closest('.grip,.plane .paper')))return;
    const rect=item.getBoundingClientRect();
    drag={item,id:e.pointerId,x:e.clientX,y:e.clientY,ox:rect.left-e.clientX,oy:rect.top-e.clientY};
  });
  document.addEventListener('pointermove',e=>{
    if(!drag||e.pointerId!==drag.id)return;
    const d=drag;
    if(!d.ghost){
      if(Math.hypot(e.clientX-d.x,e.clientY-d.y)<5)return;
      // Delay capture so ordinary taps focus the button that opens the detail dialog.
      didDrag=true;
      d.item.setPointerCapture(e.pointerId);
      d.ghost=d.item.cloneNode(true);
      d.ghost.removeAttribute('data-card');
      d.ghost.classList.add('floating');
      d.ghost.style.width=d.item.offsetWidth+'px';
      d.ghost.inert=true;
      document.body.append(d.ghost);
      d.item.classList.add('held');
    }
    d.ghost.style.left=e.clientX+d.ox+'px';
    d.ghost.style.top=e.clientY+d.oy+'px';
    const lane=document.elementFromPoint(e.clientX,e.clientY)?.closest('[data-lane]');
    if(lane!==d.lane){d.lane?.classList.remove('target');d.lane=lane;lane?.classList.add('target')}
  });
  function end(e){
    if(!drag||drag.id!==e.pointerId)return;
    if(e.type==='lostpointercapture' && e.target!==drag.item)return;
    const d=drag;drag=null;
    d.ghost?.remove();d.lane?.classList.remove('target');d.item.classList.remove('held');
    if(e.type!=='pointerup'||!d.ghost)return;
    const zone=document.elementFromPoint(e.clientX,e.clientY);
    const lane=zone?.closest('[data-lane]');
    if(lane)moveCard(+d.item.dataset.card,+lane.dataset.lane);
    else if(zone?.closest('.plane')&&d.item.matches('.paper')){
      const r=d.item.parentNode.getBoundingClientRect();
      position(d.item,e.clientX+d.ox-r.left,e.clientY+d.oy-r.top);
    }
  }
  for(const type of ['pointerup','pointercancel','lostpointercapture'])document.addEventListener(type,end);
  narrow.addEventListener('change',placeDemo);
  placeDemo();
})();
