// Bengkel brain map: every bench as a node in its bench colour, its brain's notes around it, and the [[links]]
// between them. Zero dependencies: a small force layout drawn in SVG, pan and zoom (wheel, drag, pinch, buttons,
// keys), labels kept at a constant screen size and placed so they never overlap (a hidden label shows on hover,
// focus or selection), and select / open callbacks. The List view in app.js has the same content as text.
// Mounted by app.js: window.BengkelMap.mount(el, { graph, hrefFor, colourOf, onSelect, onOpen, toolbar }).
'use strict';
(() => {
  const NS = 'http://www.w3.org/2000/svg';
  const svgEl = (tag, attrs = {}, ...kids) => {
    const el = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attrs)) if (v != null) el.setAttribute(k, String(v));
    for (const c of kids) if (c != null) el.append(c instanceof Node ? c : document.createTextNode(String(c)));
    return el;
  };
  const CORE = new Set(['context', 'decisions', 'log']);
  const radius = (n) => (n.kind === 'project' ? 20 : n.kind === 'outside' ? 5 : CORE.has(n.role) ? 8 : 6);
  const LABEL_PX = 12; // on-screen label size, whatever the zoom

  // Deterministic pseudo-random (so the same brains give the same picture).
  function rng(seed) { let s = seed >>> 0 || 1; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
  function hash(str) { let x = 2166136261; for (let i = 0; i < str.length; i++) x = Math.imul(x ^ str.charCodeAt(i), 16777619); return x >>> 0; }

  // A plain force layout: repulsion between all nodes, springs along edges, a pull to the centre. Settled up front.
  function layout(graph, seedOnly=false) {
    const nodes = graph.nodes.map((n) => ({ ...n, x: 0, y: 0, vx: 0, vy: 0 }));
    const byId = new Map(nodes.map((n) => [n.id, n]));
    const edges = graph.edges.map((e) => ({ ...e, a: byId.get(e.from), b: byId.get(e.to) })).filter((e) => e.a && e.b && e.a !== e.b);
    if (graph.positions?.length===2*nodes.length) {
      nodes.forEach((n,i)=>{n.x=graph.positions[2*i];n.y=graph.positions[2*i+1]});
      return {nodes,edges};
    }
    const projects = nodes.filter((n) => n.kind === 'project');
    const R = 140 + projects.length * 36;
    projects.forEach((p, i) => { const a = (i / Math.max(1, projects.length)) * Math.PI * 2; p.x = Math.cos(a) * R; p.y = Math.sin(a) * R; });
    const owner = new Map();
    for (const e of edges) if (e.kind === 'has') owner.set(e.b.id, e.a);
    for (const n of nodes) {
      if (n.kind === 'project') continue;
      const r = rng(hash(n.id)), home = owner.get(n.id) || { x: 0, y: 0 };
      const a = r() * Math.PI * 2, d = 60 + r() * 60;
      n.x = home.x + Math.cos(a) * d; n.y = home.y + Math.sin(a) * d;
    }
    if(seedOnly)return {nodes,edges};
    const steps = nodes.length > 400 ? 160 : 320;
    for (let s = 0; s < steps; s++) {
      const alpha = 1 - s / steps;
      for (let i = 0; i < nodes.length; i++) {
        const a = nodes[i];
        for (let j = i + 1; j < nodes.length; j++) {
          const b = nodes[j];
          let dx = a.x - b.x, dy = a.y - b.y, d2 = dx * dx + dy * dy;
          if (d2 < 0.01) { dx = (i - j) * 0.1; dy = 0.1; d2 = dx * dx + dy * dy; }
          if (d2 > 250000) continue;
          const strength = (a.kind === 'project' && b.kind === 'project' ? 12000 : 2200) / d2;
          const f = strength * alpha, d = Math.sqrt(d2);
          a.vx += (dx / d) * f; a.vy += (dy / d) * f; b.vx -= (dx / d) * f; b.vy -= (dy / d) * f;
        }
      }
      for (const e of edges) {
        const want = e.kind === 'has' ? 85 : 110, k = e.kind === 'has' ? 0.06 : 0.025;
        const dx = e.b.x - e.a.x, dy = e.b.y - e.a.y, d = Math.sqrt(dx * dx + dy * dy) || 1;
        const f = (d - want) * k * alpha;
        e.a.vx += (dx / d) * f; e.a.vy += (dy / d) * f; e.b.vx -= (dx / d) * f; e.b.vy -= (dy / d) * f;
      }
      for (const n of nodes) {
        n.vx -= n.x * 0.004 * alpha; n.vy -= n.y * 0.004 * alpha;
        n.vx *= 0.6; n.vy *= 0.6;
        const max = 30; n.x += Math.max(-max, Math.min(max, n.vx)); n.y += Math.max(-max, Math.min(max, n.vy));
      }
    }
    return { nodes, edges };
  }

  function bounds(nodes) {
    if (!nodes.length) return { x: -100, y: -100, w: 200, h: 200 };
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const n of nodes) { x0 = Math.min(x0, n.x); y0 = Math.min(y0, n.y); x1 = Math.max(x1, n.x); y1 = Math.max(y1, n.y); }
    const pad = 80;
    return { x: x0 - pad, y: y0 - pad, w: x1 - x0 + pad * 2, h: y1 - y0 + pad * 2 };
  }

  function mount(container, { graph, hrefFor, colourOf, onSelect, onOpen, toolbar }) {
    const { nodes, edges } = layout(graph);
    const svg = svgEl('svg', { class: 'bk-map-svg', role: 'group', 'aria-label': `Brain map: ${nodes.filter((n) => n.kind === 'project').length} benches and ${nodes.filter((n) => n.kind === 'note').length} notes. Enter selects a node, Enter again opens it. Arrow keys pan, plus and minus zoom, 0 fits. The list view has the same content as text.` });
    const world = svgEl('g', { class: 'bk-map-world' });
    const edgeLayer = svgEl('g', { class: 'bk-map-edges' }), nodeLayer = svgEl('g', { class: 'bk-map-nodes' }), labelLayer = svgEl('g', { class: 'bk-map-labels', 'aria-hidden': 'true' });
    world.append(edgeLayer, nodeLayer, labelLayer);
    svg.append(world);
    const edgeEls = edges.map((e) => edgeLayer.appendChild(svgEl('line', { class: `bk-edge is-${e.kind}`, x1: e.a.x.toFixed(1), y1: e.a.y.toFixed(1), x2: e.b.x.toFixed(1), y2: e.b.y.toFixed(1) })));
    const linked = new Map(nodes.map((n) => [n.id, new Set()]));
    for (const e of edges) { linked.get(e.a.id).add(e.b.id); linked.get(e.b.id).add(e.a.id); }
    const degree = (n) => linked.get(n.id).size;
    const els = new Map(); // id -> { g, label, w }
    let selected = null, hover = null;

    for (const n of [...nodes].sort((a, b) => (a.kind === 'project') - (b.kind === 'project'))) {
      const r = radius(n);
      const kindCls = n.kind === 'note' ? (CORE.has(n.role) ? 'is-note is-core' : 'is-note') : `is-${n.kind}`;
      const title = n.kind === 'project' ? `${n.label}: bench (${n.inProgress || 0} in progress, ${n.upcoming || 0} upcoming, ${n.built || 0} built)`
        : n.kind === 'outside' ? `${n.path} (outside the brains)` : n.path;
      const g = svgEl('g', { class: `bk-node ${kindCls} ${colourOf ? colourOf(n) : ''}`, transform: `translate(${n.x.toFixed(1)} ${n.y.toFixed(1)})`,
        'data-id': n.id, tabindex: '0', role: 'button', 'aria-label': title });
      const hit = svgEl('circle', { r: 23, class: 'bk-node-hit' }); // a 46 px target at any zoom (resized with the labels)
      g.append(svgEl('title', {}, title), hit);
      if (n.kind === 'project') g.append(svgEl('circle', { r: r + 5, class: 'bk-node-halo' }));
      g.append(svgEl('circle', { r, class: 'bk-node-dot' }));
      nodeLayer.append(g);
      const text = n.kind === 'project' ? n.label : n.label.length > 24 ? n.label.slice(0, 23) + '…' : n.label;
      const label = svgEl('text', { class: `bk-label ${kindCls}`, x: n.x.toFixed(1), y: (n.y + r).toFixed(1), dy: n.kind === 'project' ? '1.35em' : '1.2em', 'text-anchor': 'middle' }, text);
      labelLayer.append(label);
      els.set(n.id, { g, label, hit, w: 0, n });
      g.addEventListener('click', (ev) => { if (moved) { ev.preventDefault(); return; } activate(n); });
      g.addEventListener('dblclick', (ev) => { ev.preventDefault(); if (onOpen && hrefFor(n)) onOpen(n); });
      g.addEventListener('keydown', (ev) => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); activate(n); } });
      g.addEventListener('pointerenter', () => { hover = n; highlight(); }); g.addEventListener('pointerleave', () => { if (hover === n) { hover = null; highlight(); } });
      g.addEventListener('focus', () => { hover = n; highlight(); }); g.addEventListener('blur', () => { if (hover === n) { hover = null; highlight(); } });
    }
    function activate(n) {
      if (selected === n && onOpen && hrefFor(n)) { onOpen(n); return; }
      select(n.id, false);
    }
    function highlight() {
      const f = hover || selected;
      svg.classList.toggle('is-focusing', !!f);
      for (const [id, x] of els) {
        const near = !!f && (id === f.id || linked.get(f.id).has(id));
        x.g.classList.toggle('is-near', near); x.label.classList.toggle('is-near', near);
        x.g.classList.toggle('is-sel', selected?.id === id); x.label.classList.toggle('is-sel', selected?.id === id);
        x.label.classList.toggle('is-hover', hover?.id === id);
      }
      edges.forEach((e, i) => edgeEls[i].classList.toggle('is-near', !!f && (e.a === f || e.b === f)));
      schedule();
    }
    function select(id, pan = true) {
      const x = els.get(id);
      selected = x ? x.n : null;
      highlight();
      if (selected && pan) {
        const r = toScreenRect();
        const sx = (selected.x - r.ox) / r.s, sy = (selected.y - r.oy) / r.s;
        if (sx < 40 || sy < 40 || sx > r.w - 40 || sy > r.h - 40) { view = { ...view, x: selected.x - view.w / 2, y: selected.y - view.h / 2 }; apply(); }
        x.g.focus({ preventScroll: true });
      }
      onSelect?.(selected);
    }

    // View box pan/zoom.
    const home = bounds(nodes);
    let view = { ...home };
    // Screen geometry for the current view (preserveAspectRatio meet): world = o + screen * s.
    function toScreenRect() {
      const r = svg.getBoundingClientRect();
      const s = Math.max(view.w / (r.width || 1), view.h / (r.height || 1));
      return { s, ox: view.x + (view.w - r.width * s) / 2, oy: view.y + (view.h - r.height * s) / 2, w: r.width, h: r.height, left: r.left, top: r.top };
    }
    const apply = () => { svg.setAttribute('viewBox', `${view.x.toFixed(1)} ${view.y.toFixed(1)} ${view.w.toFixed(1)} ${view.h.toFixed(1)}`); schedule(); };
    const fit = () => { view = { ...home }; apply(); };
    const toWorld = (cx, cy) => { const r = toScreenRect(); return { x: r.ox + (cx - r.left) * r.s, y: r.oy + (cy - r.top) * r.s, s: r.s }; };
    const zoom = (factor, cx, cy) => {
      const r = svg.getBoundingClientRect();
      const p = toWorld(cx ?? r.left + r.width / 2, cy ?? r.top + r.height / 2);
      const w = Math.min(home.w * 8, Math.max(home.w / 12, view.w * factor)), f = w / view.w;
      view = { x: p.x - (p.x - view.x) * f, y: p.y - (p.y - view.y) * f, w, h: view.h * f };
      apply();
    };

    // Labels: constant on-screen size; greedy placement by priority so that no two visible labels overlap.
    let raf = 0, measured = false;
    function schedule() { if (!raf) raf = requestAnimationFrame(() => { raf = 0; placeLabels(); }); }
    function placeLabels() {
      const r = toScreenRect();
      if (!r.w) return;
      labelLayer.setAttribute('font-size', (LABEL_PX * r.s).toFixed(3));
      for (const x of els.values()) x.hit.setAttribute('r', Math.max(radius(x.n) + 2, 23 * r.s).toFixed(2));
      if (!measured || (graph.adaptiveLabels && measured !== r.s)) {
        // SVG glyph bounds include the actual font, baseline and dy. WebKit can
        // round text metrics differently at each zoom. Read before writing.
        for (const x of els.values()) {
          if (graph.adaptiveLabels) x.bounds = x.label.getBBox();
          else x.w = x.label.getComputedTextLength() / r.s;
        }
        measured = r.s;
      }
      const f = hover || selected;
      const prio = (n) => (f && (n.id === f.id) ? 0 : f && linked.get(f.id).has(n.id) ? 1 : n.kind === 'project' ? 2 : CORE.has(n.role) ? 4 : n.kind === 'outside' ? 6 : 5) * 1000 - degree(n);
      const order = [...els.values()].sort((a, b) => prio(a.n) - prio(b.n));
      // Node dots are obstacles too, so a label never covers another node.
      const dots = [...els.values()].map((x) => { const rr = radius(x.n) / r.s + 2, cx = (x.n.x - r.ox) / r.s, cy = (x.n.y - r.oy) / r.s; return { id: x.n.id, x0: cx - rr, x1: cx + rr, y0: cy - rr, y1: cy + rr }; });
      // Keep the full footprint of floating controls clear, including when
      // a phone rotates or a pan brings a selected node into that corner.
      const controls = toolbar?.getBoundingClientRect();
      const behindControls = box => controls &&
        box.x0 < controls.right - r.left && box.x1 > controls.left - r.left &&
        box.y0 < controls.bottom - r.top && box.y1 > controls.top - r.top;
      const placed = [];
      for (const x of order) {
        const n = x.n, big = n.kind === 'project' ? 1.17 : 1;
        const b = x.bounds, pad = 3;
        const w = b ? b.width / r.s + 2 * pad : x.w + 6;
        const hgt = b ? b.height / r.s + 2 * pad : LABEL_PX * big * 1.3;
        const cx = ((b ? b.x + b.width / 2 : n.x) - r.ox) / r.s;
        const top = b ? (b.y - r.oy) / r.s - pad : (n.y + radius(n) - r.oy) / r.s + LABEL_PX * 0.35 * big;
        const base = { x0: cx - w / 2, x1: cx + w / 2, y0: top, y1: top + hgt };
        const fits = box => {
          if (box.x0 < 0 || box.x1 > r.w || box.y0 < 0 || box.y1 > r.h || behindControls(box)) return false;
          const hits = b => b.x0 < box.x1 && box.x0 < b.x1 && b.y0 < box.y1 && box.y0 < b.y1;
          return !placed.some(hits) && ((!graph.adaptiveLabels && n.kind === 'project') || !dots.some(d => d.id !== n.id && hits(d)));
        };
        let box = fits(base) ? base : null;
        // In tight clusters, label direct neighbors above or beside their dots.
        // Bound the extra collision checks while zooming large graphs.
        if (!box && graph.adaptiveLabels && (nodes.length <= 100 || (f && linked.get(f.id).has(n.id) && placed.length < 24))) {
          const rise = top + hgt / 2 - (n.y - r.oy) / r.s;
          const side = w / 2 + radius(n) / r.s + 4;
          for (const [dx,dy] of [[0,-2*rise],[side,-rise],[-side,-rise]]) {
            const alt = { x0: base.x0+dx, x1: base.x1+dx, y0: top+dy, y1: top+dy+hgt };
            if (fits(alt)) { box = alt; break; }
          }
        }
        if (!box && f && n.id === f.id && !behindControls(base)) box = base;
        if (box) placed.push(box);
        if (box && box !== base) x.label.setAttribute('transform', 'translate(' + (box.x0-base.x0)*r.s + ' ' + (box.y0-top)*r.s + ')');
        else if (x.label.hasAttribute('transform')) x.label.removeAttribute('transform');
        x.label.classList.toggle('is-hidden', !box);
      }
    }
    if (document.fonts?.ready) document.fonts.ready.then(() => { measured = false; schedule(); });
    const resize = new ResizeObserver(() => schedule());
    resize.observe(container);
    if (toolbar) resize.observe(toolbar);

    svg.addEventListener('wheel', (e) => { e.preventDefault(); zoom(Math.exp(e.deltaY * 0.0015), e.clientX, e.clientY); }, { passive: false });
    const pts = new Map(); let moved = false, start = null, pinch = null;
    svg.addEventListener('pointerdown', (e) => {
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); moved = false;
      if (pts.size === 1) start = { x: e.clientX, y: e.clientY, view: { ...view } };
      if (pts.size === 2) { const [a, b] = [...pts.values()]; pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), w: view.w }; }
    });
    svg.addEventListener('pointermove', (e) => {
      if (!pts.has(e.pointerId)) return;
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pts.size === 2 && pinch) {
        const [a, b] = [...pts.values()], d = Math.hypot(a.x - b.x, a.y - b.y);
        if (d > 0) { zoom((pinch.w * (pinch.d / d)) / view.w, (a.x + b.x) / 2, (a.y + b.y) / 2); moved = true; }
        return;
      }
      if (!start) return;
      const dx = e.clientX - start.x, dy = e.clientY - start.y;
      if (!moved && Math.hypot(dx, dy) < 5) return;
      if (!moved) svg.setPointerCapture?.(e.pointerId);
      moved = true; svg.classList.add('is-dragging');
      const s = toScreenRect().s;
      view = { ...view, x: start.view.x - dx * s, y: start.view.y - dy * s }; apply();
    });
    const up = (e) => { pts.delete(e.pointerId); if (pts.size < 2) pinch = null; if (!pts.size) { start = null; svg.classList.remove('is-dragging'); setTimeout(() => { moved = false; }, 0); } };
    svg.addEventListener('pointerup', up); svg.addEventListener('pointercancel', up);
    svg.addEventListener('click', (e) => { if (!moved && !e.target.closest('.bk-node') && selected) { selected = null; highlight(); onSelect?.(null); } });
    svg.addEventListener('keydown', (e) => {
      const step = view.w * 0.1;
      const k = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key];
      if (k) { e.preventDefault(); view = { ...view, x: view.x + k[0], y: view.y + k[1] }; apply(); }
      else if (e.key === '+' || e.key === '=') zoom(0.8); else if (e.key === '-') zoom(1.25); else if (e.key === '0') fit();
      else if (e.key === 'Escape' && selected) { e.stopPropagation(); selected = null; highlight(); onSelect?.(null); }
    });
    svg.setAttribute('tabindex', '0');
    container.replaceChildren(svg);
    apply();
    return { zoomIn: () => zoom(0.8), zoomOut: () => zoom(1.25), fit,
      getCamera:()=>({...view}),
      setCamera:({x,y,w,h})=>{if([x,y,w,h].every(Number.isFinite)&&w>0&&h>0){view={x,y,w,h};apply()}},
      select: (id, pan=true) => select(id, pan), destroy: () => resize.disconnect() };
  }

  globalThis.BengkelMap = { mount, layout };
})();
