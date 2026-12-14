// Bengkel in the browser: the host for the shared web UI (web/app.js). It answers the UI's /api calls itself
// (no server, no network), keeps benches and brains in the storage you choose, and adds the browser-only
// pieces: settings, import/export, the chat key. Loaded before app.js.
'use strict';
(() => {
  const B = window.BKBrain, Z = window.BKZip, S = window.BKStore, C = window.BKChat, SEC = window.BKSecrets;
  const PREF_STORAGE = 'bengkel.storage';
  const tz = (() => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'; } catch { return 'UTC'; } })();
  const nowIso = () => new Date().toISOString();

  // ---------- tiny DOM helper ----------
  function h(tag, attrs = {}, ...kids) {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v == null || v === false) continue;
      if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
      else if (k === 'class') el.className = v;
      else if (k in el && typeof v !== 'string') el[k] = v;
      else el.setAttribute(k, v === true ? '' : v);
    }
    for (const c of kids.flat()) if (c != null && c !== false) el.append(c instanceof Node ? c : String(c));
    return el;
  }
  const fail = (status, message) => Object.assign(new Error(message), { status });

  // ---------- benches, tasks, brain ----------
  const brain = B.create(S.io, (t) => SEC.scrub(t));
  const metaPath = (id) => `${id}/${B.META}`;
  function parseMeta(text) {
    if (text === undefined) return {};
    try {
      const m = JSON.parse(text);
      if (m && typeof m === 'object' && !Array.isArray(m) && (m.tasks === undefined || Array.isArray(m.tasks))) return m;
    } catch { /* preserve unreadable data */ }
    throw new Error('Project data could not be read. Check the original file or restore a backup.');
  }
  const readMeta = (id) => parseMeta(S.io.get(metaPath(id)));
  const writeMeta = (id, m) => S.io.put(metaPath(id), JSON.stringify(m, null, 2) + '\n');
  const titleOf = (id) => { const m = /^# (.+?): context\s*$/m.exec(S.io.get(`${id}/context.md`) || ''); return m ? m[1].trim() : id; };

  function benches() {
    const ids = new Set();
    for (const f of S.io.list()) { const [d, name, ...rest] = f.split('/'); if (!rest.length && (name === 'context.md' || name === B.META)) ids.add(d); }
    return [...ids].map((id) => { const m = readMeta(id); return { id, name: m.name || titleOf(id), createdAt: m.createdAt || null, removed: !!m.removed, tasks: Array.isArray(m.tasks) ? m.tasks : [] }; })
      .filter((p) => !p.removed).sort((a, b) => a.id.localeCompare(b.id));
  }
  const findBench = (ref) => {
    const key = B.slug(ref), all = benches();
    const p = all.find((x) => x.id === ref) || all.find((x) => x.id === key) || all.find((x) => B.slug(x.name) === key) || (key && all.find((x) => x.id.startsWith(key)));
    if (!p) throw fail(404, `No project called "${B.oneLine(ref, 60)}".`);
    return p;
  };
  const group = (s) => (s === 'idea' ? 'idea' : s === 'upcoming' ? 'upcoming' : s === 'built' ? 'built' : 'in-progress');
  const publicTask = (t) => ({ ...t, group: group(t.status), attach: null, agent: null });
  function publicBench(p) {
    const mine = p.tasks.filter((t) => !t.archived), n = (g) => mine.filter((t) => group(t.status) === g).length;
    const last = Math.max(0, ...mine.map((t) => Date.parse(t.finishedAt || t.startedAt || t.createdAt) || 0), Date.parse(p.createdAt) || 0);
    return { id: p.id, name: p.name, repo: null, note: null, agent: null, createdAt: p.createdAt, brainFiles: brain.files(p),
      counts: { ideas: n('idea'), upcoming: n('upcoming'), inProgress: n('in-progress'), built: n('built'), running: n('in-progress') }, lastActivityAt: new Date(last || Date.now()).toISOString() };
  }
  const saveTasks = async (p, mut) => { const m = readMeta(p.id); m.version = 1; m.id = p.id; m.name = m.name || p.name; m.createdAt = m.createdAt || p.createdAt || nowIso(); m.tasks = p.tasks; if (mut) mut(m); await writeMeta(p.id, m); };
  const newTaskId = () => { const s = nowIso(); return `${s.slice(2, 4)}${s.slice(5, 7)}${s.slice(8, 10)}-${s.slice(11, 13)}${s.slice(14, 16)}-${[...crypto.getRandomValues(new Uint8Array(2))].map((b) => b.toString(16).padStart(2, '0')).join('')}`; };
  const taskLog = (t, text) => { (t.events ||= []).push({ at: nowIso(), text }); };

  function projectName(value, exceptId) {
    const name = B.oneLine(value, 100);
    if (!name) throw fail(400, 'Give the project a name.');
    if (benches().some((p) => p.id !== exceptId && p.name.toLowerCase() === name.toLowerCase())) throw fail(409, `${name} already exists.`);
    return name;
  }
  function nextId(base, taken) {
    let id = base, n = 1;
    while (taken.has(id)) {
      const suffix = `-${++n}`;
      id = base.slice(0, 40 - suffix.length) + suffix;
    }
    taken.add(id);
    return id;
  }
  function occupied() { return new Set(S.io.list().map((path) => path.split('/')[0].toLowerCase())); }

  // Stage a complete project, including its Markdown notes, before committing it.
  function projectFiles(p, files = new Map()) {
    const notes = {
      context: 'What are we making, and who is it for?',
      decisions: 'Choices made while working on this project.',
      log: 'Project activity, with the newest entries at the bottom.',
    };
    for (const [kind, description] of Object.entries(notes)) {
      const path = `${p.id}/${kind}.md`;
      if (!files.has(path)) files.set(path, SEC.scrub(`# ${p.name}: ${kind}\n\n${description}\n\n`).text);
    }
    files.set(metaPath(p.id), JSON.stringify(p, null, 2) + '\n');
    return files;
  }
  async function addBench(name, draft) {
    name = projectName(name);
    // A rename never moves a folder. Give a later project a free, stable id.
    const id = nextId(B.slug(name) || 'project', occupied());
    const p = { version: 1, id, name, createdAt: nowIso(), tasks: [] };
    if (draft) {
      p.tasks = prepareCards(id, draft.cards);
      p.canvas = canvasData(draft.canvas);
    }
    const files = projectFiles(p);
    if (draft?.brief) files.set(id + '/context.md', SEC.scrub('# ' + name + ': context\n\n' + draft.brief + '\n').text);
    const log = `${id}/log.md`;
    files.set(log, files.get(log) + `- ${B.stamp(p.createdAt)} | Project created.\n`);
    await S.io.putMany(files);
    return publicBench(p);
  }
  async function removeBench(ref, mode) {
    const p = findBench(ref);
    if (S.backend.kind === 'folder' || mode === 'hide') { const m = readMeta(p.id); await S.io.put(metaPath(p.id), JSON.stringify({ ...m, removed: true }, null, 2) + '\n'); return { removed: p.id, kept: true }; }
    await S.io.del(p.id + '/');
    return { removed: p.id, kept: false };
  }

  async function addTask(body) {
    const p = findBench(body.project), title = B.oneLine(body.title, 200), detail = B.clean(body.detail, 8000);
    if (!title) throw fail(400, 'Give the task a short title.');
    const t = { id: newTaskId(), project: p.id, title, detail, status: 'upcoming', createdAt: nowIso(), events: [] };
    taskLog(t, 'Created.'); p.tasks.push(t);
    await saveTasks(p); await brain.appendLog(p, { at: t.createdAt, task: t.id, event: 'created', text: t.title });
    return publicTask(t);
  }
  const findTask = (id) => { for (const p of benches()) { const t = p.tasks.find((x) => x.id === String(id || '').trim() && !x.archived); if (t) return { p, t }; } throw fail(404, `No task ${B.oneLine(id, 40)}.`); };
  const MOVES = { upcoming: ['running'], running: ['built', 'upcoming'], built: ['running'] };
  async function moveTask(id, to, summary) {
    const { p, t } = findTask(id);
    if (!(MOVES[t.status] || []).includes(to)) throw fail(409, `Task ${t.id} is ${t.status}; it cannot go to ${to}.`);
    const at = nowIso(); summary = B.clean(summary || '', 2000);
    if (to === 'running') { t.status = 'running'; t.startedAt = t.startedAt || at; t.finishedAt = null; taskLog(t, 'Moved to in progress.'); await brain.appendLog(p, { at, task: t.id, event: 'started', text: t.title }); }
    else if (to === 'built') { t.status = 'built'; t.finishedAt = at; if (summary) t.summary = summary; taskLog(t, 'Marked built.'); await brain.appendLog(p, { at, task: t.id, event: 'built', text: `${t.title}${summary ? ' | ' + summary : ''}` }); }
    else { t.status = 'upcoming'; t.startedAt = null; taskLog(t, 'Moved back to upcoming.'); await brain.appendLog(p, { at, task: t.id, event: 'stopped', text: `${t.title} | back to upcoming` }); }
    await saveTasks(p);
    return publicTask(t);
  }
  async function removeTask(id) { const { p, t } = findTask(id); t.archived = true; taskLog(t, 'Removed.'); await saveTasks(p); return { removed: t.id }; }

  async function makeSample(snapshot) {
    // Stage a complete, editable bench. No chat, file picker or writes to a linked folder.
    const p = { version: 1, id: 'kopi-club', name: 'Kopi Club', createdAt: nowIso(), tasks: [], canvas: { links: [], strokes: [] } };
    const files = new Map();
    const notes = B.create({ get: (path) => files.get(path), put: (path, text) => files.set(path, text) }, (t) => SEC.scrub(t));
    const note = (name, text) => notes.writeNote(p, p.id + '/' + name + '.md', text + '\n');
    await note('context', '# Kopi Club: context\n\nWe’re serving 60 cups at the neighbourhood bookshop this Saturday. The front window becomes a coffee bar from 9 am to noon.\n\nSee [[menu]] for prices and [[setup]] for the morning checklist.');
    await note('menu', '# Saturday menu\n\n- Kopi O ais · RM4\n- Kopi susu ais · RM6\n\nPlan for 30 of each. Bring extra ice and check the cooler on the [[setup]] list.');
    await note('setup', '# Opening checklist\n\n- 8 am · Collect the keys and move the window table.\n- 8.30 am · Fill the cooler and set out cups.\n- 8.45 am · Tape up the [[menu]] and check the QR code.\n- 9 am · Open the shutters.');
    await note('decisions', '# Kopi Club: decisions\n');
    await notes.appendDecisions(p, { at: p.createdAt, items: [
      'Serve two iced drinks so one person can handle the morning queue.',
      'Use the bookshop window to keep the pavement clear for passers-by.',
    ] });
    await note('log', '# Kopi Club: log\n');
    await notes.appendLog(p, { at: p.createdAt, event: 'Opened the Kopi Club sample project.' });
    const ids = new Set();
    const templates = [
      ['Pair kopi with kuih', 'Try a breakfast set for RM8. Ask the bakery for 20 slices.', 'idea', 'butter', 'Menu'],
      ['Make a stamp card', 'Give regulars a free kopi after five stamps.', 'idea', 'mint', 'Loyalty'],
      ['Share a playlist by QR', 'Put the QR code on the counter next to the menu.', 'idea', 'lilac', 'Music'],
      ['Print the counter menu', 'Print the two prices from the menu note on A4. Check that both are readable from the queue.', 'upcoming', 'butter', 'Menu'],
      ['Pick up ice and cups', 'Collect two bags of ice, 60 cups and a few spares on Saturday morning.', 'upcoming', 'mint', 'Supplies'],
      ['Draw the window sign', 'Letter “Kopi Club” on the top line. Leave room for Saturday, 9 am to noon, underneath.', 'running', 'lilac', 'Design'],
      ['Confirm the bookshop spot', 'Check when we can get the keys and how much space we have.', 'built', 'melon', 'Venue', 'The window table is ours from 8 am.'],
      ['Set drink prices', 'Keep both drinks under RM7 and round to the nearest ringgit.', 'built', 'butter', 'Menu', 'Kopi O ais is RM4 and kopi susu ais is RM6.'],
    ];
    for (const [title, detail, status, color, tag, summary] of templates) {
      let id = newTaskId();
      while (ids.has(id)) id = newTaskId();
      ids.add(id);
      const t = { id, project: p.id, title, detail, status, color, tag, art: tag === 'Venue' ? 'bookshop' : title === 'Draw the window sign', checklist: [], createdAt: p.createdAt, events: [] };
      if(title==='Draw the window sign')Object.assign(t,{required:true,minutes:30,nextStep:'Add the opening hours under the title, then check the lettering from outside.'});
      if(title==='Print the counter menu')Object.assign(t,{required:true,minutes:15,nextStep:'Open the menu note and make a two-price A4 proof.'});
      if(tag==='Supplies')Object.assign(t,{minutes:60});
      if(tag==='Venue')Object.assign(t,{required:true,evidence:summary});
      taskLog(t, 'Created.');
      if (status === 'running' || status === 'built') { t.startedAt = nowIso(); taskLog(t, 'Moved to in progress.'); }
      if (status === 'built') { t.finishedAt = nowIso(); t.summary = summary; taskLog(t, 'Marked built.'); }
      p.tasks.push(t);
    }
    if (snapshot) {
      if (snapshot.project?.id !== p.id) throw new Error('This sample is unavailable.');
      p.tasks = prepareCards(p.id, snapshot.cards);
      p.canvas = canvasData(snapshot.canvas);
    }
    for (const { id, status, title, summary } of p.tasks) {
      await notes.appendLog(p, { at: nowIso(), task: id, event: status === 'running' ? 'started' : status, text: summary ? title + ' | ' + summary : title });
    }
    return { p, files: projectFiles(p, files) };
  }
  async function previewSample() {
    const { p, files } = await makeSample();
    files.delete(metaPath(p.id));
    return { project: { id: p.id, name: p.name }, cards: p.tasks, canvas: p.canvas, files };
  }
  async function createSample(snapshot) {
    const { p, files } = await makeSample(snapshot);
    if (snapshot?.files instanceof Map) {
      for (const [path, text] of snapshot.files) {
        if (B.safeRel(path) && path.startsWith(p.id + '/') && path.endsWith('.md')) files.set(path, SEC.scrub(text).text);
      }
    }
    await S.seedBrowser(files);
    return p;
  }

  // The board and canvas share a single versioned metadata file. Reads return
  // detached objects. Keep old records intact until the user actually edits.
  function projectData(id) {
    if (!id || typeof id !== 'string' || id.includes('/')) throw fail(404, 'Project not found.');
    const m = readMeta(id);
    if (m.removed || (!S.io.get(metaPath(id)) && S.io.get(`${id}/context.md`) == null)) throw fail(404, 'Project not found.');
    return { version: 1, tasks: [], name: titleOf(id), ...m, id };
  }
  const origins = new WeakMap();
  function canvasData(canvas, remap) {
    const links = (Array.isArray(canvas?.links) ? canvas.links : []).filter((link) => link?.from && link?.to);
    return { ...canvas, strokes: Array.isArray(canvas?.strokes) ? canvas.strokes : [],
      links: remap ? links.filter((l) => remap.has(l.from) && remap.has(l.to))
        .map((l) => ({ ...l, from: remap.get(l.from), to: remap.get(l.to) })) : links };
  }
  function readProject(id) {
    const m = projectData(id);
    const cards = m.tasks.filter((t) => !t.archived);
    const data = { cards, canvas: canvasData(m.canvas) };
    const origin = { id, backend: S.backend, revision: m.revision };
    origins.set(cards, origin);
    origins.set(data, origin);
    return data;
  }
  function prepareCards(id, cards) {
    if (!Array.isArray(cards)) throw new Error('Expected a list of cards.');
    const seen = new Set();
    return cards.map((t) => {
      if (!t || typeof t.id !== 'string' || !t.id || seen.has(t.id)) throw new Error('Every card needs a unique ID.');
      seen.add(t.id);
      if (typeof t.title !== 'string' || !['idea', 'upcoming', 'running', 'built'].includes(t.status)) throw new Error('Check the card title and status.');
      if (t.image && !/^data:image\/(?:jpeg|webp|png|gif);base64,/i.test(t.image)) throw new Error('Only embedded card images are supported.');
      return { ...t, project: id };
    });
  }
  function cardChanges(previous, current) {
    const old = new Map(previous.filter((t) => !t.archived).map((t) => [t.id, t]));
    const events = [];
    for (const t of current) {
      const before = old.get(t.id);
      old.delete(t.id);
      if (t.archived) { if (before) events.push(['Removed', t]); continue; }
      if (!before) events.push(['Created', t]);
      else if (before.status !== t.status) events.push([`Moved to ${t.status === 'running' ? 'in progress' : t.status}`, t]);
      else if (['title', 'detail', 'tag', 'image', 'due', 'assignee', 'url'].some((k) => (before[k] || '') !== (t[k] || ''))
        || JSON.stringify(before.attachment) !== JSON.stringify(t.attachment)
        || JSON.stringify(before.checklist || []) !== JSON.stringify(t.checklist || [])) events.push(['Edited', t]);
    }
    for (const t of old.values()) events.push(['Removed', t]);
    return events;
  }

  // Keep fast consecutive edits in order, including an edit during a previous save.
  let saving = Promise.resolve();
  function enqueue(work) {
    const target = S.backend;
    const task = saving.then(() => {
      if (S.backend !== target) throw new Error('Storage changed. Reopen your project.');
      return work();
    });
    saving = task.catch(() => {});
    return task;
  }
  async function saveProject(id, data, baseCards) {
    // For undo and redo the new cards intentionally come from an older snapshot.
    const source = baseCards ?? data;
    const snapshot = structuredClone(data);
    return enqueue(async () => {
      const p = projectData(id), origin = origins.get(source);
      if (origin && (origin.id !== id || origin.backend !== S.backend || origin.revision !== p.revision)) {
        throw new Error('This project has newer changes. Reload before editing again.');
      }
      const cards = prepareCards(id, snapshot.cards);
      const previous = p.tasks;
      const changes = cardChanges(previous, cards);
      const seen = new Set(cards.map((t) => t.id));
      // Undo retains the detached originals. Release new binary payloads on removal
      // so discarded attachments do not permanently consume the project allowance.
      const archived = previous.filter((t) => !seen.has(t.id)).map((t) =>
        t.archived ? t : { ...t, archived: true, attachment: undefined });
      p.tasks = [...cards, ...archived];
      p.canvas = canvasData(snapshot.canvas ?? p.canvas);
      p.revision = crypto.randomUUID();
      p.updatedAt = nowIso();
      await writeMeta(id, p);
      origins.set(data, { id, backend: S.backend, revision: p.revision });
      // A stale or full log is recoverable. Never roll back a successfully saved canvas.
      if (changes.length) {
        const path = `${id}/log.md`;
        const stamp = B.stamp(p.updatedAt);
        const lines = changes.map(([event, t]) => `- ${stamp} | ${B.oneLine(t.id, 80)} | ${event} | ${B.oneLine(t.title, 200)}\n`).join('');
        try { await S.io.put(path, (S.io.get(path) ?? '# Project log\n\n') + SEC.scrub(lines).text); }
        catch { flash('Project saved. The activity log could not be updated.', true); }
      }
    });
  }
  function renameProject(id, value) {
    return enqueue(async () => {
      const p = projectData(id);
      p.name = projectName(value, id);
      await writeMeta(id, p);
      return { id, name: p.name };
    });
  }

  function graph() {
    const nodes = [], edges = [], seen = new Map();
    const parts = benches().map((p) => ({ p, g: brain.graph(p) }));
    for (const { p, g } of parts) {
      const pb = publicBench(p);
      const pn = { id: `p:${p.id}`, kind: 'project', label: p.name, project: p.id, ...pb.counts };
      nodes.push(pn);
      for (const n of g.nodes) { if (!seen.has(n.id)) { seen.set(n.id, n); nodes.push(n); } edges.push({ from: pn.id, to: n.id, kind: 'has' }); }
    }
    const byKey = new Map();
    for (const n of nodes.filter((x) => x.kind === 'note')) { byKey.set(n.path.replace(/\.md$/i, '').toLowerCase(), n); if (!byKey.has(n.label.toLowerCase())) byKey.set(n.label.toLowerCase(), n); }
    for (const { g } of parts) for (const e of g.edges) {
      if (!e.to.startsWith('x:')) { edges.push(e); continue; }
      const key = e.to.slice(2), hit = byKey.get(key) || byKey.get(key.split('/').pop());
      if (hit) { edges.push({ from: e.from, to: hit.id, kind: 'link' }); continue; }
      if (!seen.has(e.to)) { const x = { id: e.to, kind: 'outside', label: (e.target || key).split('/').pop(), path: e.target || key }; seen.set(e.to, x); nodes.push(x); }
      edges.push({ from: e.from, to: e.to, kind: 'link' });
    }
    const uniq = new Map(edges.map((e) => [`${e.from}>${e.to}`, e]));
    return { brain: 'browser', nodes, edges: [...uniq.values()] };
  }

  // ---------- chat ----------
  const chatState = { busy: false, messages: [], n: 0, abort: null };
  const say = (role, text, extra = {}) => { chatState.messages.push({ id: `m${++chatState.n}`, role, text, at: nowIso(), ...extra }); };
  function clearChat() {
    chatState.abort?.abort();
    chatState.abort = null;
    chatState.messages = [];
    chatState.busy = false;
  }
  function systemPrompt() {
    return 'You help plan projects in Bengkel. You cannot access projects, files, agents or machines. Answer only from this conversation.';
  }
  function chat(text) {
    text = B.clean(text, 4000);
    if (!text) throw fail(400, 'Write a message first.');
    if (chatState.busy) throw fail(409, 'Wait for the answer first.');
    if (!C.on) throw fail(409, 'Chat is off. Add an API key in Settings to turn it on.');
    say('user', text);
    chatState.busy = true;
    const history = chatState.messages.filter((m) => !m.error && !m.local).slice(-20).map((m) => ({ role: m.role, text: m.text }));
    const request = new AbortController();
    chatState.abort = request;
    C.ask(systemPrompt(), history, request.signal).then((r) => {
      if (!request.signal.aborted) say('assistant', r.text, { by: `${r.model} · ${C.fmtUsage(r.usage)}` });
    }, (e) => {
      if (!request.signal.aborted) say('assistant', e.message, { error: true, local: true });
    }).finally(() => {
      if (chatState.abort === request) { chatState.busy = false; chatState.abort = null; }
    });
    return { ok: true };
  }

  // ---------- the /api the UI calls ----------
  let ready = null;
  const state = () => ({ schema: 1, observedAt: nowIso(), timezone: tz, timezoneLabel: tz, machines: [], agents: [], runtime: { primary: 'browser', fallback: null },
    brain: 'browser', brainRoot: S.backend.label, orchestrator: C.on ? C.provider : 'off', limits: {},
    projects: benches().map(publicBench),
    tasks: benches().flatMap((p) => p.tasks.filter((t) => !t.archived).map(publicTask)),
    chat: { busy: chatState.busy, messages: chatState.messages.slice(-100) } });
  async function route(method, url, body) {
    await ready;
    const u = new URL(url, location.href), path = u.pathname.replace(/^.*?\/api(?=\/)/, '');
    let m;
    if (method === 'GET') {
      if (path === '/session') return { passwordRequired: false, authenticated: true };
      if (path === '/state') return state();
      if ((m = /^\/projects\/([^/]+)\/(?:context|brain)$/.exec(path))) { const p = findBench(decodeURIComponent(m[1])); return { project: p.id, brain: 'browser', ...brain.readContext(p) }; }
      if ((m = /^\/projects\/([^/]+)\/note$/.exec(path))) { const p = findBench(decodeURIComponent(m[1])); try { return { project: p.id, ...brain.readNote(p, u.searchParams.get('path') || '') }; } catch (e) { throw fail(404, e.message); } }
      if (path === '/brains/graph') return graph();
      if ((m = /^\/tasks\/([^/]+)\/log$/.exec(path))) { const { t } = findTask(decodeURIComponent(m[1])); return { lines: (t.events || []).map((e) => ({ k: 'info', s: `${new Intl.DateTimeFormat(undefined, { timeZone: tz, day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date(e.at))}  ${e.text}` })), stderr: [], source: 'none' }; }
    } else if (method === 'POST') {
      body = body || {};
      if (path === '/projects') return addBench(body.name);
      if (path === '/tasks') return addTask(body);
      if ((m = /^\/tasks\/([^/]+)\/(start|stop|move|remove)$/.exec(path))) {
        const id = decodeURIComponent(m[1]);
        return m[2] === 'remove' ? removeTask(id) : moveTask(id, m[2] === 'start' ? 'running' : m[2] === 'stop' ? 'upcoming' : body.to, body.summary);
      }
      if (path === '/chat') return chat(body.text);
      if (path === '/chat/reset') { clearChat(); return { ok: true }; }
    }
    throw fail(404, 'Unknown endpoint.');
  }
  // The UI's fetch: answered here, never sent anywhere.
  const hostFetch = async (url, init = {}) => {
    const method = (init.method || 'GET').toUpperCase();
    let body; try { body = init.body ? JSON.parse(init.body) : undefined; } catch { body = undefined; }
    try { const data = await route(method, url, body); return new Response(JSON.stringify(data), { status: 200, headers: { 'content-type': 'application/json' } }); }
    catch (e) { return new Response(JSON.stringify({ message: e.message || 'Something went wrong.' }), { status: e.status || 500, headers: { 'content-type': 'application/json' } }); }
  };

  // ---------- download / import / export ----------
  function download(name, bytes, type = 'application/zip') {
    const url = URL.createObjectURL(new Blob([bytes], { type }));
    const a = h('a', { href: url, download: name }); document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  }
  const entriesFor = (ids) => S.io.list().filter((f) => ids.some((id) => f.startsWith(id + '/'))).sort().map((path) => ({ path, text: S.io.get(path) }));
  function exportBenches(ids, name) {
    const entries = entriesFor(ids);
    let size = 0;
    for (const entry of entries) {
      size += new Blob([entry.text]).size;
    }
    if (size >= Z.LIMITS.total || entries.length > Z.LIMITS.files) throw new Error('Export individual projects to keep each ZIP under 40 MB.');
    download(name, Z.makeZip(entries));
  }

  // entries: [{ path, text }] from a zip or a picked folder → benches added. Returns a sentence for the user.
  async function importEntries(entries, rootName) {
    entries = entries.filter((e) => !e.path.startsWith('__MACOSX/') && /\.(md|json)$/i.test(e.path));
    const rootHasContext = entries.some((e) => e.path === 'context.md' || e.path === B.META);
    const dirs = new Map();
    for (const e of entries) {
      const parts = e.path.split('/');
      let dir, rel;
      if (rootHasContext) { dir = ''; rel = e.path; } else { dir = parts[0]; rel = parts.slice(1).join('/'); }
      if (!rel || (!rootHasContext && parts.length < 2)) continue;
      if (!dirs.has(dir)) dirs.set(dir, []);
      dirs.get(dir).push({ rel, text: e.text });
    }
    // Reserve existing folders too, including hidden benches. Task links are global.
    const taken = occupied();
    const taskIds = new Set();
    for (const path of S.io.list()) {
      if (!path.endsWith('/' + B.META)) continue;
      const tasks = readMeta(path.split('/')[0]).tasks;
      if (Array.isArray(tasks)) for (const t of tasks) if (t?.id) taskIds.add(t.id);
    }
    const staged = new Map();
    const added = [];
    for (const [dir, files] of dirs) {
      if (!files.some((f) => f.rel === 'context.md' || f.rel === B.META)) continue;
      const meta = parseMeta(files.find((f) => f.rel === B.META)?.text);
      const heading = /^# (.+?): context\s*$/m.exec(files.find((f) => f.rel === 'context.md')?.text || '');
      const name = B.oneLine(meta.name || (heading && heading[1]) || dir || rootName || 'imported', 100);
      const base = B.slug(name) || 'project';
      const id = nextId(base, taken);
      const remap = new Map();
      for (const f of files) {
        const segs = f.rel.split('/');
        if (segs.length > 3 || segs.some((s) => !s || s === '..' || s === '.')) continue;
        if (f.rel === B.META) continue;
        if (segs.slice(0, -1).some((s) => s.startsWith('.')) || (segs.at(-1).startsWith('.')) || !/\.md$/i.test(f.rel)) continue;
        staged.set(`${id}/${f.rel}`, f.text);
      }
      const tasks = (meta.tasks || []).map((t) => {
        if (!t || typeof t.id !== 'string' || typeof t.title !== 'string') throw new Error('This backup has an unreadable card. Import cancelled.');
        let taskId = t.id;
        while (!taskId || taskIds.has(taskId)) taskId = newTaskId();
        taskIds.add(taskId);
        remap.set(t.id, taskId);
        return { ...t, id: taskId, project: id };
      });
      for (const t of tasks) {
        if (Array.isArray(t.dependsOn)) t.dependsOn = t.dependsOn.map(k => remap.get(k)).filter(Boolean);
        if (t.evidenceId) t.evidenceId = remap.get(t.evidenceId) || '';
        if (t.quote?.sourceId) t.quote.sourceId = remap.get(t.quote.sourceId) || '';
      }
      // Remap arrows as well as card IDs when a ZIP is restored beside its original.
      const p = { version: 1, ...meta, id, name, createdAt: meta.createdAt || nowIso(), tasks, canvas: canvasData(meta.canvas, remap) };
      delete p.removed;
      prepareCards(id, tasks.filter((t) => !t.archived));
      projectFiles(p, staged);
      added.push(id === base ? name : `${name} (as ${id}, ${base} already exists)`);
    }
    if (!added.length) throw new Error('Choose a Bengkel ZIP or a project folder containing context.md.');
    await S.io.putMany(staged);
    return `Imported ${added.length} project${added.length > 1 ? 's' : ''}: ${added.join(', ')}.`;
  }
  async function importFiles(fileList, mode) {
    const files = [...fileList];
    if (mode === 'zip') {
      if (files.length !== 1) throw new Error('Pick one zip file.');
      if (files[0].size > Z.LIMITS.total) throw new Error('That zip is too large.');
      return importEntries(await Z.readZip(new Uint8Array(await files[0].arrayBuffer())), files[0].name.replace(/\.zip$/i, ''));
    }
    const out = []; let total = 0;
    for (const f of files) {
      const rel = f.webkitRelativePath || f.name;
      if (!/\.(md|json)$/i.test(rel)) continue;
      if (f.size > Z.fileLimit(rel)) throw new Error(`${f.name} is too large. Your current projects were not changed.`);
      if (rel.split('/').slice(1).some((s) => s.startsWith('.') && s !== B.META)) continue;
      if ((total += f.size) > Z.LIMITS.total || out.length >= Z.LIMITS.files) throw new Error('That folder is too large.');
      out.push({ path: rel, text: await f.text() });
    }
    const top = (files[0]?.webkitRelativePath || '').split('/')[0] || 'imported';
    // webkitRelativePath starts with the picked folder's own name: drop it, so a bench folder or a brains folder both work.
    return importEntries(out.map((e) => ({ ...e, path: e.path.split('/').slice(1).join('/') })), top);
  }

  // ---------- UI added around the shared app ----------
  const status = h('p', { class: 'bk-status', role: 'status', 'aria-live': 'polite' });
  const banner = h('div', { class: 'bk-host', role: 'region', 'aria-label': 'Storage status' }, status);
  let statusTimer = null;
  function flash(text, bad = false) {
    clearTimeout(statusTimer);
    status.className = 'bk-status' + (bad ? ' is-bad' : '');
    status.textContent = text;
    document.body.prepend(banner);
    statusTimer = setTimeout(() => banner.remove(), 9000);
  }
  function rerender(storage = false) {
    if (storage) window.dispatchEvent(new Event('bengkel:refresh'));
    window.dispatchEvent(new HashChangeEvent('hashchange'));
  }

  function field(label, control, hint) {
    const id = 'bk-f-' + Math.random().toString(36).slice(2, 8);
    control.id = id;
    return h('div', { class: 'bk-field' }, h('label', { for: id }, label), control, hint ? h('p', { class: 'wb-hint' }, hint) : null);
  }

  let dlg = null;
  function openSettings(focus) {
    dlg?.remove();
    const trigger = document.activeElement;
    const prov = C.PROVIDERS;
    // storage
    const storageMsg = h('p', { class: 'bk-status', role: 'status' });
    const folderBtn = h('button', { type: 'button', class: 'btn', disabled: !S.folderSupported(), onclick: async () => {
      try {
        const handle = await window.showDirectoryPicker({ mode: 'readwrite', id: 'bengkel-brains' });
        if (!(await S.permission(handle, true))) throw new Error('Permission to write to that folder was not given.');
        const before = new Map(S.io.list().map((k) => [k, S.io.get(k)]));
        const next = S.folderBackend(handle);
        const there = await next.load();
        const hasBenches = [...there.keys()].some((k) => k.endsWith('/context.md') || k.endsWith('/' + B.META));
        let copy = false;
        if (!there.size && before.size && confirm(`Copy your projects to “${handle.name}”? The originals will stay in the current workspace.`)) copy = true;
        await S.saveHandle(handle); await S.use(next); localStorage.setItem(PREF_STORAGE, 'folder');
        if (copy) await S.io.putMany(before);
        storageMsg.textContent = `Now using ${next.label}${hasBenches ? ' (its projects are loaded)' : copy ? ' (your projects were copied in)' : ''}.`;
        paintStorage(); rerender(true);
      } catch (e) { if (e.name !== 'AbortError') storageMsg.textContent = e.message; }
    } }, 'Use a folder on this computer…');
    const browserBtn = h('button', { type: 'button', class: 'btn', onclick: async () => { await S.use(S.idbBackend); localStorage.setItem(PREF_STORAGE, 'idb'); storageMsg.textContent = 'Now using this browser. Your folder was not changed.'; paintStorage(); rerender(true); } }, 'Use this browser');
    const storageNow = h('p', {});
    const paintStorage = () => { storageNow.replaceChildren(h('b', {}, S.backend.label), S.backend.kind === 'folder' ? ' — Markdown notes and a hidden file for cards and canvas data.' : ' — stays on this device; clear site data and it is gone, so export now and then.'); };
    paintStorage();
    // chat
    const sel = h('select', {}, Object.entries(prov).map(([k, v]) => h('option', { value: k, selected: k === C.provider }, v.label)));
    const modelIn = h('input', { type: 'text', autocomplete: 'off', spellcheck: 'false', value: C.model() });
    sel.addEventListener('change', () => {
      modelIn.value = C.prefs.models[sel.value] || prov[sel.value].model;
      keyIn.value = '';
      remember.checked = sel.value === C.provider && C.remembered;
      hostLine();
    });
    const keyIn = h('input', { type: 'password', autocomplete: 'off', spellcheck: 'false', placeholder: C.on ? '(a key is set; paste a new one to replace it)' : 'paste your API key' });
    const remember = h('input', { type: 'checkbox', checked: C.remembered });
    const pIn = h('input', { type: 'text', inputmode: 'decimal', autocomplete: 'off', value: C.prefs.priceIn, placeholder: 'e.g. 3' });
    const pOut = h('input', { type: 'text', inputmode: 'decimal', autocomplete: 'off', value: C.prefs.priceOut, placeholder: 'e.g. 15' });
    const chatMsg = h('p', { class: 'bk-status', role: 'status' });
    const hostLine = () => { hostNote.textContent = `The key is sent only to ${prov[sel.value].host}, from this page.`; };
    const hostNote = h('p', { class: 'wb-hint' });
    hostLine();
    const chatNow = h('p', {});
    const paintChat = () => { chatNow.replaceChildren(h('b', {}, C.on ? `Chat is on (${prov[C.provider].label}, ${C.model()})` : 'Chat is off'), C.on ? (C.remembered ? ' — key remembered on this device.' : ' — key held in memory; closing the tab forgets it.') : '.'); };
    paintChat();
    const apply = () => {
      C.prefs.models[sel.value] = modelIn.value.trim() || prov[sel.value].model; C.prefs.sendBrains = false; C.prefs.priceIn = pIn.value.trim(); C.prefs.priceOut = pOut.value.trim(); C.prefs.provider = sel.value; C.savePrefs();
    };
    const useKey = h('button', { type: 'button', class: 'btn wb-primary', onclick: () => {
      try {
        const switching = sel.value !== C.provider;
        const newKey = !!keyIn.value.trim();
        if (!newKey && !C.on) { chatMsg.textContent = 'Paste a key to turn chat on.'; return; }
        if (!newKey && switching) { chatMsg.textContent = `Paste a ${prov[sel.value].label} key to switch providers.`; return; }
        if (newKey) { C.setKey(sel.value, keyIn.value, remember.checked); keyIn.value = ''; }
        else C.setRemember(remember.checked);
        if (switching) clearChat();
        apply();
        if (newKey) say('assistant', chatLabel(), { by: 'Bengkel', local: true });
        chatMsg.textContent = 'Saved. Chat is on.';
        paintChat(); rerender();
      } catch (e) { chatMsg.textContent = e.message; }
    } }, 'Save');
    const forgetBtn = h('button', { type: 'button', class: 'btn wb-danger', onclick: () => { C.forget(); clearChat(); remember.checked = false; keyIn.value = ''; say('assistant', 'Chat is off. The key was forgotten.', { by: 'Bengkel', local: true }); chatMsg.textContent = 'Key forgotten here and on this device.'; paintChat(); rerender(); } }, 'Forget key');
    // export / import
    const ioMsg = h('p', { class: 'bk-status', role: 'status' });
    const zipIn = h('input', { type: 'file', accept: '.zip,application/zip', class: 'sr-only', tabindex: '-1', 'aria-hidden': 'true' });
    const dirIn = h('input', { type: 'file', webkitdirectory: true, class: 'sr-only', tabindex: '-1', 'aria-hidden': 'true' });
    const doImport = async (input, mode) => { try { ioMsg.textContent = 'Importing…'; ioMsg.textContent = await importFiles(input.files, mode); rerender(true); } catch (e) { ioMsg.textContent = e.message; } input.value = ''; };
    zipIn.addEventListener('change', () => doImport(zipIn, 'zip')); dirIn.addEventListener('change', () => doImport(dirIn, 'dir'));
    const wipe = h('button', { type: 'button', class: 'btn wb-danger', onclick: async () => {
      if (!confirm('Erase every project, note and setting that this site keeps in this browser? A folder you picked is not touched. Export first if you want a copy.')) return;
      await S.wipeBrowser(); C.forget();
      try { for (const key of Object.keys(localStorage)) if (key.startsWith('bengkel.')) localStorage.removeItem(key); } catch { /* storage unavailable */ }
      location.reload();
    } }, 'Erase everything in this browser');

    dlg = h('dialog', { class: 'bk-dialog', 'aria-labelledby': 'bk-dlg-h', onclose: (e) => {
      // An older close event can arrive after Settings has already reopened.
      e.currentTarget.remove();
      if (dlg !== e.currentTarget) return;
      dlg = null;
      (trigger?.isConnected ? trigger : document.querySelector('[data-bk-settings]'))?.focus();
    } },
      h('div', { class: 'bk-dialog-head' }, h('h2', { id: 'bk-dlg-h' }, 'Settings'), h('button', { type: 'button', class: 'btn', onclick: () => dlg.close() }, 'Close')),
      h('section', { class: 'bk-sec', 'aria-labelledby': 'bk-s-store' }, h('h3', { id: 'bk-s-store' }, 'Where your projects live'), storageNow,
        h('div', { class: 'wb-actions' }, browserBtn, folderBtn), S.folderSupported() ? null : h('p', { class: 'wb-hint' }, 'Picking a folder needs a Chromium browser (Chrome, Edge, Brave). Export and import work everywhere.'), storageMsg),
      h('section', { class: 'bk-sec', 'aria-labelledby': 'bk-s-chat' }, h('h3', { id: 'bk-s-chat' }, 'Chat (off by default)'), chatNow,
        h('p', { class: 'wb-hint' }, 'Your messages and any cards you select go directly to your provider. Your provider may charge for API usage.'),
        field('Provider', sel), field('Model', modelIn, 'Any model name your key can use.'), field('API key', keyIn), hostNote,
        h('label', { class: 'wb-check' }, remember, ' Remember the key on this device (stored unencrypted in this browser)'),
        h('p', { class: 'wb-hint' }, 'Spend per reply: type your provider\'s prices (US$ per million tokens) to see an estimate. Tokens are always shown.'),
        h('div', { class: 'bk-two' }, field('Input price', pIn), field('Output price', pOut)),
        h('div', { class: 'wb-actions' }, useKey, forgetBtn), chatMsg),
      h('section', { class: 'bk-sec', 'aria-labelledby': 'bk-s-io' }, h('h3', { id: 'bk-s-io' }, 'Export and import'),
        h('p', { class: 'wb-hint' }, 'Back up your cards, images, canvas and notes in a ZIP. Importing a backup creates new projects alongside the originals.'),
        h('div', { class: 'wb-actions' },
          h('button', { type: 'button', class: 'btn', onclick: async () => {
            try {
              await saving;
              const ids = benches().map((p) => p.id);
              if (!ids.length) { ioMsg.textContent = 'No saved projects to export yet.'; return; }
              exportBenches(ids, 'bengkel-projects.zip');
              ioMsg.textContent = `Exported ${ids.length} project${ids.length === 1 ? '' : 's'}.`;
            } catch (e) { ioMsg.textContent = e.message; }
          } }, 'Export all projects (zip)'),
          h('button', { type: 'button', class: 'btn', onclick: () => zipIn.click() }, 'Import a zip…'),
          h('button', { type: 'button', class: 'btn', onclick: () => dirIn.click() }, 'Import a folder…')), zipIn, dirIn, ioMsg),
      h('section', { class: 'bk-sec', 'aria-labelledby': 'bk-s-eras' }, h('h3', { id: 'bk-s-eras' }, 'Privacy'),
        h('p', { class: 'wb-hint' }, 'Your projects are saved on this device. Export a backup before clearing site data. AI chat is optional. Running agents and jobs requires self-hosting.'), wipe));
    document.body.append(dlg);
    dlg.showModal();
    if (focus === 'chat') keyIn.focus();
    if (focus === 'export' || focus === 'import') {
      const buttons = dlg.querySelectorAll('#bk-s-io ~ .wb-actions button');
      buttons[focus === 'export' ? 0 : 1]?.focus();
    }
    return dlg;
  }

  const chatLabel = () => `Chat is on with ${C.PROVIDERS[C.provider].label} (${C.model()}). Choose which cards to share.`;

  // ---------- hooks for web/app.js ----------
  window.BengkelHost = {
    lite: true, fetch: hostFetch,
    canSample: () => S.backend === S.idbBackend && S.io.list().length === 0,
    createSample,
    status: { running: 'In progress' },
    // Shown at the foot of the sidebar (the shared UI has its own Brain map link).
    meta: () => [h('span', { class: 'wb-mem' }, S.backend.kind === 'folder' ? `Folder: ${S.backend.root.name}` : 'Saved in this browser'),
      h('button', { type: 'button', class: 'wb-link', 'data-bk-settings': '', onclick: () => openSettings() }, 'Settings')],
    chat: { placeholder: 'Write a message…', intro: () => h('div', {}, h('p', {}, C.on ? chatLabel() : 'Chat is off until you add your own API key. Messages go directly to your AI provider.'),
      h('div', { class: 'wb-suggest' }, h('button', { type: 'button', class: 'wb-chipbtn', onclick: () => openSettings('chat') }, C.on ? 'Chat settings' : 'Turn on chat…'))) },
    taskActions: (t, act) => {
      const sum = h('input', { type: 'text', maxlength: '300', autocomplete: 'off', placeholder: 'What got built? (optional)', 'aria-label': 'What got built (optional)', class: 'bk-inline' });
      const call = (path, body) => async () => { const r = await hostFetch('/api' + path, { method: 'POST', body: JSON.stringify(body || {}) }); if (!r.ok) throw new Error((await r.json()).message); };
      const out = [];
      if (t.status === 'upcoming') out.push(act('Start', call(`/tasks/${t.id}/start`), 'wb-primary'));
      if (t.status === 'running') out.push(sum, act('Mark built', async () => call(`/tasks/${t.id}/move`, { to: 'built', summary: sum.value })(), 'wb-primary'), act('Back to upcoming', call(`/tasks/${t.id}/stop`)));
      if (t.status === 'built') out.push(act('Reopen', call(`/tasks/${t.id}/start`)));
      return out;
    },
    brainTools: (p, reload, refresh, go) => {
      const msg = h('p', { class: 'bk-status', role: 'status' });
      const dText = h('textarea', { rows: '2', maxlength: '2000', id: 'bk-dec', placeholder: 'One decision per line' });
      const dForm = h('form', { class: 'wb-form', onsubmit: async (e) => { e.preventDefault(); try { const f = await brain.appendDecisions(findBench(p.id), { at: nowIso(), items: dText.value.split(/\n+/), source: 'you' }); dText.value = ''; flash(f.length ? `Decision saved. ${f.length} secret-like item(s) were redacted.` : 'Decision saved.'); reload(); } catch (err) { msg.textContent = err.message; } } },
        h('label', { for: 'bk-dec' }, 'Decision'), dText, h('div', { class: 'wb-form-actions' }, h('button', { type: 'submit', class: 'btn wb-primary' }, 'Save decision')));
      const nName = h('input', { type: 'text', maxlength: '60', autocomplete: 'off', id: 'bk-note-name', placeholder: 'e.g. launch-plan' });
      const nForm = h('form', { class: 'wb-form', onsubmit: async (e) => { e.preventDefault(); try {
        const base = B.slug(nName.value); if (!base) throw new Error('Use letters or numbers in the note name.');
        const rel = `${p.id}/${base}.md`; if (S.io.get(rel) != null) throw new Error('A note with that name exists.');
        await brain.writeNote(findBench(p.id), rel, `# ${nName.value.trim()}\n\nLink to other notes with [[context]] or [[decisions]].\n`); go({ kind: 'note', project: p.id, path: rel });
      } catch (err) { msg.textContent = err.message; } } }, h('label', { for: 'bk-note-name' }, 'Note name'), nName, h('div', { class: 'wb-form-actions' }, h('button', { type: 'submit', class: 'btn wb-primary' }, 'Create note')));
      const exp = h('button', { type: 'button', class: 'btn', onclick: () => { exportBenches([p.id], `bengkel-${p.id}.zip`); flash(`Exported ${p.name}.`); } }, 'Export project (zip)');
      const rm = h('button', { type: 'button', class: 'btn wb-danger', onclick: async () => {
        const folder = S.backend.kind === 'folder';
        if (!confirm(folder ? `Remove ${p.name} from the list? Its files stay in the folder.` : `Delete ${p.name} and its notes from this browser? Export first if you want a copy.`)) return;
        await removeBench(p.id); location.hash = '#/'; await refresh();
      } }, 'Remove project');
      return h('div', { class: 'bk-tools' }, h('div', { class: 'wb-actions' }, h('details', { class: 'bk-pop' }, h('summary', { class: 'btn' }, 'Add decision'), dForm), h('details', { class: 'bk-pop' }, h('summary', { class: 'btn' }, 'New note'), nForm), exp, rm), msg);
    },
    noteTools: (projectId, note, rebuild) => {
      const msg = h('p', { class: 'bk-status', role: 'status' });
      const wrap = h('div', { class: 'wb-actions' });
      const edit = h('button', { type: 'button', class: 'btn', onclick: () => {
        const ta = h('textarea', { rows: '16', class: 'bk-edit', 'aria-label': `Edit ${note.path}` }); ta.value = S.io.get(note.path) ?? note.text;
        const save = h('button', { type: 'button', class: 'btn wb-primary', onclick: async () => { try { const f = await brain.writeNote(findBench(projectId), note.path, ta.value); flash(f.length ? `Saved. ${f.length} secret-like item(s) were redacted.` : 'Saved.'); rebuild(); } catch (e) { msg.textContent = e.message; } } }, 'Save');
        wrap.replaceChildren(ta, h('div', { class: 'wb-form-actions' }, save, h('button', { type: 'button', class: 'btn', onclick: () => rebuild() }, 'Cancel'))); ta.focus();
      } }, 'Edit this note');
      wrap.append(edit);
      return h('div', {}, wrap, h('p', { class: 'wb-hint' }, 'Bengkel checks notes for keys and tokens before saving.'), msg);
    },
  };

  // ---------- start ----------
  ready = (async () => {
    let want = 'idb';
    try { want = localStorage.getItem(PREF_STORAGE) || 'idb'; } catch { /* default */ }
    if (want === 'folder' && S.folderSupported()) {
      const handle = await S.loadHandle();
      if (handle && (await S.permission(handle, false).catch(() => false))) { await S.use(S.folderBackend(handle)); return; }
      await S.use(S.idbBackend);
      if (handle) flashReconnect(handle);
      return;
    }
    await S.use(S.idbBackend);
  })();
  ready.catch((e) => { flash(`Storage unavailable. ${e.message}`, true); });
  function flashReconnect(handle) {
    const btn = h('button', { type: 'button', class: 'btn', onclick: async () => { if (await S.permission(handle, true)) { await S.use(S.folderBackend(handle)); localStorage.setItem(PREF_STORAGE, 'folder'); btn.remove(); flash(`Reconnected to “${handle.name}”.`); rerender(true); } } }, `Reconnect folder “${handle.name}”`);
    document.body.prepend(banner);
    status.replaceChildren('Your folder needs permission again: ', btn);
  }
  // A folder can change under us (another editor, sync): pick it up when the tab is shown again.
  document.addEventListener('visibilitychange', async () => { if (document.visibilityState === 'visible' && S.backend.kind === 'folder' && !dlg) { try { await S.use(S.backend); rerender(true); } catch { /* keep what we have */ } } });
  window.BengkelBrowser = { route, brain, store: S, importEntries, benches };
  window.BKWorkspace = {
    ready, read: readProject, save: saveProject, rename: renameProject, settings: openSettings,
    async createFromDraft(name, draft) {
      const result = await enqueue(() => addBench(name, draft));
      return { id: result.id, name: result.name };
    },
    async createProject(name) { const { id, name: title } = await enqueue(() => addBench(name)); return { id, name: title }; },
    exportProject(id) { return enqueue(() => { projectData(id); exportBenches([id], `bengkel-${id}.zip`); }); },
    removeProject(id) { return enqueue(() => { projectData(id); return removeBench(id); }); },
    async exportSample(snapshot) {
      const { p, files } = await makeSample(snapshot);
      for (const [path, text] of snapshot.files) if (files.has(path) && path !== metaPath(p.id)) files.set(path, text);
      download('bengkel-' + p.id + '.zip', Z.makeZip([...files].map(([path, text]) => ({ path, text }))));
    },
    previewSample, sample: (snapshot) => enqueue(() => createSample(snapshot)),
  };
})();
