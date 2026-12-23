// Edit the complete Markdown file, never the shortened note returned by the preview API.
'use strict';
window.BKNotes = (() => {
  const { brain, store, route } = window.BengkelBrowser;
  const B = window.BKBrain;
  const coreNames = new Map([['context.md', 'Context'], ['decisions.md', 'Decisions'], ['log.md', 'Log']]);
  const relative = path => path.slice(path.indexOf('/') + 1);
  const label = path => coreNames.get(relative(path)) || relative(path).replace(/\.md$/i, '');
  const key = path => path.replace(/\.md$/i, '').toLowerCase();
  const isSample = api => api.sample?.files && store.io.get(api.project.id + '/' + B.META) == null;
  const source = api => isSample(api) ? {
    list: () => [...api.sample.files.keys()], get: path => api.sample.files.get(path)
  } : store.io;

  function open(api, path) {
    const { project, h, button, field, input, modal, submit } = api;
    const m = modal('Project notes', 'ws-notes');
    const prefix = project.id + '/';
    const all = () => source(api).list().filter(p => p.startsWith(prefix) && B.safeRel(p)
      && /\.md$/i.test(p) && !relative(p).split('/').some(s => s.startsWith('.'))).sort();
    const title = input('', 'Launch checklist', 80);
    const name = field('Note name', title);
    const filename = h('strong', 'nt-file');
    const editor = h('textarea', 'ws-input nt-editor');
    editor.setAttribute('aria-label', 'Markdown');
    editor.placeholder = 'Write in Markdown. Link to a note with [[context]].';
    const links = h('div', 'nt-links');
    const status = h('span', 'ws-hint nt-status');
    status.setAttribute('role', 'status');
    const list = h('nav', 'nt-list');
    list.setAttribute('aria-label', 'Notes in ' + project.name);
    const create = button('New note', 'plus', () => load(null), 'ws-btn outline');
    const goMap = button('Project map', 'network', () => {
      if (leave()) { m.close(); return map(api); }
    });
    const rail = h('div', 'nt-rail', create, list);
    const main = h('div', 'nt-main', filename, name, editor, links);
    m.body.append(h('div', 'nt-layout', rail, main));
    m.footer.append(goMap, status);

    let current, original, baseline, busy = false;
    const dirty = () => editor.value !== baseline || (!current && !!title.value.trim());
    const leave = () => !busy && (!dirty() || confirm('Discard the changes to this note?'));
    // The workspace close button and Escape use separate handlers.
    const guard = e => {
      if (e.type === 'click' && !e.target.closest('.ws-modal-title button')) return;
      if (!leave()) { e.preventDefault(); e.stopImmediatePropagation(); }
    };
    m.d.addEventListener('cancel', guard, true);
    m.d.addEventListener('click', guard, true);
    const unload = e => { if (dirty() || busy) { e.preventDefault(); e.returnValue = ''; } };
    window.addEventListener('beforeunload', unload);
    m.d.addEventListener('close', () => window.removeEventListener('beforeunload', unload), { once: true });

    function drawList() {
      const core = [...coreNames.keys()].map(k => prefix + k);
      list.replaceChildren(...[...new Set([...core, ...all()])].map(p => {
        const item = button(label(p), 'file-text', () => load(p), 'ws-btn nt-item');
        item.title = relative(p);
        if (current === p) item.setAttribute('aria-current', 'page');
        return item;
      }));
    }
    function drawLinks() {
      const targets = B.linksIn(editor.value);
      links.replaceChildren(h('span', 'ws-hint', 'Link notes with [[note-name]].'));
      if (!targets.length) return;
      const paths = all();
      for (const target of targets) {
        const k = key(target);
        const hit = paths.find(p => key(p) === k || key(relative(p)) === k);
        if (hit) links.append(button(label(hit), 'link-2', () => load(hit), 'ws-btn nt-link'));
        else links.append(h('span', 'ws-hint', '[[' + target + ']]'));
      }
    }
    function paintState() {
      status.textContent = dirty() ? 'Unsaved changes' : '';
      save.disabled = !dirty() || busy;
    }
    function load(p, force = false) {
      if (!force && ((p && current === p) || !leave())) return;
      current = p;
      original = p ? source(api).get(p) : undefined;
      name.hidden = !!p;
      title.value = '';
      filename.hidden = !p;
      filename.textContent = project.name + (p ? ' / ' + relative(p) : '');
      editor.value = original ?? (p ? '# ' + label(p) + '\n\n' : '');
      baseline = editor.value;
      editor.scrollTop = 0;
      m.error.textContent = '';
      drawList();
      drawLinks();
      paintState();
      if (m.d.open) (p ? editor : title).focus();
    }
    title.oninput = paintState;
    title.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); editor.focus(); } };
    editor.oninput = () => { paintState(); drawLinks(); };
    const save = submit(m, 'Save note', async () => {
      const base = title.value.trim().replace(/\.md$/i, '').toLowerCase()
        .replace(/[^\p{L}\p{N}\p{M}]+/gu, '-').replace(/^-|-$/g, '');
      if (!current && !base) throw new Error('Give this note a name.');
      const dest = current || prefix + base + '.md';
      if (!current && all().some(p => key(p) === key(dest))) throw new Error('A note with this name already exists. Choose another name.');
      let text = editor.value || (!current ? '# ' + title.value.trim() + '\n' : '');
      if (original?.includes('\r\n')) text = text.replace(/\n/g, '\r\n');
      if (text.length > 200000) throw new Error('This note exceeds 200,000 characters. Shorten it before saving. The original is unchanged.');
      busy = true;
      m.body.inert = true;
      try {
        await api.materialize();
        if (store.io.get(dest) !== original) throw new Error('This note changed elsewhere. Copy your edits and reopen it.');
        const removed = await brain.writeNote(project, dest, text);
        if(current)BKPassages.local(api,relative(dest)).save(baseline);
        load(dest, true);
        await BKPassages.recheck(api);
        status.textContent = removed.length ? 'Saved. Redacted ' + removed.length + ' possible secrets.' : 'Saved';
      } finally {
        busy = false;
        m.body.inert = false;
        // submit() unlocks the button after this handler returns.
        requestAnimationFrame(() => { save.disabled = !dirty() || busy; });
      }
    });
    m.d.addEventListener('keydown', e => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); save.click(); }
    });
    const requested = path && !path.startsWith(prefix) ? prefix + path : path;
    load(requested && all().includes(requested) ? requested : prefix + 'context.md', true);
    m.show(list.querySelector('[aria-current]'));
  }

  async function graphFor(api) {
    if (!isSample(api)) return route('GET', '/api/brains/graph');
    const p = api.project;
    const { nodes, edges } = B.create(source(api)).graph(p);
    const root = { id: 'p:' + p.id, kind: 'project', project: p.id, label: p.name };
    return { nodes: [root, ...nodes], edges: [...edges, ...nodes.map(n => ({ from: root.id, to: n.id, kind: 'has' }))] };
  }

  async function map(api) {
    const { h, modal, button, tool } = api;
    const graph = await graphFor(api);
    const m = modal('Project map', 'ws-map');
    const canvas = h('div', 'bk-map-canvas');
    const stage = h('div', 'bk-map-stage', canvas);
    const info = h('aside', 'nt-info');
    info.setAttribute('aria-live', 'polite');
    const directory = h('div', 'nt-directory');
    const world = h('div', 'nt-world', stage, info);
    const projects = graph.nodes.filter(n => n.kind === 'project');
    const colors = new Map(projects.map((p, i) => [p.project, 'is-c' + i % 8]));
    const byId = new Map(graph.nodes.map(n => [n.id, n]));
    let view, opening = false;
    const canOpen = n => n.kind === 'project' || n.kind === 'note';
    async function navigate(n) {
      if (opening || !canOpen(n)) return;
      opening = true;
      try {
        const next = api.project.id === n.project ? api : await api.openProject(n.project);
        m.close();
        if (n.kind === 'note') open(next, n.path);
      } catch (err) { m.error.textContent = err.message; }
      finally { opening = false; }
    }
    function show(n) {
      if (!n) {
        info.replaceChildren(h('h3', '', 'Explore your notes'), h('p', 'ws-hint', 'Choose a project or note to see its links. Drag to move around or pinch to zoom.'));
        return;
      }
      info.replaceChildren(h('h3', '', n.kind === 'note' ? label(n.path) : n.label));
      if (n.path) info.append(h('span', 'ws-hint', n.path));
      if (canOpen(n)) info.append(button(n.kind === 'note' ? 'Open note' : 'Open project', 'arrow-up-right', () => navigate(n), 'ws-btn main'));
      if (n.kind === 'note') {
        const content = source(api).get(n.path) || '';
        info.append(h('p', 'nt-excerpt', content.replace(/^#[^\n]*\n/, '').trim().slice(0, 400)));
      }
      if (n.kind === 'outside') info.append(h('p', 'ws-hint', 'This link has no matching note.'));
      const connections = (title, field, other, kind) => {
        const nodes = graph.edges.filter(e => e.kind === kind && e[field] === n.id).map(e => byId.get(e[other])).filter(Boolean);
        if (nodes.length) info.append(h('strong', '', title), ...nodes.map(t => button(t.label, 'link-2', () => view.select(t.id), 'ws-btn nt-link')));
      };
      connections('Notes', 'from', 'to', 'has');
      connections('Links to', 'from', 'to', 'link');
      connections('Linked from', 'to', 'from', 'link');
      info.scrollTop = 0;
    }
    for (const p of projects) {
      const notes = graph.nodes.filter(n => n.kind === 'note' && n.project === p.project);
      directory.append(h('section', '', button(p.label, 'folder-open', () => navigate(p), 'ws-btn nt-project'),
        notes.map(n => button(label(n.path), 'file-text', () => navigate(n), 'ws-btn nt-item'))));
    }
    const toggle = button('List', 'list', () => {
      world.hidden = !world.hidden;
      directory.hidden = !world.hidden;
      zoom.hidden = world.hidden;
      toggle.replaceChildren(api.icon(world.hidden ? 'network' : 'list'), world.hidden ? 'Map' : 'List');
    }, 'ws-btn outline');
    const zoom = h('div', 'nt-zoom', tool('Zoom out', 'zoom-out', () => view.zoomOut()),
      button('Fit', null, () => view.fit()), tool('Zoom in', 'zoom-in', () => view.zoomIn()));
    m.body.append(world, directory);
    directory.hidden = true;
    m.footer.append(toggle, zoom);
    m.show(toggle);
    show(null);
    view = window.BengkelMap.mount(canvas, {
      graph, hrefFor: n => canOpen(n) ? n.id : null, colourOf: n => colors.get(n.project) || '',
      onSelect: show, onOpen: navigate
    });
    canvas.querySelector('svg').setAttribute('aria-label', 'Project map. Press Enter to select, then Enter again to open. Arrow keys pan, plus and minus zoom, 0 fits.');
  }
  const wiki = (api, surface, path) => window.BKWiki.wiki(api, surface, path, source);
  return { open, map, wiki };
})();
