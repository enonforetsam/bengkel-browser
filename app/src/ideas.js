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
      connect: 'Choose the first idea', pen: 'Draw on the canvas', erase: 'Erase drawings or arrows',
    };
    const addTool = (key, glyph, label, text = '') => {
      const b = button('bki-btn', label, api.icon(glyph), text);
      b.dataset.tool = key;
      (['out','in','fit','expand'].includes(key) ? zoomTools : tools).append(b);
      controls[key] = b;
      on(b, 'click', () => tool(key));
    };
    addTool('select', 'mouse-pointer-2', 'Select and move');
    addTool('pan', 'hand', 'Pan canvas');
    addTool('multi', 'square-dashed', 'Select multiple ideas', 'Multi-select');
    addTool('note', 'sticky-note', 'Add sticky note');
    addTool('shapes', 'shapes', 'Shapes and text');
    addTool('image', 'image', 'Add image');
    addTool('file', 'paperclip', 'Add file');
    if(api.research){addTool('research','book-open','Open research library');controls.research.classList.add('bki-insert')}
    addTool('connect', 'move-up-right', 'Connect ideas');
    addTool('pen', 'pencil', 'Draw');
    addTool('erase', 'eraser', 'Erase drawings and connections');
    addTool('out', 'minus', 'Zoom out');
    zoomTools.append(zoomText);
    addTool('in', 'plus', 'Zoom in');
    addTool('fit', 'focus', 'Fit all');
    addTool('expand', 'maximize', 'Expand canvas');

    for (const key of ['note','shapes','image','file']) controls[key].classList.add('bki-insert');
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
    let lines = [], drawings = [];
    const links = () => lines;
    const strokes = () => drawings;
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
      if(freeMode){
        const camera=api.readView?.();
        if(camera&&[camera.x,camera.y,camera.zoom].every(Number.isFinite)&&camera.zoom>=.12&&camera.zoom<=3){
          zoom=camera.zoom;tx=area.clientWidth/2-camera.x*zoom;ty=area.clientHeight/2-camera.y*zoom;
          autoFit=false;applyView();
        }
      }
    }
    function reveal(target) {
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
        if(!autoFit&&area.clientWidth)api.rememberView?.({x:(area.clientWidth/2-tx)/zoom,y:(area.clientHeight/2-ty)/zoom,zoom});
        const grid = 20 * zoom * 2 ** Math.ceil(Math.log2(.55 / zoom));
        area.style.setProperty('--grid-step', grid + 'px');
        area.style.setProperty('--grid-origin', tx + 'px ' + ty + 'px');
      }
      zoomText.textContent = Math.round(zoom * 100) + '%';
      controls.in.disabled = zoom >= 3;
      controls.out.disabled = zoom <= .12;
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
      }
      for (const box of boxes.values()) { include(box.x, box.y); include(box.x + box.w, box.y + box.h); }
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
        if (mode === 'multi' || mode === 'connect') b.title.setAttribute('aria-pressed', String(source === id || selected.has(id)));
        else b.title.removeAttribute('aria-pressed');
      }
    }
    function select(ids, notify = false) {
      selected = new Set(ids);
      highlight();
      if (notify) api.select([...selected]);
    }
    function setMode(next) {
      source = null;
      mode = next;
      area.dataset.mode = mode;
      for (const key of Object.keys(messages)) controls[key].setAttribute('aria-pressed', String(mode === key));
      closeChooser();
      controls.shapes.setAttribute('aria-pressed', String(mode === 'shape'));
      hint.textContent = mode === 'shape'
        ? figures[shapeKind].label + ' · Click or drag to place'
        : messages[mode];
      highlight();
    }
    function tool(key) {
      if (action || busy) return;
      if (key === 'research') return api.research();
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
    function drawInk() {
      ink.replaceChildren();
      for (const link of links()) {
        const a = boxes.get(link.from), b = boxes.get(link.to);
        if (a && b && !action?.removed?.has(link)) ink.append(path(arrow(a, b), 'bki-link'));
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
      const sizing = document.activeElement?.classList.contains('bki-resize');
      const focused = document.activeElement?.closest('[data-idea-id]')?.dataset.ideaId;
      const ideas = next.cards.filter((c) => c.status === 'idea');
      const same = ideas.length === old.size && ideas.every((c) => old.has(c.id));
      snapshot = next;
      lines = Array.isArray(next.canvas?.links) ? next.canvas.links.filter((l) => l?.from != null && l?.to != null) : [];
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
        if (c.tag) foot.prepend(el('span','bki-caption',String(c.tag)));
        const figure = Object.hasOwn(figures, c.shape) ? c.shape : null;
        const type = freeMode && (figure || (hasImage(c) ? 'photo' : c.attachment?.name ? 'file' : 'note'));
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
          const width = spec?.w ?? (type === 'photo' ? 268 : W);
          const height = spec?.h ?? (type === 'photo' ? 220 : H);
          ({ w, h } = dimensions(type, Number.isFinite(c.canvasWidth) ? c.canvasWidth : width,
            Number.isFinite(c.canvasHeight) ? c.canvasHeight : height));
          if (type === 'file') {
            const ext = String(attachment).split('.').pop().slice(0,6).toUpperCase();
            node.prepend(el('span','bki-file-type',api.icon('file-text'),ext));
          }
          const resizeHandle = button('bki-resize','Resize ' + c.title,api.icon('resize'));
          resizeHandle.title = 'Drag to resize or use arrow keys';
          node.append(resizeHandle);
        }
        // An undo can restore an idea without coordinates. Keep its initial slot independent of drag previews.
        if (!anchors.has(c.id)) anchors.set(c.id, {
          x: 450 - W / 2 + (i % cols - (cols - 1) / 2) * (cols > 3 ? 231 : 308),
          y: 33 + Math.floor(i / cols) * rowHeight + [0, 11, -6, 4][i % 4],
        });
        const x = Number.isFinite(c.x) ? c.x : anchors.get(c.id).x;
        const y = Number.isFinite(c.y) ? c.y : anchors.get(c.id).y;
        const box = { node, title, x, y, w, h, type, id: c.id };
        sizeBox(box,w,h);
        place(box, x, y);
        boxes.set(c.id, box);
        world.append(node);
      });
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
    function moveBoxes(ids, dx, dy) {
      autoFit = false;
      commit({ ...(freeMode ? { canvas: { ...snapshot.canvas, board: boardPos } } : {}), cards: snapshot.cards.map((c) => {
        const b = boxes.get(c.id);
        return b && ids.has(c.id) ? { ...c, x: Math.round(b.x + dx), y: Math.round(b.y + dy) } : c;
      }) });
    }
    const findBox = (target) => {
      const node = target.closest('[data-idea-id]');
      return node && [...boxes.values()].find((b) => b.node === node);
    };
    function connect(id) {
      if (source === null) {
        source = id; highlight(); hint.textContent = 'Choose the idea to point to'; return;
      }
      const from = source;
      setMode('select');
      if (from === id || links().some((l) => l.from === from && l.to === id)) return;
      canvas({ links: [...links(), { from, to: id }] });
    }
    on(area, 'click', (e) => {
      if (busy || frame.contains(e.target) || (suppress && e.detail) || e.target.closest('.bki-resize,.bki-rename')) return;
      const box = findBox(e.target);
      if (e.target.closest('[data-add-idea]')) return api.create(center());
      if (!box) {
        if (mode === 'select' || mode === 'multi') select([], true);
        return;
      }
      const { id } = box;
      if (e.target.closest('.bki-download')) {
        try { api.download(snapshot.cards.find(c => c.id===id).attachment); }
        catch (err) { hint.textContent = err.message; }
        return;
      }
      if (e.target.closest('[data-promote]')) return write(() => api.move(id, 'upcoming'));
      if (mode === 'connect') return connect(id);
      if (mode === 'multi' || e.shiftKey) return select(selected.has(id) ? [...selected].filter((v) => v !== id) : [...selected, id], true);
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
        if (a && b && touches(arrow(a, b), pos, 10 / zoom)) d.removed.add(link);
      }
      for (const stroke of strokes()) if (touches(stroke, pos, 10 / zoom)) d.removed.add(stroke);
      drawInk();
    }
    on(area, 'pointerdown', (e) => {
      if (busy || list || !e.isPrimary || e.button !== 0 || action || e.target.closest('[data-promote],[data-add-idea],.bki-download,.bki-rename')) return;
      const box = findBox(e.target);
      if (frame.contains(e.target)) {
        if (grip.contains(e.target)) action = { kind: 'board', key: e.pointerId, x: e.clientX, y: e.clientY, origin: boardPos };
        return;
      }
      if (mode === 'connect' || (e.shiftKey && box) || ((mode === 'pen' || mode === 'erase') && box)) return;
      const kind = box && e.target.closest('.bki-resize') ? 'resize' : mode === 'select' ? (box ? 'move' : e.shiftKey ? 'multi' : 'pan') : (mode === 'multi' && box ? 'move' : mode);
      const d = action = { kind, box, key: e.pointerId, x: e.clientX, y: e.clientY, tx, ty, start: xy(e.clientX, e.clientY), moved: false };
      if (kind === 'shape') {
        d.preview = el('div','bki-note bki-outline');
        d.preview.dataset.shape = shapeKind;
        d.preview.dataset.color = figures[shapeKind].color;
      }
      if (kind === 'resize') { d.width=box.w; d.height=box.h; }
      if (kind === 'move') {
        d.ids = selected.has(box.id) ? selected : new Set([box.id]);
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
        for (const { b, x, y } of d.origins) place(b, x + dx / zoom, y + dy / zoom);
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
        if (area.contains(document.elementFromPoint(e.clientX, e.clientY))) moveBoxes(d.ids, (e.clientX - d.x) / zoom, (e.clientY - d.y) / zoom);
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
      if (e.key === 'Escape') {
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
    const observer = new ResizeObserver(resize);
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
        if (!box || (Number.isFinite(c.x) && Number.isFinite(c.y))) return c;
        return { ...c, x: box.x, y: box.y };
      });
    }
    // Preserve the original board origin even if a later object extends below the lanes.
    const positionedCanvas = data => freeMode && !data?.board ? {...data,board:boardPos} : data;
    return { update, center, point, select, positioned, positionedCanvas, setFree, isFree: () => freeMode, reveal,
      destroy() { finish(null); observer.disconnect(); life.abort(); setFree(false); root.remove(); } };
  }
  window.BKIdeas = { mount, figures };
})();
