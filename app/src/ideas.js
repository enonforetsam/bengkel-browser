// Ideas use board-space pixels. The camera is local to this view, all document writes go through the workshop.
'use strict';
(() => {
  const W = 202, H = 110;
  // A figure is still a workshop card. Its extra geometry is only used on the free canvas.
  const figures = {
    rectangle: { label:'Rectangle', icon:'square', color:'butter', w:208, h:124 },
    ellipse: { label:'Ellipse', icon:'ellipse', color:'mint', w:194, h:138 },
    diamond: { label:'Diamond', icon:'diamond', color:'melon', w:210, h:162 },
    triangle: { label:'Triangle', icon:'triangle', color:'lilac', w:214, h:160 },
    text: { label:'Text', icon:'type', color:'butter', w:200, h:80 },
  };
  function dimensions(type, w, h) {
    const figure = figures[type];
    if (type==='page'||type==='file')return {w:Math.round(clamp(w,260,1600)),h:Math.round(clamp(h,188,1200))};
    const minWidth = figure ? 112 : 176;
    const minHeight = figure ? (type === 'text' ? 60 : 86) : (type === 'photo' ? 164 : H);
    return { w: Math.round(clamp(w,minWidth,1600)), h: Math.round(clamp(h,minHeight,1200)) };
  }
  const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
  const el = (tag, cls, ...children) => {
    const node = document.createElement(tag);
    node.className = cls;
    node.append(...children);
    return node;
  };
  const button = (cls, label, ...content) => {
    const b = el('button', cls, ...content);
    b.type = 'button';
    b.setAttribute('aria-label', label);
    b.title = label;
    return b;
  };
  function svg(tag, cls) {
    const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
    node.setAttribute('class', cls);
    return node;
  }
  function path(points, cls = '') {
    const node = svg('path', cls);
    node.setAttribute('d', 'M' + points.map(([x, y]) => x + ',' + y).join(' L'));
    return node;
  }
  function arrow(a, b) {
    const x = a.x + a.w / 2, y = a.y + a.h / 2;
    const dx = b.x + b.w / 2 - x, dy = b.y + b.h / 2 - y;
    const len = Math.hypot(dx, dy);
    if (!len) return [];
    const ux = dx / len, uy = dy / len;
    const inset = box => {
      const rx = 2 * ux / box.w, ry = 2 * uy / box.h;
      if (box.type === 'ellipse') return 1 / Math.hypot(rx,ry) + 4;
      if (box.type === 'diamond') return 1 / (Math.abs(rx)+Math.abs(ry)) + 4;
      if (box.type === 'triangle') {
        const y = box === a ? ry : -ry;
        return 1 / Math.max(y, 2*Math.abs(rx)-y) + 4;
      }
      return 1 / Math.max(Math.abs(rx), Math.abs(ry)) + 4;
    };
    const start = inset(a), end = len - inset(b);
    if (end < start) return [];
    const pt = (d, side = 0) => [x + d * ux - side * uy, y + d * uy + side * ux];
    return [pt(start), pt(end), pt(end - 9, 5), pt(end), pt(end - 9, -5)];
  }
  function touches(points, [x, y], radius) {
    return points.some(([bx, by], i) => {
      const [ax, ay] = points[i - 1] || points[i], dx = bx - ax, dy = by - ay;
      const t = clamp(((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1), 0, 1);
      return Math.hypot(ax + t * dx - x, ay + t * dy - y) <= radius;
    });
  }

  function mount(element, api) {
    const life = new AbortController(), { signal } = life;
    const on = (node, type, fn, opts) => node.addEventListener(type, fn, { ...opts, signal });
    const count = el('span', 'bki-count');
    const title = el('h2', 'bki-title', api.icon('lightbulb'), 'Ideas', count);
    const tools = el('div', 'bki-tools');
    tools.setAttribute('role', 'group');
    tools.setAttribute('aria-label', 'Idea tools');
    const zoomText = el('span', 'bki-zoom');
    const zoomTools = el('div', 'bki-camera');
    const chooser = el('div','bki-chooser');
    chooser.hidden = true;
    chooser.setAttribute('role','group');
    chooser.setAttribute('aria-label','Choose a shape');
    const head = el('div', 'bki-head', title, tools, chooser, zoomTools);
    const ink = svg('svg', 'bki-ink');
    ink.setAttribute('aria-hidden', 'true');
    const world = el('div', 'bki-world', ink);
    const hint = el('span', 'bki-hint');
    hint.setAttribute('role', 'status');
    const area = el('div', 'bki-area', world, hint);
    area.setAttribute('role', 'group');
    area.setAttribute('aria-label', 'Idea canvas');
    area.dataset.ideasDrop = '';
    const root = el('section', 'bki', head, area);
    element.replaceChildren(root);
    const laneRoot = root.closest('.ws-work') || element.parentNode;
    // Keep one board, including its listeners and task controls. Only its parent changes.
    const board = laneRoot.querySelector('.ws-board');
    const slot = document.createComment('board');
    const grip = button('bki-handle', 'Move task board', api.icon('grip-horizontal'), 'Task board');
    grip.title = 'Drag to move the board, or use the arrow keys';
    const frame = el('div', 'bki-frame', grip);
    frame.dataset.canvasBoard = '';
    let freeMode = false, boardPos = null, initialBoard = null, pinch = null;
    const controls = {};
    const messages = {
      select: '', pan: 'Drag to pan', multi: 'Select ideas or drag a box',
      relation:'Choose the first card', branch:'Choose a card to branch from', linked:'Choose a source for the new task',
      layout:'Choose a parent to arrange its branches', fold:'Choose a parent to hide or show its branches',
      impact:'Choose a card to see what it affects',
      vote:'Tap cards to place dots. Escape or Select to stop.', unvote:'Tap a card to remove a dot',
      connect: 'Choose the first idea', pen: 'Draw on the canvas', erase: 'Erase drawings or arrows',
    };
    const addTool = (key, glyph, label, text = '') => {
      const b = button('bki-btn', label, api.icon(glyph), text);
      b.dataset.tool = key;
      (['out','in','fit','expand','overview'].includes(key) ? zoomTools : tools).append(b);
      controls[key] = b;
      on(b, 'click', () => tool(key));
    };
    addTool('select', 'mouse-pointer-2', 'Select and move');
    addTool('pan', 'hand', 'Pan canvas');
    addTool('multi', 'square-dashed', 'Select multiple ideas', 'Multi-select');
    addTool('tools','layers','Canvas tools','Tools');
    controls.tools.setAttribute('aria-expanded','false');
    addTool('note', 'sticky-note', 'Add sticky note');
    addTool('shapes', 'shapes', 'Shapes and text');
    addTool('image', 'image', 'Add image');
    addTool('file', 'paperclip', 'Add file');
    if(api.pinNote){
      addTool('page','notebook-pen','Pin a page to canvas');
      controls.page.classList.add('bki-insert');
    }
    if(api.research){addTool('research','book-open','Open research library');controls.research.classList.add('bki-insert')}
    addTool('connect', 'move-up-right', 'Connect ideas');
    addTool('relation','workflow','Relationship');
    addTool('pen', 'pencil', 'Draw');
    addTool('erase', 'eraser', 'Erase drawings and connections');
    addTool('out', 'minus', 'Zoom out');
    zoomTools.append(zoomText);
    addTool('in', 'plus', 'Zoom in');
    addTool('fit', 'focus', 'Fit all');
    addTool('overview','map','Toggle minimap');
    controls.overview.setAttribute('aria-pressed','false');
    addTool('expand', 'maximize', 'Expand canvas');

    for (const key of ['note','shapes','image','file','tools','relation','overview']) controls[key].classList.add('bki-insert');
    controls.shapes.setAttribute('aria-expanded','false');
    function closeChooser() {
      chooser.hidden = true;
      controls.shapes.setAttribute('aria-expanded','false');
    }
    let shapeKind = 'rectangle';
    function chooseShape(kind) {
      closeChooser();
      shapeKind = kind;
      setMode('shape');
      area.focus({ preventScroll:true });
    }
    for (const [kind,spec] of Object.entries(figures)) {
      const b = button('bki-choice',spec.label,api.icon(spec.icon),spec.label);
      b.dataset.shapeTool = kind;
      chooser.append(b);
      on(b,'click',() => chooseShape(kind));
    }
    on(document, 'pointerdown', e => {
      if (!chooser.hidden && !chooser.contains(e.target) && !controls.shapes.contains(e.target)) closeChooser();
    });
    on(head,'focusout',e => {
      if (e.relatedTarget && !head.contains(e.relatedTarget)) closeChooser();
    });

    let snapshot = { cards: [], canvas: {} }, boxes = new Map(), selected = new Set();
    let mode = 'select', source = null, full = false, list = false, action = null, suppress = false;
    let zoom = 1, tx = 0, ty = 0, autoFit = true, busy = false;
    const anchors = new Map();
    let lines = [], drawings = [], projected = [], parallel = new Map();
    const links = () => lines;
    const strokes = () => drawings;
    // Frames and groups refer to the same physical cards as the board. A frame
    // includes objects by centre point, so dropping a card in or out just works.
    const regionLayer = el('div','bki-regions');
    world.prepend(regionLayer);
    const minimap = button('bki-map','Canvas overview. Click to centre or use arrow keys.');
    minimap.hidden = true;
    root.append(minimap);
    const panel = el('div','bki-panel');
    panel.setAttribute('role','group');
    panel.setAttribute('aria-label','Canvas tools');
    panel.hidden = true;
    root.append(panel);
    let mapBounds = null, snap = false;
    const getBoxes = ids => [...ids].map(id => boxes.get(id)).filter(Boolean);
    const inFrame = (b,f) => b.x+b.w/2 >= f.x && b.x+b.w/2 <= f.x+f.w && b.y+b.h/2 >= f.y && b.y+b.h/2 <= f.y+f.h;
    // A locate preview exists only in the view. Never put it in snapshot, the
    // source of truth for canvas writes, nor in a presentation or invitation.
    let temporary=null;
    function clearPreview(){
      if(temporary){temporary=null;api.previewEnded?.()}
    }
    function preview(id,coords){
      if(!id)clearPreview();
      else if(freeMode&&Number.isFinite(coords?.x)&&Number.isFinite(coords?.y))temporary={id,x:coords.x,y:coords.y};
      update(temporary?{...snapshot,selected:[id]}:snapshot);
    }
    function getCamera(){
      return {x:(area.clientWidth/2-tx)/zoom,y:(area.clientHeight/2-ty)/zoom,zoom};
    }
    function setCamera(v){
      if(!freeMode||!v||![v.x,v.y,v.zoom].every(Number.isFinite)||v.zoom<.01||v.zoom>3)return;
      zoom=v.zoom;tx=area.clientWidth/2-v.x*zoom;ty=area.clientHeight/2-v.y*zoom;
      autoFit=false;applyView();
    }
    const regions = () => {
      const values = snapshot.canvas?.frames;
      return Array.isArray(values) ? values.filter(r => r && typeof r.id === 'string' &&
        [r.x,r.y,r.w,r.h].every(Number.isFinite) && r.w >= 160 && r.h >= 100) : [];
    };
    // Give the presenter the rendered geometry and the real connector router.
    // The guest link is built separately from an explicit allowlist.
    const scenes={
      regions,
      members:f=>[...boxes.values()].filter(b=>b.id!==temporary?.id&&inFrame(b,f)),
      edges:members=>{
        const ids=new Set(members.map(b=>b.id));
        return projected.filter(l=>ids.has(l.from)&&ids.has(l.to)).map(l=>({
          from:l.from,to:l.to,kind:l.kind,implicit:l.implicit,points:connector(boxes.get(l.from),boxes.get(l.to),l)
        }));
      },
      path,strokes,bounds
    };
    const areaBounds = () => ({x:-tx/zoom,y:-ty/zoom,w:area.clientWidth/zoom,h:area.clientHeight/zoom});
    function bounds(items,padding=0) {
      if (!items.length) return;
      let x=Infinity, y=Infinity, right=-Infinity, bottom=-Infinity;
      for (const b of items) {
        x=Math.min(x,b.x); y=Math.min(y,b.y);
        right=Math.max(right,b.x+b.w); bottom=Math.max(bottom,b.y+b.h);
      }
      return {x:x-padding,y:y-padding,w:right-x+2*padding,h:bottom-y+2*padding};
    }
    function zoomTo(items) {
      const b=bounds(items,36);
      if (!b || !freeMode) return;
      zoom=clamp(Math.min(area.clientWidth/b.w,area.clientHeight/b.h),.01,1.3);
      tx=area.clientWidth/2-(b.x+b.w/2)*zoom;
      ty=area.clientHeight/2-(b.y+b.h/2)*zoom;
      autoFit=false; applyView();
    }
    function drawOverview() {
      if (!freeMode || minimap.hidden) return;
      const view=areaBounds(), boardBox={...boardPos,w:frame.offsetWidth,h:frame.offsetHeight};
      const items=[boardBox,...regions(),...boxes.values()];
      const extent=bounds([...items,view],40);
      const scale=Math.max(extent.w/176,extent.h/108);
      const x=extent.x+extent.w/2-88*scale, y=extent.y+extent.h/2-54*scale;
      mapBounds={x,y,scale};
      const picture=svg('svg','bki-overview');
      picture.setAttribute('viewBox','0 0 176 108');
      picture.setAttribute('aria-hidden','true');
      function mark(b,cls){
        const node=svg('rect',cls);
        for (const [k,v] of Object.entries({x:(b.x-x)/scale,y:(b.y-y)/scale,width:Math.max(2,b.w/scale),height:Math.max(2,b.h/scale)})) node.setAttribute(k,v);
        picture.append(node);
      }
      for (const b of items) mark(b,b.node ? (selected.has(b.id)?'picked':'item') : 'section');
      mark(view,'camera');
      minimap.replaceChildren(picture);
    }
    on(minimap,'click',e=>{
      if(!e.detail)return fit(true);
      const r=minimap.getBoundingClientRect();
      tx=area.clientWidth/2-(mapBounds.x+(e.clientX-r.left)*176/r.width*mapBounds.scale)*zoom;
      ty=area.clientHeight/2-(mapBounds.y+(e.clientY-r.top)*108/r.height*mapBounds.scale)*zoom;
      autoFit=false;applyView();
    });
    on(minimap,'keydown',e=>{
      const delta={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key];
      if(!delta)return;
      e.preventDefault(); tx-=area.clientWidth*delta[0]/3;ty-=area.clientHeight*delta[1]/3;
      autoFit=false;applyView();
    });

    function decorateFrames(){
      regionLayer.replaceChildren();
      if (!freeMode) return;
      for(const f of regions()){
        const cap=button('bki-frame-name','Select frame '+f.title,String(f.title));
        const edit=button('bki-frame-edit','Edit frame '+f.title,api.icon('ellipsis'));
        const resize=button('bki-frame-size','Resize frame '+f.title,api.icon('resize'));
        const node=el('div','bki-region',el('div','bki-frame-top',cap,edit),resize);
        node.dataset.frameId=f.id;
        styleRegion(node,f);
        cap.onclick=()=>{
          if(suppress)return;
          const members=[...boxes.values()].filter(b=>inFrame(b,f)).map(b=>b.id);
          select(members,true);
          zoomTo([f]);
        };
        edit.onclick=()=>frameDialog(f);
        for(const key of [cap,resize]) key.onkeydown=e=>{
          const delta={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key];
          if(!delta||busy)return;
          e.preventDefault();
          const d=regionAction(f,node,key===resize);
          saveRegion(d,delta[0]*(e.shiftKey?20:4),delta[1]*(e.shiftKey?20:4));
        };
        regionLayer.append(node);
      }
    }
    function styleRegion(node,f){
      Object.assign(node.style,{left:f.x+'px',top:f.y+'px',width:f.w+'px',height:f.h+'px'});
    }
    function regionAction(f,node,resizing){
      const inside=[...boxes.values()].filter(b=>inFrame(b,f)).map(b=>b.id);
      const ids=movable(inside);
      const origins=getBoxes(ids).map(b=>({b,x:b.x,y:b.y}));
      return {kind:'region',f,node,resizing,ids,origins};
    }
    function regionBounds(d,dx,dy){
      const {f}=d;
      return d.resizing?{...f,w:Math.max(180,f.w+dx),h:Math.max(120,f.h+dy)}:{...f,x:f.x+dx,y:f.y+dy};
    }
    function saveRegion(d,dx,dy){
      const next=regionBounds(d,dx,dy);
      const frames=regions().map(f=>f.id===next.id?next:f);
      const moved=strokes().map(s=>d.resizing||!s.every(([x,y])=>inFrame({x,y,w:0,h:0},d.f))?s:s.map(([x,y])=>[x+dx,y+dy]));
      const cards=d.resizing?snapshot.cards:shiftCards(d.ids,dx,dy);
      autoFit=false;
      commit({cards,canvas:{...snapshot.canvas,frames,strokes:moved}});
    }
    function frameDialog(original){
      const a=api.workspace(), m=a.modal(original?'Edit frame':'New frame');
      const name=a.input(original?.title||'Section '+(regions().length+1),'Frame name',80);
      m.body.append(a.field('Frame name',name),a.h('p','ws-hint',original?
        'Drag the frame title to move the cards and drawings inside. Locked positions stay fixed. Removing the frame leaves its contents in place.':
        getBoxes(selected).length?'Wrap the selected cards in a named section.':'Place a section in empty space. Drag cards inside to include them.'));
      if(original&&window.BKFrames){
        const open=fn=>()=>{
          if(name.value!==original.title)throw Error('Save the frame name first.');
          m.close();fn(a,scenes,original.id);
        };
        m.body.append(a.h('div','fr-row',
          a.button('Present from here','presentation',open(BKFrames.present),'ws-btn outline'),
          a.button('Guest review','share-2',open(BKFrames.review),'ws-btn outline')));
      }
      if(original)m.footer.append(a.button('Remove frame','trash-2',async()=>{
        await a.commit({cards:a.cards,canvas:{...a.canvas,frames:regions().filter(f=>f.id!==original.id)}});
        m.close();
      },'ws-btn danger'));
      a.submit(m,original?'Save frame':'Create frame',async()=>{
        const title=name.value.trim();
        if(!title)throw Error('Name this frame.');
        const selection=bounds(getBoxes(selected),36);
        const box=selection?{...selection,y:selection.y-36,h:selection.h+36}:{...center(640,400),w:640,h:400};
        const item={...(original||{...box,id:crypto.randomUUID()}),title};
        const frames=original?regions().map(f=>f.id===item.id?item:f):[...regions(),item];
        await a.commit({cards:a.cards,canvas:{...a.canvas,frames}});
        m.close();zoomTo([item]);
      });
      m.show(name);name.select();
    }
    function expanded(ids){
      const set=new Set(ids);
      const groups=new Set(getBoxes(set).map(b=>b.card.canvasGroup).filter(Boolean));
      for(const b of boxes.values())if(groups.has(b.card.canvasGroup))set.add(b.id);
      return set;
    }
    function movable(ids){
      const targets=getBoxes(expanded(ids));
      const locked=new Set(targets.filter(b=>b.card.canvasLocked).map(b=>b.card.canvasGroup).filter(Boolean));
      return new Set(targets.filter(b=>!b.card.canvasLocked&&!locked.has(b.card.canvasGroup)).map(b=>b.id));
    }
    function patchCards(ids,fn){
      return commit({cards:snapshot.cards.map(c=>ids.has(c.id)?{...c,...fn(c,boxes.get(c.id))}:c)});
    }
    function arrange(kind){
      const ids=movable(selected), items=getBoxes(ids);
      if(items.length<2)return;
      const box=bounds(items);
      const axis=['row','left'].includes(kind)?'x':'y';
      const edge=axis==='x'?'w':'h';
      const space=items.reduce((n,b)=>n+b[edge],0);
      const gap=Math.max(24,(box[edge]-space)/(items.length-1));
      let cursor=box[axis];
      const positions=new Map();
      for(const b of items.sort((a,b)=>a[axis]-b[axis])){
        if(kind==='left'||kind==='top')positions.set(b.id,{[axis]:box[axis]});
        else{
          positions.set(b.id,{x:box.x,y:box.y,[axis]:Math.round(cursor)});
          cursor+=b[edge]+gap;
        }
      }
      patchCards(ids,c=>positions.get(c.id));
    }
    // The palette is keyboard navigable and only present on the full canvas.
    function closePanel(){
      panel.hidden=true;
      controls.tools.setAttribute('aria-expanded','false');
    }
    function buildPanel(){
      const picked=getBoxes(selected), grouped=expanded(picked.map(b=>b.id));
      const unlocked=getBoxes(movable(grouped));
      const locked=picked.some(b=>b.card.canvasLocked);
      const dismiss=button('bki-dismiss','Close canvas tools',api.icon('x'));
      dismiss.onclick=()=>{closePanel();controls.tools.focus({preventScroll:true})};
      panel.replaceChildren(el('header','',el('strong','','Canvas tools'),dismiss));
      function section(label){
        const group=el('div','bki-options');
        panel.append(el('h3','',label),group);
        return group;
      }
      function add(group,key,label,glyph,fn,disabled=false){
        const b=button('bki-option',label,api.icon(glyph),el('span','',label));
        b.dataset.canvasAction=key;
        b.disabled=disabled;
        b.onclick=async()=>{
          if(busy)return;
          closePanel();setMode('select');
          try{await fn()}catch(err){hint.textContent=err.message||'Try again.'}
        };
        group.append(b);
        return b;
      }
      const create=section('Add to canvas');
      if(api.pinNote)add(create,'page','Pin a page','notebook-pen',()=>api.pinNote());
      add(create,'task','Pin a task','pin',pinTask);
      add(create,'frame','New frame','scan',()=>frameDialog());
      add(create,'linked','Linked task','file-plus-2',()=>picked.length===1?linkedTask(picked[0]):setMode('linked'));
      add(create,'branch','Add branch','workflow',()=>picked.length===1?branch(picked[0]):setMode('branch'));
      if(api.workspace?.().showImpact)add(create,'impact','Show impact','network',()=>picked.length===1?impact(picked[0]):setMode('impact'));
      if(window.BKFrames&&regions().length){
        const present=section('Storyboard');
        add(present,'frames','Present frames','presentation',()=>BKFrames.order(api.workspace(),scenes));
        add(present,'guest','Guest review','share-2',()=>BKFrames.review(api.workspace(),scenes));
      }
      if(children.size){
        const mind=section('Mind map');
        add(mind,'layout','Arrange branches','workflow',()=>picked.length===1?layout(picked[0]):setMode('layout'));
        add(mind,'fold',picked.length===1&&folded.has(picked[0].id)?'Show branches':'Fold branches','layers',()=>picked.length===1?fold(picked[0]):setMode('fold'));
        if(folded.size)add(mind,'unfold','Show all branches','expand',()=>{folded.clear();update(snapshot);fit(true)});
      }
      const matches=section(picked.length?picked.length+' selected':'Select cards to arrange');
      add(matches,'focus','Zoom selection','zoom-in',()=>zoomTo(picked),!picked.length);
      add(matches,'snap',snap?'Snap on':'Snap off','focus',()=>{
        snap=!snap;
        hint.textContent=snap?'Drag to snap to the 20 px grid':'Free movement';
      }).setAttribute('aria-pressed',String(snap));
      add(matches,'group','Group','layers',()=>{const id=crypto.randomUUID();return patchCards(grouped,()=>({canvasGroup:id}))},grouped.size<2);
      add(matches,'ungroup','Ungroup','expand',()=>patchCards(grouped,()=>({canvasGroup:''})),!picked.some(b=>b.card.canvasGroup));
      add(matches,'lock',locked?'Unlock position':'Lock position','lock-keyhole',()=>patchCards(grouped,()=>({canvasLocked:!locked})),!picked.length);
      add(matches,'select','Select cards','lasso-select',()=>setMode('multi'));
      for(const [key,label,glyph] of [['left','Align left','align-left'],['top','Align top','arrow-up'],['row','Space in row','move-right'],['column','Space in column','arrow-down']]){
        add(matches,key,label,glyph,()=>arrange(key),unlocked.length<2);
      }
      const templates=section('Templates');
      for(const [k,label,icon] of [['mind','Mind map','network'],['review','Retrospective','rotate-ccw'],['plan','Project plan','columns-3'],['story','Storyboard','panels-top-left']]){
        add(templates,k,label,icon,()=>insertTemplate(k));
      }
      const votes=section('Dot voting · on this device');
      add(votes,'vote','Place votes','circle-dot',()=>setMode('vote'));
      add(votes,'minus','Remove votes','minus',()=>setMode('unvote'));
      const ranking=[...boxes.values()].filter(b=>votesFor(b.card)).sort((a,b)=>votesFor(b.card)-votesFor(a.card));
      if(ranking.length){
        const table=el('div','bki-listing');
        panel.append(table);
        for(const b of ranking)add(table,'result',votesFor(b.card)+' · '+b.card.title,'circle-dot',()=>reveal(b.id));
        add(table,'clear','Clear votes','rotate-ccw',()=>patchCards(new Set(ranking.map(b=>b.id)),()=>({canvasVotes:0})));
      }
      if(regions().length){
        const frameList=section('Go to frame');
        for(const f of regions())add(frameList,'go-frame',String(f.title),'scan',()=>zoomTo([f]));
      }
      const types=links().filter(l=>l.kind);
      if(types.length&&api.unlink){
        const linksMenu=section('Relationships');
        linksMenu.classList.add('bki-listing');
        const titles=new Map(snapshot.cards.map(c=>[c.id,c.title]));
        for(const l of types)add(linksMenu,'unlink','Remove · '+[titles.get(l.from),l.kind,titles.get(l.to)].join(' '),'x',()=>api.unlink(l.from,l.to,l.kind));
      }
    }
    const votesFor=c=>Number.isSafeInteger(c.canvasVotes)&&c.canvasVotes>0?c.canvasVotes:0;
    function pinTask(){
      const a=api.workspace(),m=a.modal('Pin a task');
      const q=a.input('','Find a task',150);
      const list=el('div','bki-task-choices');
      const populate=()=>{
        list.replaceChildren();
        for(const c of a.cards){
          if(c.status==='idea'||!c.title.toLowerCase().includes(q.value.toLowerCase()))continue;
          const pinned=c.canvasPin===true;
          const go=a.button((pinned?'Find ':'Pin ')+c.title,pinned?'focus':'pin',async()=>{
            if(!pinned){
              const connected=window.BKConnected;
              const pos=connected?connected.placement(a,connected.paths(c)[0]):center();
              await a.patch(c.id,{...pos,canvasPin:true});
            }
            m.close();reveal(c.id);
          });
          const row=a.h('div','',go);
          if(pinned)row.append(a.tool('Unpin '+c.title,'x',async()=>{
            await a.patch(c.id,{canvasPin:false});populate();
          }));
          list.append(row);
        }
        if(!list.childElementCount)list.append(a.h('p','ws-hint','No matching tasks. Turn an idea into a task to pin it here.'));
      };
      q.oninput=populate;
      m.body.append(a.field('Search tasks',q),a.h('p','ws-hint','Pinned tasks stay in sync with the board. Unpinning hides the card and its arrows here.'),list);
      populate();m.show(q);
    }
    function newIdea(title,x,y,color){
      const now=new Date().toISOString();
      return {id:crypto.randomUUID(),title,x:Math.round(x),y:Math.round(y),color,status:'idea',
        createdAt:now,events:[{at:now,text:'Created.'}]};
    }
    function addLayout(cards,arrows,frames,after){
      write(async()=>{
        await api.commit({cards:[...snapshot.cards,...cards],canvas:{...snapshot.canvas,
          frames:[...regions(),...frames],links:[...links(),...arrows]}});
        after();
      });
    }
    function insertTemplate(kind){
      const nodes=[], arrows=[], frames=[];
      const colors=['butter','mint','lilac','melon'];
      const {x,y}=center(850,460);
      if(kind==='mind'){
        const topic=newIdea('Main idea',x+40,y+160,colors[0]);
        nodes.push(topic);
        ['Who needs it?','What changes?','How can we test it?'].forEach((label,i)=>{
          const child=newIdea(label,x+396,y+20+i*144,colors[i+1]);
          nodes.push(child);arrows.push({from:topic.id,to:child.id});
        });
      }else{
        const specs={
          review:[['Keep','What helped?'],['Change','What slowed us down?'],['Try','One small experiment']],
          plan:[['Goal','What must we deliver?'],['Work','Who owns the next step?'],['Proof','What will show it works?']],
          story:[['Opening','Set the scene'],['Turning point','Show the change'],['Ending','Reveal the result']]
        };
        specs[kind].forEach(([title,prompt],i)=>{
          const left=x+i*290;
          frames.push({id:crypto.randomUUID(),title,x:left,y,w:266,h:310});
          const card=newIdea(prompt,left+32,y+88,colors[i]);
          if(i&&kind!=='review')arrows.push({from:nodes.at(-1).id,to:card.id});
          nodes.push(card);
        });
      }
      addLayout(nodes,arrows,frames,()=>{
        select([],true);zoomTo([...getBoxes(nodes.map(n=>n.id)),...frames]);
        hint.textContent=kind==='mind'?'Choose Add branch to grow any idea':'Drag a frame title to move its contents';
      });
    }
    function childLocation(parent){
      const at=[...boxes.values(),{...boardPos,w:frame.offsetWidth,h:frame.offsetHeight}];
      const x=parent.x+parent.w+98;
      let y=parent.y;
      for(let i=1;i<=2*at.length+4;i++){
        const hit=at.find(b=>x+W+12>b.x&&x<b.x+b.w+12&&y+H+12>b.y&&y<b.y+b.h+12);
        if(!hit)break;
        y=hit.y+hit.h+32;
      }
      return {x,y};
    }
    function linkedTask(parent) {
      setMode('select');
      const a=api.workspace(), m=a.modal('Create linked task');
      const name=a.input('','What needs doing?',200),who=a.input('','Optional',60),due=a.h('input','ws-input');
      due.type='date';
      m.body.append(a.h('p','ws-hint','The new task will reference “'+parent.card.title+'” and appear on the board and canvas.'),
        a.field('Task title',name),a.field('Assignee',who),a.field('Due date',due));
      a.submit(m,'Create linked task',async()=>{
        if(!name.value.trim())throw Error('Enter a task title.');
        if(!a.cards.some(c=>c.id===parent.id))throw Error('The original card is no longer here.');
        const {x,y}=childLocation(parent);
        const task={...newIdea(name.value.trim(),x,y,'mint'),status:'upcoming',canvasPin:true,assignee:who.value.trim(),due:due.value};
        const link={from:task.id,to:parent.id,kind:'references'};
        await a.commit({cards:[...a.cards,task],canvas:{...a.canvas,links:[...links(),link]}});
        m.close();select([],true);
        if(area.clientWidth>620)zoomTo(getBoxes([parent.id,task.id]));else reveal(task.id);
      });
      m.show(name);
    }
    function branch(parent){
      const {x,y}=childLocation(parent);
      const child=newIdea('New branch',x,y,parent.card.color||'mint');
      folded.delete(parent.id);
      addLayout([child],[{from:parent.id,to:child.id}],[],()=>{
        const b=boxes.get(child.id);
        if(!b)return;
        setMode('select');select([],true);
        if(area.clientWidth>620)zoomTo([parent,b]);else reveal(b.id);
        renameFigure(b);
      });
    }
    function impact(box){
      setMode('select');
      return api.workspace().showImpact({id:box.id});
    }
    // Mind maps and legacy branches use ordinary arrows. Do not treat formal
    // relationships, cycles or shared descendants as a tree. Fold only the
    // canvas projection. Every task remains on Board and in Wiki and Graph.
    const folded=new Set(),children=new Map(),parents=new Map();
    function indexBranches(cards){
      const ids=new Set(cards.map(c=>c.id)),incoming=new Map(),outgoing=new Map();
      children.clear();parents.clear();
      for(const l of lines){
        if(l.kind||!ids.has(l.from)||!ids.has(l.to)||l.from===l.to)continue;
        incoming.set(l.to,(incoming.get(l.to)||0)+1);
        if(!outgoing.has(l.from))outgoing.set(l.from,[]);
        outgoing.get(l.from).push(l.to);
      }
      const roots=[...ids].filter(id=>incoming.get(id)!==1),hidden=new Set();
      for(const id of roots){
        const kids=(outgoing.get(id)||[]).filter(k=>incoming.get(k)===1);
        if(kids.length)children.set(id,kids);
        for(const k of kids){
          parents.set(k,id);roots.push(k);
          if(folded.has(id)||hidden.has(id))hidden.add(k);
        }
      }
      for(const id of folded)if(!children.has(id))folded.delete(id);
      return hidden;
    }
    function fold(box){
      setMode('select');
      if(!children.has(box.id)){hint.textContent='Choose a parent with branches of its own.';return}
      if(folded.has(box.id))folded.delete(box.id);else folded.add(box.id);
      select([],true);update({...snapshot,selected:[]});
      boxes.get(box.id)?.title.focus({preventScroll:true});
    }
    function layout(box){
      setMode('select');
      if(!children.has(box.id)){hint.textContent='Choose a parent with branches of its own.';return}
      const order=[box.id];
      for(const id of order)for(const kid of children.get(id)||[])order.push(kid);
      if(order.some(id=>folded.has(id))){
        for(const id of order)folded.delete(id);
        update(snapshot);
      }
      const tree=new Set(order),sizes=new Map(),positions=new Map();
      if(getBoxes(order.slice(1)).some(b=>b.card.canvasLocked||b.card.canvasGroup)){
        hint.textContent='Unlock and ungroup these branches before arranging.';return;
      }
      // Measure leaves first, then centre every parent above the midpoint of
      // its children's span. A single branch can move past existing cards.
      const gap=48;
      for(let i=order.length-1;i>=0;i--){
        const id=order[i],kids=children.get(id)||[];
        sizes.set(id,Math.max(boxes.get(id).h,kids.reduce((sum,k)=>sum+gap+sizes.get(k),-gap)));
      }
      const obstacles=[...boxes.values()].filter(b=>!tree.has(b.id));
      obstacles.push({...boardPos,w:frame.offsetWidth,h:frame.offsetHeight});
      positions.set(box.id,{x:box.x,y:box.y});
      for(const id of order){
        const kids=children.get(id)||[],parent=positions.get(id),b=boxes.get(id);
        const x0=parent.x+b.w+96;
        let top=parent.y+b.h/2-kids.reduce((s,k)=>s+gap+sizes.get(k),-gap)/2;
        for(const kid of kids){
          const c=boxes.get(kid),y=Math.round(top+(sizes.get(kid)-c.h)/2);
          let x=Math.round(x0),hit;
          while((hit=obstacles.find(t=>x+c.w+14>t.x&&x<t.x+t.w+14&&y+c.h+14>t.y&&y<t.y+t.h+14)))x=Math.ceil(hit.x+hit.w+32);
          positions.set(kid,{x,y});top+=sizes.get(kid)+gap;
        }
      }
      write(async()=>{
        await api.commit({cards:snapshot.cards.map(c=>tree.has(c.id)?{...c,...positions.get(c.id)}:c),canvas:snapshot.canvas});
        zoomTo(getBoxes(order));
      });
    }
    on(document,'pointerdown',e=>{
      if(!panel.hidden&&!panel.contains(e.target)&&!controls.tools.contains(e.target))closePanel();
    });
    // Decode only local files on request. Never fetch a URL from a card.
    let previews = new AbortController();
    function clearPreviews(){
      previews.abort();
      previews=new AbortController();
    }
    function embed(c,node,title,foot){
      const name=String(c.attachment?.name||'');
      const ext=name.split('.').at(-1).toLowerCase();
      const types={mp3:'audio/mpeg',wav:'audio/wav',m4a:'audio/mp4',ogg:'audio/ogg',webm:'video/webm',mp4:'video/mp4'};
      const content=el('div','bki-embed');
      if(c.notePath){
        const value=api.noteText?.(c.notePath);
        const snippet=typeof value==='string'?value.replace(/^# .*(?:\n|$)/,'').trim().slice(0,300):'';
        content.textContent=snippet||(value==null?'Page unavailable':'Empty page');
        const open=button('bki-page','Open page '+c.title,api.icon('notebook-pen'),'Open page');
        foot.prepend(open);
      }else if(/^(md|txt|csv)$/.test(ext)){
        try{
          const bytes=Uint8Array.from(atob(c.attachment.data.slice(0,1200)),x=>x.charCodeAt(0));
          content.textContent=new TextDecoder().decode(bytes).trim().slice(0,300)||'Empty document';
        }catch{content.textContent='Preview unavailable'}
      }else if(/^(pdf|docx)$/.test(ext)||Object.hasOwn(types,ext)){
        const preview=button('bki-preview-file','Preview '+name,api.icon(Object.hasOwn(types,ext)?'monitor':'book-open'),'Preview');
        preview.onclick=async e=>{
          e.stopPropagation();
          const local=previews.signal;
          content.textContent='Opening…';
          try{
            if(typeof c.attachment.data!=='string'||c.attachment.data.length>2900000)throw Error();
            const bytes=Uint8Array.from(atob(c.attachment.data),x=>x.charCodeAt(0));
            if(Object.hasOwn(types,ext)){
              const type=types[ext], media=el(type.startsWith('audio')?'audio':'video','');
              const source=URL.createObjectURL(new Blob([bytes],{type}));
              local.addEventListener('abort',()=>{
                media.pause();media.removeAttribute('src');media.load();URL.revokeObjectURL(source);
              },{once:true});
              media.controls=true;media.playsInline=true;
              media.setAttribute('aria-label',name);
              media.onerror=()=>{content.textContent='Format unsupported. Download to open.'};
              media.src=source;
              content.replaceChildren(media);
            }else if(ext==='pdf'){
              const lib=await import('./research/pdf/pdf.min.mjs');
              if(local.aborted)return;
              const asset=path=>new URL('./research/pdf/'+path,document.baseURI).href;
              lib.GlobalWorkerOptions.workerSrc=asset('pdf.worker.min.mjs');
              const job=lib.getDocument({data:bytes,isEvalSupported:false,enableXfa:false,
                useWorkerFetch:true,cMapUrl:asset('cmaps/'),cMapPacked:true,standardFontDataUrl:asset('standard_fonts/'),
                wasmUrl:asset('wasm/'),maxImageSize:24000000});
              const close=()=>job.destroy().catch(()=>{});
              local.addEventListener('abort',close,{once:true});
              try{
                const doc=await job.promise,page=await doc.getPage(1),pageSize=page.getViewport({scale:1});
                const viewport=page.getViewport({scale:640/Math.max(pageSize.width,pageSize.height)});
                const cv=el('canvas','');
                cv.width=viewport.width;cv.height=viewport.height;
                cv.setAttribute('aria-label','First page of '+name);
                await page.render({canvasContext:cv.getContext('2d'),viewport}).promise;
                if(!local.aborted)content.replaceChildren(cv);
              }finally{local.removeEventListener('abort',close);close()}
            }else{
              const text=await window.BKResearch.extract(new File([bytes],name),null,local);
              if(!local.aborted)content.textContent=text.slice(0,300);
            }
          }catch{if(!local.aborted)content.textContent='Could not preview. Download to open.'}
        };
        content.append(preview);
      }else return;
      if(/^(pdf|docx|md|txt|csv)$/.test(ext)&&api.workspace){
        const reader=button('bki-read','Read '+name,api.icon('book-open'));
        foot.append(reader);
      }
      title.after(content);
    }
    function decorateCard(c,node,title,foot,promote){
      if(c.status!=='idea'){
        node.dataset.pin=c.status;
        const labels={upcoming:['To do','Start','running'],running:['Doing','Finish','built'],built:['Done','Reopen','upcoming']};
        const custom=window.BKBoard?.nextColumn?.(snapshot,c);
        const [stage,action,next]=custom?[BKBoard.columnLabel(snapshot,c),custom.name,custom.status]:labels[c.status]||labels.upcoming;
        const status=el('span','bki-stage',api.icon(next==='upcoming'?'circle-check':next==='built'?'circle-dot':'circle-dashed'),el('span','',stage));
        status.title=stage;
        const actionButton=button('bki-advance',action+' pinned task '+c.title,el('span','',action),api.icon(next==='built'?'check':'arrow-right'));
        actionButton.dataset.nextStage=next;
        if(custom)actionButton.dataset.nextColumn=custom.id;
        promote.replaceWith(status,actionButton);
        const meta=[c.assignee,c.due].filter(Boolean).join(' · ');
        if(meta)title.after(el('small','bki-subtitle',meta));
      }
      if(c.notePath||c.attachment?.name)embed(c,node,title,foot);
      if(votesFor(c)||c.canvasLocked||c.canvasGroup){
        const badges=el('span','bki-badges');
        if(c.canvasLocked)badges.append(el('span','',api.icon('lock-keyhole'),'Locked'));
        if(c.canvasGroup)badges.append(el('span','',api.icon('layers'),'Grouped'));
        if(votesFor(c))badges.append(el('span','',api.icon('circle-dot'),String(votesFor(c))));
        node.prepend(badges);
      }
    }

    const xy = (x, y) => {
      const rect = area.getBoundingClientRect();
      return [(x - rect.left - tx) / zoom, (y - rect.top - ty) / zoom];
    };
    const point = (x, y) => {
      const [u, v] = xy(x, y);
      return { x: Math.round(u - W / 2), y: Math.round(v - H / 2) };
    };
    function boardPosition() {
      const saved = snapshot.canvas?.board;
      if (Number.isFinite(saved?.x) && Number.isFinite(saved?.y)) return { x: saved.x, y: saved.y };
      if (!initialBoard) {
        let bottom = 165;
        for (const b of boxes.values()) bottom = Math.max(bottom, b.y + b.h);
        initialBoard = { x: 450 - frame.offsetWidth / 2, y: bottom + 44 };
      }
      return initialBoard;
    }
    function placeBoard(pos) {
      boardPos = pos;
      frame.style.left = pos.x + 'px';
      frame.style.top = pos.y + 'px';
    }
    function setFree(enabled) {
      if (!board || freeMode === !!enabled) return;
      finish(null);
      freeMode = !!enabled;
      if(!freeMode){minimap.hidden=true;controls.overview.setAttribute('aria-pressed','false');clearPreviews();clearPreview();closePanel()}
      laneRoot.classList.toggle('bki-free-work', freeMode);
      root.classList.toggle('bki-free', freeMode);
      if (freeMode) {
        board.before(slot);
        frame.append(board);
        world.append(frame);
        placeBoard(boardPosition());
        area.tabIndex = 0;
      } else {
        slot.replaceWith(board);
        frame.remove();
        area.removeAttribute('tabindex');
      }
      autoFit = true;
      setMode('select');
      resize();
      if(freeMode)setCamera(api.readView?.());
    }
    function reveal(target) {
      if(typeof target==='string'&&!boxes.has(target)&&parents.has(target)){
        for(let id=parents.get(target);id;id=parents.get(id))folded.delete(id);
        update(snapshot);
      }
      if(typeof target==='string')target=boxes.get(target)?.node;
      if(target?.dataset?.taskId&&boxes.has(target.dataset.taskId))target=boxes.get(target.dataset.taskId).node;
      if (!freeMode || !target || !area.contains(target)) return;
      const r = area.getBoundingClientRect(), t = target.getBoundingClientRect();
      const [x, y] = xy(t.left + t.width / 2, t.top + t.height / 2);
      zoom = Math.min(Math.max(zoom, .9), (r.width - 32) * zoom / Math.max(t.width, 1));
      tx = r.width / 2 - x * zoom;
      ty = r.height / 2 - y * zoom;
      autoFit = false;
      applyView();
    }
    function center(width = W, height = H) {
      // Prefer vacant space within the viewport. Spill into a new row when the visible surface is full.
      const rect = area.getBoundingClientRect();
      const cx = list ? 450 : (rect.width / 2 - tx) / zoom, cy = list ? 90 : (rect.height / 2 - ty) / zoom;
      const occupied = [...boxes.values()];
      if (freeMode) occupied.push({ ...boardPos, w: frame.offsetWidth, h: frame.offsetHeight });
      if(freeMode)occupied.push(...regions());
      const free = (x, y) => !occupied.some((b) => x + width + 14 > b.x && b.x + b.w + 14 > x && y + height + 14 > b.y && b.y + b.h + 14 > y);
      for (let row = 0; row <= occupied.length + 2; row++) {
        for (const col of [0, -1, 1, -2, 2, -3, 3]) {
          const x = Math.round(cx - width / 2 + col * (width + 30)), y = Math.round(cy - height / 2 + (freeMode ? -row : row) * (height + 32));
          if (free(x, y)) return { x, y };
        }
      }
      return { x: 0, y: Math.round(cy + (boxes.size + 1) * (H + 32)) };
    }
    function applyView() {
      world.style.transform = list ? '' : 'translate(' + tx + 'px,' + ty + 'px) scale(' + zoom + ')';
      if (freeMode) {
        // Keep dots attached to the document while changing their density at distant zoom levels.
        if(!autoFit&&area.clientWidth)api.rememberView?.(getCamera());
        const grid = 20 * zoom * 2 ** Math.ceil(Math.log2(.55 / zoom));
        area.style.setProperty('--grid-step', grid + 'px');
        area.style.setProperty('--grid-origin', tx + 'px ' + ty + 'px');
      }
      zoomText.textContent = Math.round(zoom * 100) + '%';
      controls.in.disabled = zoom >= 3;
      controls.out.disabled = zoom <= .12;
      drawOverview();
    }
    function fit(all = false) {
      autoFit = true;
      const width = area.clientWidth, height = area.clientHeight;
      if (!width || !height || list) return applyView();
      let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
      const include = (x, y) => { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); };
      if (freeMode) {
        include(boardPos.x, boardPos.y);
        include(boardPos.x + frame.offsetWidth, boardPos.y + frame.offsetHeight);
        for(const f of regions()){include(f.x,f.y);include(f.x+f.w,f.y+f.h)}
      }
      for (const box of boxes.values()) {
        include(box.x,box.y-(freeMode&&box.node.querySelector('.bki-badges')?32:0));
        include(box.x+box.w,box.y+box.h);
      }
      if(freeMode)for(const link of projected){
        const a=boxes.get(link.from),b=boxes.get(link.to);
        if(a&&b)for(const [x,y] of connector(a,b,link))include(x,y-12);
      }
      for (const stroke of strokes()) for (const [x, y] of stroke) include(x, y);
      if (!Number.isFinite(x0)) include(450, 90);
      zoom = Math.min(1, (width - 24) / (x1 - x0 + 12), (height - 28) / (y1 - y0 + 12));
      zoom = Math.max(.01, zoom);
      tx = (width - (x0 + x1) * zoom) / 2;
      ty = (height - (y0 + y1) * zoom) / 2;
      // Start small screens near a readable lane. Fit all still gives an overview on request.
      if (freeMode && !all && width <= 670 && zoom < .85) {
        zoom = .85;
        tx = 24 - boardPos.x * zoom;
        ty = Math.max(20, (height - 560 * zoom) / 2) - (boardPos.y - 190) * zoom;
      }
      applyView();
    }
    function scale(factor, x = area.clientWidth / 2, y = area.clientHeight / 2) {
      const next = clamp(zoom * factor, .12, 3);
      tx = x - (x - tx) * next / zoom;
      ty = y - (y - ty) * next / zoom;
      zoom = next;
      autoFit = false;
      applyView();
    }
    function highlight() {
      for (const [id, b] of boxes) {
        b.node.classList.toggle('bki-pick', source === id || selected.has(id));
        if (mode === 'multi' || mode === 'connect' || mode === 'relation') b.title.setAttribute('aria-pressed', String(source === id || selected.has(id)));
        else b.title.removeAttribute('aria-pressed');
      }
    }
    function select(ids, notify = false) {
      selected = new Set(ids);
      if(temporary&&(selected.size!==1||!selected.has(temporary.id))){
        clearPreview();
        update({...snapshot,selected:[...selected]});
      }
      if(freeMode)drawOverview();
      highlight();
      if (notify) api.select([...selected]);
    }
    function setMode(next) {
      source = null;
      mode = next;
      area.dataset.mode = mode;
      for (const key of Object.keys(messages)) controls[key]?.setAttribute('aria-pressed', String(mode === key));
      closeChooser();
      controls.shapes.setAttribute('aria-pressed', String(mode === 'shape'));
      hint.textContent = mode === 'shape'
        ? figures[shapeKind].label + ' · Click or drag to place'
        : messages[mode];
      highlight();
    }
    function tool(key) {
      if (action || busy) return;
      if(key==='tools'){
        if(!panel.hidden)return closePanel();
        closeChooser();buildPanel();panel.hidden=false;panel.scrollTop=0;
        controls.tools.setAttribute('aria-expanded','true');
        panel.querySelector('button').focus({preventScroll:true});
        return;
      }
      if(key==='overview'){
        minimap.hidden=!minimap.hidden;
        controls.overview.setAttribute('aria-pressed',String(!minimap.hidden));
        drawOverview();return;
      }
      closePanel();
      if (key === 'research') return api.research();
      if (key === 'page') return write(()=>api.pinNote());
      if (key === 'shapes') {
        if (!chooser.hidden) return closeChooser();
        setMode('select');
        chooser.hidden = false;
        controls.shapes.setAttribute('aria-expanded','true');
        chooser.firstElementChild.focus({ preventScroll: true });
        return;
      }
      closeChooser();
      if (key === 'note' || key === 'image' || key === 'file') {
        setMode('select');
        if (key === 'note') api.create(center());
        else api.pickFiles(key);
        return;
      }
      if (key === 'fit') { fit(true); if (freeMode) { autoFit = false; applyView(); } return; }
      if (key === 'in' || key === 'out') return scale(key === 'in' ? 1.25 : .8);
      if (key === 'expand') {
        full = !full;
        root.classList.toggle('bki-full', full);
        const b = controls.expand;
        b.title = full ? 'Collapse canvas' : 'Expand canvas';
        b.setAttribute('aria-label', b.title);
        b.replaceChildren(api.icon(full ? 'minimize' : 'maximize'));
        resize();
        fit();
        return;
      }
      setMode(key === mode ? 'select' : key);
    }
    // Detour around an intervening card on the shorter side. Parallel edges
    // use separate lanes. The eraser follows exactly the path shown on screen.
    function connector(a,b,link){
      const straight=arrow(a,b), lane=parallel.get(link)||0;
      if(!freeMode||!straight.length)return straight;
      const [[x0,y0],[x1,y1]]=straight;
      const horizontal=Math.abs(x1-x0)>=Math.abs(y1-y0);
      const span=horizontal?x1-x0:y1-y0;
      if(!span)return straight;
      let routed=lane>0;
      let low=Math.min(horizontal?a.y:a.x,horizontal?b.y:b.x);
      let high=Math.max(horizontal?a.y+a.h:a.x+a.w,horizontal?b.y+b.h:b.x+b.w);
      // Keep drag previews responsive on very large imported boards.
      if(boxes.size<=250)for(const ob of boxes.values()){
        if(ob===a||ob===b)continue;
        const u=(horizontal?ob.x-x0:ob.y-y0)/span;
        const v=u+(horizontal?ob.w:ob.h)/span;
        const start=Math.max(0,Math.min(u,v)), end=Math.min(1,Math.max(u,v));
        if(start>end)continue;
        const offset=horizontal?ob.y:ob.x;
        const extent=offset+(horizontal?ob.h:ob.w);
        const at=t=>horizontal?y0+(y1-y0)*t:x0+(x1-x0)*t;
        if(Math.max(at(start),at(end))<offset-6||Math.min(at(start),at(end))>extent+6)continue;
        low=Math.min(low,offset);high=Math.max(high,extent);routed=true;
      }
      if(!routed)return straight;
      const ca=horizontal?a.x+a.w/2:a.y+a.h/2, cb=horizontal?b.x+b.w/2:b.y+b.h/2;
      const positive=lane?lane%2===1:high-Math.max(horizontal?y0:x0,horizontal?y1:x1)<Math.min(horizontal?y0:x0,horizontal?y1:x1)-low;
      const sign=positive?1:-1, outer=(positive?high:low)+sign*(44+26*Math.floor(lane/2));
      const edge=box=>(horizontal?box.y:box.x)+(positive?(horizontal?box.h:box.w):0)+sign*4;
      const point=(u,v)=>horizontal?[u,v]:[v,u];
      const head=edge(b);
      return [point(ca,edge(a)),point(ca,outer),point(cb,outer),point(cb,head),
        point(cb-5,head+sign*9),point(cb,head),point(cb+5,head+sign*9)];
    }
    function drawInk() {
      ink.replaceChildren();
      for (const link of projected) {
        const a=boxes.get(link.from), b=boxes.get(link.to);
        if(!a||!b||action?.removed?.has(link))continue;
        const points=connector(a,b,link);
        if(!points.length)continue;
        const edge=path(points,'bki-link');
        ink.append(edge);
        if(link.kind){
          edge.dataset.kind=link.kind;
          if(link.implicit)edge.classList.add('inferred');
          const title=svg('text','bki-edge-name');
          title.textContent=String(link.kind).slice(0,24);
          const i=points.length===7?1:0;
          title.setAttribute('x',(points[i][0]+points[i+1][0])/2);
          title.setAttribute('y',(points[i][1]+points[i+1][1])/2-8);
          ink.append(title);
        }
      }
      for (const stroke of strokes()) if (!action?.removed?.has(stroke)) ink.append(path(stroke));
    }
    function resize() {
      const compact = !freeMode && !full && root.clientWidth <= 670;
      if (list !== compact) {
        list = compact;
        root.classList.toggle('bki-list', list);
        if (list) setMode('select');
        autoFit = true;
      }
      if (autoFit) fit();
    }
    function update(next) {
      if (signal.aborted) return;
      const old = boxes;
      const pagePins = new Map(next.cards.filter(c=>c.notePath).map(c=>[c.notePath,c.id]));
      const sizing = document.activeElement?.classList.contains('bki-resize');
      const focused = document.activeElement?.closest('[data-idea-id]')?.dataset.ideaId;
      clearPreviews();
      snapshot = next;
      lines = Array.isArray(next.canvas?.links) ? next.canvas.links.filter((l) => l?.from != null && l?.to != null) : [];
      const candidates=next.cards.filter(c=>c.status==='idea'||(freeMode&&c.canvasPin===true));
      const hidden=freeMode?indexBranches(candidates):new Set();
      const ideas=candidates.filter(c=>!hidden.has(c.id));
      if(temporary){
        const task=next.cards.find(c=>c.id===temporary.id);
        if(task&&freeMode&&!task.canvasPin&&task.status!=='idea')ideas.push({...task,...temporary,canvasLocked:true});
        else clearPreview();
      }
      const same = ideas.length === old.size && ideas.every((c) => old.has(c.id));
      projected = [...lines];
      if(freeMode){
        const key=l=>JSON.stringify([l.from,l.to,l.kind]);
        const seen=new Set(lines.map(key));
        const infer=(from,to,kind)=>{
          const link={from,to,kind,implicit:true};
          if(!seen.has(key(link))){projected.push(link);seen.add(key(link))}
        };
        for(const c of ideas){
          if(Array.isArray(c.notePaths))for(const note of c.notePaths){
            const pin=pagePins.get(note);
            if(pin&&pin!==c.id)infer(c.id,pin,'references');
          }
          if(Array.isArray(c.dependsOn))for(const from of c.dependsOn)infer(from,c.id,'blocks');
          if(c.evidenceId)infer(c.evidenceId,c.id,'supports');
        }
      }
      parallel=new Map();
      const counts=new Map();
      for(const l of projected){
        const pair=JSON.stringify([l.from,l.to].sort());
        parallel.set(l,counts.get(pair)||0);
        counts.set(pair,(counts.get(pair)||0)+1);
      }
      drawings = Array.isArray(next.canvas?.strokes) ? next.canvas.strokes.filter((s) =>
        Array.isArray(s) && s.length >= 2 && s.every((p) => Array.isArray(p) && Number.isFinite(p[0]) && Number.isFinite(p[1]))) : [];
      boxes = new Map();
      for (const b of old.values()) b.node.remove();
      count.textContent = String(ideas.length);
      const cols = Math.min(4, Math.max(1, ideas.length));
      const hasImage = (c) => /^data:image\/(jpeg|png|webp);base64,[a-z0-9+/=]+$/i.test(c.image || '');
      const rowHeight = ideas.some(hasImage) ? 234 : 154;
      root.style.setProperty('--bki-height', Math.min(380, Math.max(1, Math.ceil(ideas.length / cols)) * rowHeight + 34) + 'px');
      ideas.forEach((c, i) => {
        const title = button('bki-label', c.title, c.title);
        const promote = button('bki-promote', 'Make task: ' + c.title, 'Make task', api.icon('arrow-down'));
        promote.dataset.promote = '';
        const foot = el('div', 'bki-foot', promote);
        if (c.tag&&(!freeMode||(c.status==='idea'&&!c.notePath))) foot.prepend(el('span','bki-caption',String(c.tag)));
        const figure = c.status==='idea'&&Object.hasOwn(figures, c.shape) ? c.shape : null;
        const type = freeMode && (figure || (c.notePath?'page':hasImage(c) ? 'photo' : c.attachment?.name ? 'file' : 'note'));
        const attachment = c.attachment?.name;
        if (attachment || c.url) {
          const badge = el('span', 'bki-ref', api.icon(attachment ? 'file-text' : 'link-2'));
          badge.title = String(attachment || c.url);
          badge.setAttribute('role', 'img');
          badge.setAttribute('aria-label', (attachment ? 'File: ' : 'Link: ') + badge.title);
          if (attachment && freeMode) {
            const get = button('bki-download', 'Download ' + attachment, api.icon('file-down'));
            badge.replaceChildren(get);
            badge.removeAttribute('role');
            badge.removeAttribute('aria-label');
          }
          foot.append(badge);
        }
        foot.append(api.icon('grip-vertical'));
        const node = el('article', 'bki-note', title, foot);
        node.dataset.ideaId = c.id;
        node.dataset.color = c.color || ['butter', 'lilac', 'melon', 'mint'][i % 4];
        node.setAttribute('aria-label', c.title);
        if (figure) node.dataset.shape = figure;
        let w = W, h = H;
        if (hasImage(c) && !(figure && freeMode)) {
          const image = el('img', 'bki-photo');
          image.alt = ''; image.src = c.image; image.draggable = false;
          node.prepend(image); h += 80;
        }
        if (freeMode) {
          node.dataset.object = type;
          const spec = figure ? figures[figure] : null;
          const width = spec?.w ?? (type==='file'||type==='page'?310:type === 'photo' ? 268 : W);
          const height = spec?.h ?? (type==='file'?280:type==='page'?200:type === 'photo' ? 220 : H);
          ({ w, h } = dimensions(type, Number.isFinite(c.canvasWidth) ? c.canvasWidth : width,
            Number.isFinite(c.canvasHeight) ? c.canvasHeight : height));
          if (type === 'file') {
            const ext = String(attachment).split('.').pop().slice(0,6).toUpperCase();
            node.prepend(el('span','bki-file-type',api.icon('file-text'),ext));
          }
          const resizeHandle = button('bki-resize','Resize ' + c.title,api.icon('resize'));
          resizeHandle.title = 'Drag to resize or use arrow keys';
          decorateCard(c,node,title,foot,promote);
          const quick=el('div','bki-quick',button('bki-quick-branch','Branch from '+c.title,api.icon('workflow')));
          if(api.workspace)quick.append(button('bki-quick-task','Create task from '+c.title,api.icon('file-plus-2')));
          if(api.workspace&&window.BKGraph)quick.append(button('bki-quick-impact','Show impact of '+c.title,api.icon('network')));
          if(children.has(c.id)&&!folded.has(c.id))quick.append(button('bki-quick-fold','Fold branches of '+c.title,api.icon('layers')));
          if(folded.has(c.id))node.append(button('bki-unfold','Show branches of '+c.title,api.icon('layers'),String(children.get(c.id).length)));
          node.append(quick);
          if(temporary?.id===c.id){
            node.classList.add('bki-transient');
            node.querySelector('.bki-badges')?.remove();
            node.querySelector('.bki-quick')?.remove();
            node.querySelector('.bki-advance')?.remove();
          }
          if(!c.canvasLocked)node.append(resizeHandle);
        }
        // An undo can restore an idea without coordinates. Keep its initial slot independent of drag previews.
        if (!anchors.has(c.id)) anchors.set(c.id, {
          x: 450 - W / 2 + (i % cols - (cols - 1) / 2) * (cols > 3 ? 231 : 308),
          y: 33 + Math.floor(i / cols) * rowHeight + [0, 11, -6, 4][i % 4],
        });
        const x = Number.isFinite(c.x) ? c.x : anchors.get(c.id).x;
        const y = Number.isFinite(c.y) ? c.y : anchors.get(c.id).y;
        const box = { node, title, x, y, w, h, type, id: c.id, card:c };
        sizeBox(box,w,h);
        place(box, x, y);
        boxes.set(c.id, box);
        world.append(node);
      });
      decorateFrames();
      area.querySelector('[data-add-idea]')?.remove();
      if (!ideas.length && !strokes().length) {
        const add = button('bki-empty', 'Add an idea', api.icon('plus'), 'New idea');
        add.dataset.addIdea = '';
        area.append(add);
      }
      if (!boxes.has(source)) source = null;
      select(next.selected || [...selected].filter((id) => boxes.has(id)));
      drawInk();
      if (freeMode) placeBoard(boardPosition());
      if (!same && !freeMode) autoFit = true;
      resize();
      if (focused) {
        const box = [...boxes.values()].find(b => String(b.id) === focused);
        if (box) (sizing && box.node.querySelector('.bki-resize') || box.title).focus({preventScroll:true});
      }
    }
    function sizeBox(box,w,h) {
      box.w = w; box.h = h;
      Object.assign(box.node.style,{width:w+'px',height:h+'px'});
    }
    function saveSize(box,w,h) {
      autoFit = false;
      const size = dimensions(box.type,w,h);
      const cards = snapshot.cards.map(c => c.id === box.id
        ? {...c,canvasWidth:size.w,canvasHeight:size.h} : c);
      commit({cards,canvas:{...snapshot.canvas,board:boardPos}});
    }
    function shapeBounds(start, end) {
      const spec = figures[shapeKind];
      if (!end) return {x:Math.round(start[0]-spec.w/2),y:Math.round(start[1]-spec.h/2)};
      const dx=end[0]-start[0], dy=end[1]-start[1];
      const {w,h} = dimensions(shapeKind,Math.abs(dx),Math.abs(dy));
      return {x:Math.round(start[0] - (dx<0 ? w : 0)),y:Math.round(start[1] - (dy<0 ? h : 0)),
        canvasWidth:w, canvasHeight:h};
    }
    function insertShape(bounds, centerView = false) {
      const kind = shapeKind;
      setMode('select');
      autoFit = false;
      write(async () => {
        const id = await api.createShape(kind,bounds);
        const box = boxes.get(id);
        if (!box) return;
        if (centerView) reveal(box.node);
        if (kind === 'text') renameFigure(box);
        else box.title.focus({preventScroll:true});
      });
    }
    // Text can be written in place. F2 also edits a selected shape without opening the full card.
    function renameFigure(box, firstCharacter) {
      const input = el('input','bki-rename');
      const original = box.title.textContent;
      input.maxLength = 200;
      input.setAttribute('aria-label','Canvas label');
      input.value = firstCharacter ?? original;
      box.node.append(input);
      function done(cancel, refocus) {
        if (!input.isConnected) return;
        const value = input.value.trim();
        input.onblur = null;
        input.remove();
        if (refocus) box.title.focus({preventScroll:true});
        if (!cancel && value && value !== original) {
          commit({cards:snapshot.cards.map(c => c.id === box.id ? {...c, title:value} : c)});
        }
      }
      input.onblur = () => done(false, false);
      input.onkeydown = e => {
        e.stopPropagation();
        if (!e.isComposing && (e.key === 'Enter' || e.key === 'Escape')) {
          e.preventDefault();
          done(e.key === 'Escape',true);
        }
      };
      input.focus({preventScroll:true});
      if (!firstCharacter) input.select();
    }
    function place(b, x, y) {
      b.x = x; b.y = y;
      b.node.style.left = x + 'px';
      b.node.style.top = y + 'px';
    }
    async function write(fn) {
      if (busy) return;
      busy = true;
      try { await fn(); }
      catch (e) { hint.textContent = e.message || 'Could not save. Try again.'; update(snapshot); }
      finally { busy = false; }
    }
    const commit = (patch) => write(() => api.commit({ ...snapshot, ...patch }));
    const canvas = (patch) => commit({ canvas: { ...snapshot.canvas, ...patch } });
    function shiftCards(ids,dx,dy){
      return snapshot.cards.map(c=>{
        const b=boxes.get(c.id);
        return b&&ids.has(c.id)?{...c,x:Math.round(b.x+dx),y:Math.round(b.y+dy)}:c;
      });
    }
    function moveBoxes(ids,dx,dy){
      ids=movable(ids);
      if(!ids.size)return;
      autoFit=false;
      commit({...(freeMode?{canvas:{...snapshot.canvas,board:boardPos}}:{}),cards:shiftCards(ids,dx,dy)});
    }
    function offset(d,e){
      const dx=(e.clientX-d.x)/zoom,dy=(e.clientY-d.y)/zoom;
      if(!snap||!freeMode||e.altKey)return [dx,dy];
      const origin=d.origins.find(o=>o.b===d.box);
      return [Math.round((origin.x+dx)/20)*20-origin.x,Math.round((origin.y+dy)/20)*20-origin.y];
    }
    const findBox = (target) => {
      const node = target.closest('[data-idea-id]');
      return node && [...boxes.values()].find((b) => b.node === node);
    };
    function connect(id) {
      if (source === null) {
        source = id; highlight(); hint.textContent = 'Choose the idea to point to'; return;
      }
      const from=source,typed=mode==='relation';
      setMode('select');
      if(typed&&from!==id)return write(()=>api.link(from,id));
      if (from === id || links().some((l) => l.from === from && l.to === id)) return;
      canvas({ links: [...links(), { from, to: id }] });
    }
    on(area, 'click', (e) => {
      if (busy || frame.contains(e.target) || (suppress && e.detail) ||
          e.target.closest('.bki-region,.bki-resize,.bki-rename,audio,video')) return;
      const box = findBox(e.target);
      if (e.target.closest('[data-add-idea]')) return api.create(center());
      if (!box) {
        if (mode === 'select' || mode === 'multi') select([], true);
        return;
      }
      const { id } = box;
      if(mode==='layout')return layout(box);
      if(mode==='fold'||e.target.closest('.bki-quick-fold,.bki-unfold'))return fold(box);
      if(mode==='impact'||e.target.closest('.bki-quick-impact'))return impact(box);
      if(mode==='relation'||mode==='connect')return connect(id);
      if(mode==='branch')return branch(box);
      if(mode==='linked'||e.target.closest('.bki-quick-task'))return linkedTask(box);
      if(e.target.closest('.bki-quick-branch'))return branch(box);
      if(mode==='vote'||mode==='unvote'){
        return patchCards(new Set([id]),c=>({canvasVotes:clamp(votesFor(c)+(mode==='vote'?1:-1),0,9999)}));
      }
      const move=e.target.closest('[data-next-stage]')?.dataset;
      if(move)return write(()=>api.move(id,move.nextStage,null,null,move.nextColumn?{column:move.nextColumn}:undefined));
      if(e.target.closest('.bki-read'))return api.workspace().research(id);
      if(e.target.closest('.bki-page'))return write(()=>api.openNote(box.card.notePath));
      if (e.target.closest('.bki-download')) {
        try { api.download(snapshot.cards.find(c => c.id===id).attachment); }
        catch (err) { hint.textContent = err.message; }
        return;
      }
      if (e.target.closest('[data-promote]')) return write(() => api.move(id, 'upcoming'));

      if(mode==='multi'||e.shiftKey){
        const members=expanded([id]);
        return select(selected.has(id)?[...selected].filter(v=>!members.has(v)):[...selected,...members],true);
      }
      if (mode === 'select' && box.type==='text' && e.detail && e.target.closest('.bki-label')) return renameFigure(box);
      if (mode === 'select' || list || !e.detail) api.edit(id);
    });
    on(area, 'dblclick', (e) => {
      if (!list && !frame.contains(e.target) && mode === 'select' && !findBox(e.target) && !e.target.closest('button')) api.create(point(e.clientX, e.clientY));
    });
    on(area, 'wheel', (e) => {
      if (list || action) return;
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault();
        const r = area.getBoundingClientRect();
        scale(Math.exp(-clamp(e.deltaY, -200, 200) / 350), e.clientX - r.left, e.clientY - r.top);
      } else if (freeMode || mode === 'pan' || e.shiftKey || full) {
        e.preventDefault();
        tx -= e.shiftKey ? e.deltaY : e.deltaX;
        if (!e.shiftKey) ty -= e.deltaY;
        autoFit = false; applyView();
      }
    }, { passive: false });
    // Two-finger pan and zoom share the same world origin as wheel and toolbar zoom.
    const touchPair = (e) => {
      const [a, b] = e.touches, r = area.getBoundingClientRect();
      return { x: (a.clientX + b.clientX) / 2 - r.left, y: (a.clientY + b.clientY) / 2 - r.top,
        distance: Math.max(1, Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY)) };
    };
    on(area, 'touchstart', (e) => {
      if (!freeMode || e.touches.length !== 2 || e.target.closest('[data-task-id]')) return;
      finish(null);
      pinch = touchPair(e);
    });
    on(area, 'touchmove', (e) => {
      if (!pinch || e.touches.length !== 2) return;
      e.preventDefault();
      const next = touchPair(e);
      tx += next.x - pinch.x;
      ty += next.y - pinch.y;
      scale(next.distance / pinch.distance, next.x, next.y);
      pinch = next;
    }, { passive: false });
    on(area, 'touchend', () => { pinch = null; });
    on(area, 'touchcancel', () => { pinch = null; });
    const laneAt = (e) => {
      const lane = document.elementFromPoint(e.clientX, e.clientY)?.closest('[data-lane]');
      return lane && laneRoot.contains(lane) && ['upcoming', 'running', 'built'].includes(lane.dataset.lane) ? lane : null;
    };
    const mark = (d, lane) => {
      if (d.lane === lane) return;
      d.lane?.classList.remove('is-target');
      d.lane = lane;
      lane?.classList.add('is-target');
    };
    function erase(d, pos) {
      for (const link of links()) {
        const a = boxes.get(link.from), b = boxes.get(link.to);
        if(a&&b&&touches(connector(a,b,link),pos,10/zoom)){
          if(link.kind)hint.textContent='Manage relationships in Canvas tools';
          else d.removed.add(link);
        }
      }
      for (const stroke of strokes()) if (touches(stroke, pos, 10 / zoom)) d.removed.add(stroke);
      drawInk();
    }
    on(area, 'pointerdown', (e) => {
      if (busy || list || !e.isPrimary || e.button !== 0 || action ||
          e.target.closest('.bki-foot button,.bki-quick,.bki-unfold,[data-add-idea],.bki-embed button,audio,video,.bki-rename')) return;
      const node=e.target.closest('.bki-region');
      if(node){
        const f=regions().find(f=>f.id===node.dataset.frameId);
        if(f&&!e.target.closest('.bki-frame-edit')){
          action={...regionAction(f,node,!!e.target.closest('.bki-frame-size')),key:e.pointerId,x:e.clientX,y:e.clientY};
        }
        return;
      }
      const box = findBox(e.target);
      if (frame.contains(e.target)) {
        if (grip.contains(e.target)) action = { kind: 'board', key: e.pointerId, x: e.clientX, y: e.clientY, origin: boardPos };
        return;
      }
      if (['connect','relation','vote','unvote','branch','linked','layout','fold','impact'].includes(mode) || (e.shiftKey && box) || ((mode === 'pen' || mode === 'erase') && box)) return;
      const kind = box && e.target.closest('.bki-resize') ? 'resize' : mode === 'select' ? (box ? 'move' : e.shiftKey ? 'multi' : 'pan') : (mode === 'multi' && box ? 'move' : mode);
      const d = action = { kind, box, key: e.pointerId, x: e.clientX, y: e.clientY, tx, ty, start: xy(e.clientX, e.clientY), moved: false };
      if (kind === 'shape') {
        d.preview = el('div','bki-note bki-outline');
        d.preview.dataset.shape = shapeKind;
        d.preview.dataset.color = figures[shapeKind].color;
      }
      if (kind === 'resize') { d.width=box.w; d.height=box.h; }
      if (kind === 'move') {
        d.ids = movable(selected.has(box.id)?selected:[box.id]);
        if(!d.ids.has(box.id)){action=null;return}
        d.origins = [...d.ids].map((id) => boxes.get(id)).filter(Boolean).map((b) => ({ b, x: b.x, y: b.y }));
      }
      if (kind === 'multi') { d.rect = el('div', 'bki-rect'); area.append(d.rect); }
      if (kind === 'pen') {
        d.points = [d.start]; d.line = path(d.points);
        ink.append(d.line);
      }
      if (kind === 'erase') { d.removed = new Set(); erase(d, d.start); }
    });
    on(window, 'pointermove', (e) => {
      const d = action;
      if (!d || d.key !== e.pointerId) return;
      const dx = e.clientX - d.x, dy = e.clientY - d.y;
      if (!d.moved && Math.hypot(dx, dy) < 4) return;
      if (!d.moved) {
        d.moved = true;
        area.setPointerCapture(e.pointerId);
        if (d.kind === 'pan') area.classList.add('bki-panning');
        if (d.kind === 'board') frame.classList.add('bki-moving');
        if (d.kind === 'move') for (const { b } of d.origins) b.node.classList.add('bki-moving');
      }
      const p = xy(e.clientX, e.clientY);
      if(d.kind==='region'){
        const x=Math.round(dx/zoom), y=Math.round(dy/zoom);
        styleRegion(d.node,regionBounds(d,x,y));
        if(!d.resizing)for(const o of d.origins)place(o.b,o.x+x,o.y+y);
        drawInk();return;
      }
      if (d.kind === 'resize') {
        const size = dimensions(d.box.type,d.width+dx/zoom,d.height+dy/zoom);
        sizeBox(d.box,size.w,size.h);
        drawInk();
      } else if (d.kind === 'shape') {
        const bounds = shapeBounds(d.start,p);
        if (!d.preview.isConnected) world.append(d.preview);
        Object.assign(d.preview.style,{left:bounds.x+'px',top:bounds.y+'px',
          width:bounds.canvasWidth+'px',height:bounds.canvasHeight+'px'});
      } else if (d.kind === 'board') {
        placeBoard({ x: Math.round(d.origin.x + dx / zoom), y: Math.round(d.origin.y + dy / zoom) });
      } else if (d.kind === 'move') {
        const [mx,my]=offset(d,e);
        for (const { b, x, y } of d.origins) place(b, x+mx, y+my);
        drawInk();
        const r = area.getBoundingClientRect();
        if (e.clientY > r.bottom || e.clientY < r.top || e.clientX < r.left || e.clientX > r.right) {
          if (!d.ghost) {
            d.ghost = d.box.node.cloneNode(true);
            d.ghost.classList.add('bki-ghost');
            d.ghost.removeAttribute('data-idea-id');
            d.ghost.inert = true;
            d.ghost.style.transform = 'scale(' + zoom + ') rotate(-2deg)';
            document.body.append(d.ghost);
          }
          d.ghost.style.left = r.left + tx + d.box.x * zoom + 'px';
          d.ghost.style.top = r.top + ty + d.box.y * zoom + 'px';
        } else { d.ghost?.remove(); d.ghost = null; }
        mark(d, laneAt(e));
      } else if (d.kind === 'pan') {
        tx = d.tx + dx; ty = d.ty + dy; autoFit = false;
        applyView();
      } else if (d.kind === 'multi') {
        const r = area.getBoundingClientRect();
        Object.assign(d.rect.style, { left: Math.min(d.x, e.clientX) - r.left + 'px', top: Math.min(d.y, e.clientY) - r.top + 'px',
          width: Math.abs(dx) + 'px', height: Math.abs(dy) + 'px' });
        const [x, y] = d.start;
        d.selection = [...boxes.values()].filter((b) => b.x < Math.max(x, p[0]) && b.x + b.w > Math.min(x, p[0]) &&
          b.y < Math.max(y, p[1]) && b.y + b.h > Math.min(y, p[1])).map((b) => b.id);
        select(d.selection);
      } else if (d.kind === 'pen' && d.points.length < 1500) {
        const [x, y] = d.points.at(-1);
        if (Math.hypot(x - p[0], y - p[1]) * zoom < 2) return;
        d.points.push(p);
        d.line.setAttribute('d', d.line.getAttribute('d') + ' L' + p.join(','));
      } else if (d.kind === 'erase') erase(d, p);
    });
    function finish(e) {
      const d = action;
      if (!d || (e && d.key !== e.pointerId)) return;
      action = null;
      if (area.hasPointerCapture(d.key)) area.releasePointerCapture(d.key);
      area.classList.remove('bki-panning');
      d.rect?.remove();
      d.ghost?.remove();
      mark(d, null);
      if (d.moved || d.kind === 'shape') { suppress = true; setTimeout(() => { suppress = false; }, 0); }
      if(d.kind==='region'){
        styleRegion(d.node,d.f);
        for(const o of d.origins)place(o.b,o.x,o.y);
        drawInk();
        if(e&&d.moved)saveRegion(d,Math.round((e.clientX-d.x)/zoom),Math.round((e.clientY-d.y)/zoom));
        return;
      }
      if (d.kind === 'shape') {
        d.preview.remove();
        if (e) insertShape(shapeBounds(d.start, d.moved ? xy(e.clientX,e.clientY) : null));
      } else if (d.kind === 'resize') {
        if (!e || !d.moved) {
          sizeBox(d.box,d.width,d.height);
          drawInk();
        } else saveSize(d.box,d.box.w,d.box.h);
      } else if (d.kind === 'board') {
        frame.classList.remove('bki-moving');
        if (!e || !d.moved) return placeBoard(d.origin);
        autoFit = false;
        canvas({ board: boardPos });
      } else if (d.kind === 'move') {
        for (const { b, x, y } of d.origins) {
          b.node.classList.remove('bki-moving');
          place(b, x, y);
        }
        drawInk();
        if (!e || !d.moved) return;
        const lane = laneAt(e);
        if (lane) return write(() => api.move(d.box.id, lane.dataset.lane));
        if (area.contains(document.elementFromPoint(e.clientX, e.clientY))) moveBoxes(d.ids,...offset(d,e));
      } else if (d.kind === 'multi' && d.moved) select(e ? d.selection : snapshot.selected || [], true);
      else if (d.kind === 'pen' && e && d.points.length > 1) {
        canvas({ strokes: [...strokes(), d.points.map(([x, y]) => [Math.round(x), Math.round(y)])] });
      } else if (d.kind === 'erase' && e && d.removed.size) {
        const keep = (item) => !d.removed.has(item);
        canvas({ links: links().filter(keep), strokes: strokes().filter(keep) });
      } else if (!e || d.kind === 'pen') drawInk();
    }
    on(window, 'pointerup', finish);
    on(window, 'pointercancel', (e) => { if (e.pointerId === action?.key) finish(null); });
    on(window, 'blur', () => finish(null));
    on(root, 'keydown', (e) => {
      if(freeMode&&e.shiftKey&&!busy&&['Digit1','Digit2'].includes(e.code)){
        e.preventDefault();
        if(e.code==='Digit1')tool('fit');else zoomTo(getBoxes(selected));
        return;
      }
      if (e.key === 'Escape') {
        if(!panel.hidden){closePanel();controls.tools.focus({preventScroll:true});return}
        if (!chooser.hidden) controls.shapes.focus({preventScroll:true});
        finish(null); setMode('select'); select([], true);
        return;
      }
      if (mode==='shape' && e.key==='Enter' && e.target===area && !action && !busy) {
        e.preventDefault();
        const spec=figures[shapeKind];
        insertShape(center(spec.w,spec.h),true);
        return;
      }
      const box = findBox(e.target);
      if(freeMode&&box&&e.altKey&&e.key==='Enter'&&!busy){
        e.preventDefault();if(e.shiftKey&&api.workspace)linkedTask(box);else branch(box);return;
      }
      if(e.target.closest('audio,video'))return;
      if ((!box && e.target !== grip && e.target !== area) || list || busy) return;
      if (freeMode && box && figures[box.type] && e.target===box.title &&
          !e.altKey && !e.ctrlKey && !e.metaKey && !e.isComposing &&
          (e.key==='F2' || (e.key.length===1 && e.key!==' '))) {
        e.preventDefault();
        renameFigure(box, e.key==='F2' ? undefined : e.key);
        return;
      }
      const delta = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
      if (delta) {
        e.preventDefault();
        const step = e.shiftKey ? 20 : 4;
        if (box && e.target.closest('.bki-resize')) {
          saveSize(box,box.w+delta[0]*step,box.h+delta[1]*step);
          return;
        }
        if (e.target === grip) {
          autoFit = false;
          canvas({ board: { x: boardPos.x + delta[0] * step, y: boardPos.y + delta[1] * step } });
          return;
        }
        if (e.target === area) {
          autoFit = false;
          tx -= delta[0] * 40; ty -= delta[1] * 40;
          applyView();
          return;
        }
        moveBoxes(selected.has(box.id) ? selected : new Set([box.id]), delta[0] * step, delta[1] * step);
      }
    });
    // Crossing the compact breakpoint changes the observed box itself.
    // Apply layout once on the next frame, outside the observer delivery loop.
    let resizeFrame;
    const observer = new ResizeObserver(() => {
      if (resizeFrame != null) return;
      resizeFrame = requestAnimationFrame(() => {
        resizeFrame = null;
        if (!signal.aborted) resize();
      });
    });
    observer.observe(root);
    observer.observe(area);
    observer.observe(frame);
    on(area, 'focusin', (e) => {
      if (!freeMode || e.target === area || !e.target.matches(':focus-visible')) return;
      const rect = area.getBoundingClientRect(), item = e.target.getBoundingClientRect();
      if (item.top < rect.top || item.left < rect.left || item.bottom > rect.bottom || item.right > rect.right) reveal(e.target);
    });
    setMode('select');
    // Commit the initial layout along with the first edit so adding or removing
    // an idea never rearranges the other cards when the board is reloaded.
    function positioned(cards) {
      return cards.map(c => {
        const box = boxes.get(c.id);
        if (!box || c.id===temporary?.id || (Number.isFinite(c.x) && Number.isFinite(c.y))) return c;
        return { ...c, x: box.x, y: box.y };
      });
    }
    // Preserve the original board origin even if a later object extends below the lanes.
    const positionedCanvas = data => freeMode && !data?.board ? {...data,board:boardPos} : data;
    return { update, center, point, select, positioned, positionedCanvas, setFree, isFree: () => freeMode, reveal,
      preview,getCamera,setCamera,
      presentFrames:()=>window.BKFrames.order(api.workspace(),scenes),
      destroy() { clearPreviews();finish(null); observer.disconnect(); life.abort(); setFree(false); root.remove(); } };
  }
  window.BKIdeas = { mount, figures, arrow, path };
})();
