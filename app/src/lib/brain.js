// Bengkel in the browser: the brain, over a virtual folder of text files (path → text).
// Same files, same text and same link rules as the self-hosted Markdown brain adapter
// (src/adapters/brain/markdown.js), so a folder or zip made here opens there and the other way round.
// Plain script and CommonJS both: `window.BKBrain` in the browser, `require()` in the Node tests.
'use strict';
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.BKBrain = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  const KINDS = ['context', 'decisions', 'log'];
  const FILE = { context: 'context.md', decisions: 'decisions.md', log: 'log.md' };
  const META = '.bengkel-bench.json';

  // Same rules as src/core/util.js.
  const clean = (v, max = 4000) => (typeof v === 'string' ? v.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '').trim().slice(0, max) : '');
  const oneLine = (v, max = 200) => clean(String(v == null ? '' : v), 8000).replace(/\s+/g, ' ').slice(0, max);
  const slug = (v) => clean(String(v == null ? '' : v), 80).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40);
  const stamp = (iso) => {
    const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: 'UTC', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(iso)).map((x) => [x.type, x.value]));
    return `${p.year}-${p.month}-${p.day} ${p.hour}:${p.minute} UTC`;
  };

  const headers = {
    context: (p, seed) => `# ${p.name}: context\n\nWhat this project is, its goals, rules and current state. Bengkel gives this file to ${p.name}'s agent with every job; edit it freely.\n\n${seed || ''}\n`,
    decisions: (p) => `# ${p.name}: decisions\n\nDecisions made while working on ${p.name}, newest at the bottom. Bengkel appends the decisions agents report; add your own the same way.\n\n`,
    log: (p) => `# ${p.name}: log\n\nOne line per event, written by Bengkel. Newest at the bottom. Full transcripts stay in Bengkel's data folder, not here.\n\n`,
  };

  // [[target]], [[target|alias]], [[target#heading]] anywhere, plus front-matter keys that hold .md paths.
  function linksIn(text) {
    const out = new Set();
    for (const m of text.matchAll(/\[\[([^\]|#\n]+)(?:#[^\]|\n]*)?(?:\|[^\]\n]*)?\]\]/g)) out.add(m[1].trim());
    const fm = /^---\n([\s\S]*?)\n---/.exec(text);
    if (fm) {
      let key = null;
      for (const line of fm[1].split('\n')) {
        const kv = /^([A-Za-z_-]+):\s*(.*)$/.exec(line);
        if (kv) key = kv[1].toLowerCase();
        const val = kv ? kv[2] : (/^\s*-\s*(.*)$/.exec(line) || [])[1];
        if (!val || !['related', 'links', 'up', 'parent', 'see', 'source', 'sources'].includes(key)) continue;
        for (const v of val.replace(/^\[|\]$/g, '').split(',')) {
          const s = v.trim().replace(/^["']|["']$/g, '');
          if (/\.md$/i.test(s) && !/^[a-z]+:\/\//i.test(s)) out.add(s);
        }
      }
    }
    return [...out].filter((t) => t && t.length < 300);
  }

  // A safe relative path inside one bench: no .., no absolute, no hidden parts, only .md for notes.
  function safeRel(rel) {
    const parts = String(rel || '').split('/');
    if (!parts.length || parts.some((s) => !s || s === '.' || s === '..' || s.includes('\\') || /[\u0000-\u001f]/.test(s))) return null;
    return parts.join('/');
  }

  // io = { list(): string[] (all paths), get(path): string|undefined, put(path, text): Promise, del(prefix): Promise }
  // scrub = (text) => { text, found: [...] }  (the same secret scan as the self-hosted brain)
  function create(io, scrub, note) {
    const redactNote = note || ((f) => (f.length ? `(secret scan: redacted ${f.length} item${f.length > 1 ? 's' : ''}: ${[...new Set(f)].join(', ')})` : ''));
    const dir = (p) => p.id;
    const file = (p, kind) => `${dir(p)}/${FILE[kind]}`;

    async function create1(path, text) { if (io.get(path) != null) return false; await io.put(path, scrub(text).text); return true; }
    async function append(p, kind, text) {
      const f = file(p, kind);
      if (io.get(f) == null) await create1(f, headers[kind](p, ''));
      const s = scrub(text);
      const tail = s.found.length ? (kind === 'log' ? ` ${redactNote(s.found)}` : `\n  ${redactNote(s.found)}`) : '';
      await io.put(f, io.get(f) + s.text.replace(/\n$/, '') + tail + '\n');
      return s.found;
    }
    return {
      KINDS, FILE, META, slug, oneLine, clean, stamp, linksIn, safeRel,
      files: (p) => Object.fromEntries(KINDS.map((k) => [k, file(p, k)])),
      async ensure(p, seed = '') {
        const made = [];
        for (const k of KINDS) if (await create1(file(p, k), headers[k](p, k === 'context' ? seed : ''))) made.push(k);
        return made;
      },
      async appendLog(p, e) {
        const parts = [stamp(e.at), e.task, e.event, e.text].filter(Boolean).map((s) => oneLine(s, 600));
        return append(p, 'log', `- ${parts.join(' | ')}`);
      },
      async appendDecisions(p, e) {
        const items = (e.items || []).map((s) => oneLine(s, 500)).filter(Boolean);
        if (!items.length) return [];
        const head = `\n## ${stamp(e.at)}${e.task ? ` · task ${e.task}` : ''}${e.source ? ` · ${oneLine(e.source, 60)}` : ''}\n`;
        return append(p, 'decisions', head + items.map((s) => `- ${s}`).join('\n'));
      },
      readContext(p, { logLines = 30, decisionChars = 4000, contextChars = 12000 } = {}) {
        const rd = (k) => { const t = io.get(file(p, k)); return t == null ? null : clean(t, 1e6); };
        const context = rd('context') == null ? null : rd('context').slice(0, contextChars);
        const dec = rd('decisions');
        const decisions = dec == null ? null : dec.length <= decisionChars ? dec : dec.slice(-decisionChars).replace(/^[^\n]*\n/, '');
        const lt = rd('log');
        const log = lt ? lt.split('\n').filter((l) => l.startsWith('- ')).slice(-logLines).join('\n') : '';
        return { dir: dir(p), files: this.files(p), context, decisions, log, note: null };
      },
      // Notes in the bench's folder, two levels deep, at most 300, like the self-hosted scan.
      notes(p) {
        const pre = dir(p) + '/';
        return io.list().filter((f) => f.startsWith(pre) && /\.md$/i.test(f) && !f.slice(pre.length).split('/').some((s) => s.startsWith('.')) && f.slice(pre.length).split('/').length <= 3)
          .sort((a, b) => a.split('/').map((s) => s.toLowerCase()).join('/').localeCompare(b.split('/').map((s) => s.toLowerCase()).join('/'))).slice(0, 300);
      },
      // One bench's graph (before cross-bench link resolution), like the adapter's graph().
      graph(p) {
        const list = this.notes(p);
        const nodes = [], edges = [], byName = new Map(), byRel = new Map();
        for (const rel of list) {
          const base = rel.split('/').pop().replace(/\.[^.]*$/, '');
          const kind = KINDS.find((k) => FILE[k] === rel.split('/').pop()) || 'note';
          const n = { id: `n:${rel}`, kind: 'note', role: kind, label: base, path: rel, project: p.id };
          nodes.push(n); byName.set(base.toLowerCase(), n); byRel.set(rel.replace(/\.md$/i, '').toLowerCase(), n);
        }
        for (const n of nodes) {
          for (const target of linksIn((io.get(n.path) || '').slice(0, 200000))) {
            const key = target.toLowerCase().replace(/\.md$/i, '');
            const hit = byRel.get(key) || byRel.get(dir(p) + '/' + key) || byName.get(key.split('/').pop());
            edges.push(hit ? { from: n.id, to: hit.id, kind: 'link' } : { from: n.id, to: `x:${key}`, kind: 'link', target });
          }
        }
        return { nodes, edges };
      },
      readNote(p, rel) {
        const r = safeRel(rel);
        if (!r || !r.startsWith(dir(p) + '/')) throw new Error("that note is not in this project's brain");
        if (!/\.md$/i.test(r)) throw new Error('only Markdown notes can be opened');
        const t = io.get(r);
        if (t == null) throw new Error('no such note');
        return { path: r, text: clean(t, 1e6).slice(0, 65536) };
      },
      // Save a hand-edited or new note: secret-scanned like every other write into a brain.
      async writeNote(p, rel, text) {
        const r = safeRel(rel);
        if (!r || !r.startsWith(dir(p) + '/') || r.split('/').some((s) => s.startsWith('.'))) throw new Error('that path is not allowed');
        if (!/\.md$/i.test(r)) throw new Error('the note must be a .md file');
        if (r.split('/').length > 3) throw new Error('keep notes within two folders');
        if (String(text).length > 200000) throw new Error('This note exceeds 200,000 characters. Split it into smaller notes before saving. Your original is unchanged.');
        const s = scrub(String(text));
        await io.put(r, s.text);
        return s.found;
      },
    };
  }
  return { create, slug, oneLine, clean, stamp, linksIn, safeRel, META, KINDS, FILE, headers };
});
