// Accountless snapshots live entirely in the URL fragment. Anyone who has it
// can read the payload, even if they are not using the Bengkel viewer.
'use strict';
window.BKShare = (() => {
  const prefix = '#/share/1.';
  const MAX_URL = 8000, MAX_BYTES = 65536, MAX_CARDS = 60;
  const stages = { idea: 'Ideas', upcoming: 'To do', running: 'Doing', built: 'Done' };
  const stageIcons = { idea: 'lightbulb', upcoming: 'circle-dashed', running: 'circle-dot', built: 'circle-check' };
  const tooLarge = 'This link would be too long. Choose fewer cards or leave out card notes.';
  const unsupported = 'This browser can’t open compressed links. Try a newer browser.';
  const assert = ok => { if (!ok) throw new Error('Invalid snapshot'); };
  const base64url = bytes => btoa(String.fromCharCode(...bytes)).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');

  // Stream and cap decompression before constructing or parsing an untrusted string.
  async function transform(bytes, stream, limit) {
    const reader = new Blob([bytes]).stream().pipeThrough(stream).getReader();
    const result = new Uint8Array(limit);
    let size = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) return result.subarray(0, size);
      if (size + value.length > limit) {
        await reader.cancel().catch(() => {});
        throw new Error(tooLarge);
      }
      result.set(value, size);
      size += value.length;
    }
  }
  async function link(snapshot) {
    if (!window.CompressionStream) throw new Error(unsupported);
    const raw = new TextEncoder().encode(JSON.stringify(snapshot));
    if (raw.length > MAX_BYTES) throw new Error(tooLarge);
    const bytes = await transform(raw, new CompressionStream('gzip'), MAX_URL);
    const address = new URL(location.origin);
    address.pathname = location.pathname;
    address.hash = prefix + base64url(bytes);
    if (address.href.length > MAX_URL) throw new Error(tooLarge);
    return address.href;
  }
  function text(value, limit) {
    assert(typeof value === 'string' && value.length <= limit);
    const clean = value.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g, '');
    const safe = window.BKSecrets.scrub(clean).text.trim().replace(/\[redacted: [^\]]+\]/g, '[redacted]');
    assert(safe.length <= limit);
    return safe;
  }

  // Deliberately reconstruct every field. No arbitrary object from a project,
  // attachment, user account or URL ever reaches a local project.
  function pick(card, details) {
    const title = text(card.title, 200);
    assert(title && typeof card.status === 'string' && Object.hasOwn(stages, card.status));
    const result = { title, status: card.status, tag: text(card.tag ?? '', 35) };
    if (details) {
      result.detail = text(card.detail ?? '', 8000);
      const checks = card.checklist ?? [];
      assert(Array.isArray(checks) && checks.length <= 50);
      result.checklist = checks.map(c => {
        assert(typeof c.done === 'boolean');
        return { text: text(c.text, 250), done: c.done };
      });
    }
    return result;
  }
  async function decode(hash) {
    if (!window.DecompressionStream) throw new Error(unsupported);
    assert(typeof hash === 'string' && hash.length <= MAX_URL && hash.startsWith(prefix));
    const payload = hash.slice(prefix.length);
    assert(/^[A-Za-z0-9_-]+$/.test(payload));
    const bytes = Uint8Array.from(atob(payload.replaceAll('_', '/').replaceAll('-', '+')), c => c.charCodeAt(0));
    assert(base64url(bytes) === payload);
    const raw = await transform(bytes, new DecompressionStream('gzip'), MAX_BYTES);
    const obj = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(raw));
    assert(obj.mode === 'view' || obj.mode === 'template');
    assert(Array.isArray(obj.cards) && obj.cards.length && obj.cards.length <= MAX_CARDS);
    return { mode: obj.mode, cards: obj.cards.map(c => pick(c, true)) };
  }

  function content({ h, icon }, card, preview) {
    const body = h('div', 'share-content');
    const label = h('div', 'share-label', preview && h('span', '', stages[card.status]), card.tag && h('span', '', card.tag));
    if (label.childElementCount) body.append(label);
    body.append(h(preview ? 'strong' : 'h3', '', card.title));
    if (card.detail) body.append(h('p', 'share-detail', card.detail));
    if (card.checklist?.length) {
      const list = h('ul', 'share-checks');
      for (const c of card.checklist) list.append(h('li', '', icon(c.done ? 'square-check' : 'square'),
        h('span', 'sr-only', c.done ? 'Completed ' : 'Incomplete '), h('span', '', c.text)));
      body.append(list);
    }
    return body;
  }

  function open(api) {
    const { cards, selected = [], h, modal, button } = api;
    const m = modal('Share a snapshot', 'share-dialog');
    const ids = new Set(selected);
    const pool = cards.filter(c => !c.archived && (!ids.size || ids.has(c.id)));
    const radio = (value, caption) => {
      const r = h('input');
      r.type = 'radio'; r.name = 'share-mode'; r.value = value; r.checked = value === 'view';
      return h('label', '', r, caption);
    };
    const modes = h('fieldset', 'share-modes', h('legend', 'sr-only', 'Link type'),
      radio('view', 'View only'), radio('template', 'Template'));
    const explanation = h('p', 'ws-hint');
    const details = h('input'); details.type = 'checkbox';
    const list = h('div', 'share-list');
    const count = h('strong', '');
    const all = button('Clear selection', null, () => {
      const target = !rows.some(r => r.checkbox.checked);
      for (const row of rows) row.checkbox.checked = target;
      update();
    });
    const rows = pool.map((card) => {
      const checkbox = h('input'); checkbox.type = 'checkbox'; checkbox.checked = pool.length <= MAX_CARDS;
      const row = h('label', 'share-line', checkbox);
      list.append(row);
      return { card, row, checkbox };
    });
    const note = h('p', 'ws-hint', 'Excludes the project name, project notes, attachments, drawings, due dates and assignee fields.');
    const warning = h('p', 'share-warning', 'The text lives in the link. Anyone with it can read or copy it. You can’t revoke it or sync changes.');
    const status = h('p', 'ws-hint share-status'); status.setAttribute('role', 'status');
    const manual = h('input', 'ws-input');
    manual.type = 'text'; manual.readOnly = true; manual.hidden = true; manual.autocomplete = 'off';
    manual.setAttribute('aria-label', 'Snapshot link');
    if(api.liveRoom)m.body.append(h('div','st-row',button('Start live session','users',()=>{m.close();api.liveRoom()},'ws-btn outline'),
      button('Task replies','message-square',()=>{m.close();api.studio('replies',selected[0])},'ws-btn outline')));
    m.body.append(modes, explanation, h('label', 'share-option', details, 'Include card notes and checklist items'),
      h('div', 'share-summary', count, all), list, note);
    m.footer.append(warning, manual, status);
    let generation = 0, address = '';
    const copy = button('Copy view link', null, async () => {
      if (!address || copy.disabled) return;
      const current = generation;
      try {
        await navigator.clipboard.writeText(address);
        if (current === generation) status.textContent = 'Link copied.';
      } catch {
        if (current !== generation) return;
        manual.value = address; manual.hidden = false; manual.focus(); manual.select();
        status.textContent = 'Select and copy this link.';
      }
    }, 'ws-btn main');
    m.footer.append(copy);

    // Prepare locally when the preview changes. Clipboard access only happens
    // on a direct click, after the user can see precisely what they approved.
    async function update() {
      const current = ++generation;
      const mode = modes.querySelector(':checked').value;
      copy.textContent = mode === 'view' ? 'Copy view link' : 'Copy template link';
      explanation.textContent = mode === 'view' ? 'Share a read-only board of the checked cards.' : 'Recipients can save their own editable project. Changes stay separate.';
      copy.disabled = true; manual.hidden = true; manual.value = address = '';
      m.error.textContent = status.textContent = '';
      const data = [];
      let invalid = false;
      for (const item of rows) {
        const { row, card, checkbox } = item;
        try {
          const picked = pick(card, details.checked && checkbox.checked);
          const preview = content(api, picked, true);
          if (row.lastElementChild === checkbox) row.append(preview);
          else row.lastElementChild.replaceWith(preview);
          if (checkbox.checked) data.push(picked);
        } catch {
          row.replaceChildren(checkbox, h('span', '', 'This card can’t be included. Shorten its text or uncheck it.'));
          if (checkbox.checked) invalid = true;
        }
      }
      const n = rows.filter(r => r.checkbox.checked).length;
      count.textContent = `${n} of ${rows.length} selected`;
      all.textContent = n ? 'Clear selection' : 'Select all';
      all.disabled = !rows.length;
      if (invalid || n > MAX_CARDS) { m.error.textContent = invalid ? 'Uncheck the unsupported cards.' : `Choose up to ${MAX_CARDS} cards.`; return; }
      if (!n) { status.textContent = rows.length ? 'Select cards to share.' : 'Add a card first.'; return; }
      try {
        const url = await link({ mode, cards: data });
        if (current !== generation || !m.d.open) return;
        address = url; copy.disabled = false;
      } catch (err) {
        if (current === generation) m.error.textContent = err.message;
      }
    }
    m.body.addEventListener('change', update);
    m.show(modes.querySelector('input'));
    update();
    return m.d;
  }

  async function view(hash, api) {
    const { h, button, icon, input, field, modal, submit, create } = api;
    const root = document.getElementById('app');
    const mount = h('main', 'share-view');
    const home = button('Open my workspace', 'arrow-right', api.back || (() => { location.hash = '#/'; }), 'ws-btn outline');
    const title = h('h1', '', 'Opening snapshot…');
    const message = h('p', 'ws-hint');
    message.setAttribute('role', 'status');
    const actions = h('div', 'share-actions', home);
    const brand = h('div', 'share-brand', h('span', 'bk-wordmark', 'Bengkel'), h('span', 'ws-caption', 'Shared snapshot'));
    mount.append(brand, h('div', 'share-head', h('div', '', title, message), actions));
    root.removeAttribute('aria-busy');
    root.replaceChildren(mount);
    document.title = 'Shared snapshot · Bengkel';
    try {
      const snapshot = await decode(hash);
      if (!mount.isConnected) return;
      const template = snapshot.mode === 'template';
      title.textContent = template ? 'Project template' : 'Read-only board';
      message.textContent = template ? 'Save a separate copy to edit these cards on your device.' : 'This is a snapshot. Later changes won’t appear here.';
      if (template) {
        const save = button('Save a copy', 'copy', () => {
          const m = modal('Save a copy', 'share-copy');
          const name = input('', 'My project', 100);
          name.value = 'Shared project';
          m.body.append(field('Project name', name), h('p', 'ws-hint', 'This creates a new project in your workspace. The original stays unchanged.'));
          m.footer.append(button('Cancel', null, m.close));
          submit(m, 'Create project', async () => {
            if (!name.value.trim()) throw new Error('Enter a project name.');
            if (!mount.isConnected) throw new Error('Open the template again before saving.');
            await create({ name: name.value.trim(), cards: snapshot.cards });
            m.close();
          });
          m.show(name); name.select();
        }, 'ws-btn main');
        actions.prepend(save);
      }
      const board = h('div', 'share-board');
      for (const [stage, label] of Object.entries(stages)) {
        const cards = snapshot.cards.filter(c => c.status === stage);
        if (!cards.length) continue;
        const heading = h('h2', '', icon(stageIcons[stage]), label, h('span', 'ws-count', cards.length));
        const lane = h('section', 'share-lane', heading);
        lane.dataset.stage = stage;
        for (const card of cards) lane.append(h('article', 'share-card', content(api, card, false)));
        board.append(lane);
      }
      mount.append(board);
    } catch (e) {
      title.textContent = 'This link couldn’t open';
      message.textContent = e.message === unsupported ? unsupported : 'Ask the sender for a fresh link. This one may be incomplete or damaged.';
    }
  }
  return { open, view };
})();
