// Storage for Bengkel in the browser: a virtual folder of text files (path → text), kept in memory and
// written through to one of two backends:
//   idb     IndexedDB in this browser (every browser)
//   folder  a real folder you pick (File System Access API, Chromium): plain Markdown, the same layout the
//           self-hosted Markdown brain uses, so the folder works in both.
// Nothing here talks to the network.
'use strict';
window.BKStore = (() => {
  const DB = 'bengkel-browser', FILES = 'files', HANDLES = 'handles';
  const { fileLimit, LIMITS, ITEMS } = window.BKZip;
  const MAX_FILES = LIMITS.files;
  const conflict = () => new Error('This project changed elsewhere. Reload before editing so you keep the other changes.');
  const idb = () => new Promise((res, rej) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => { r.result.createObjectStore(FILES, { keyPath: 'path' }); r.result.createObjectStore(HANDLES); };
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error || new Error('IndexedDB is not available'));
  });
  const tx = async (store, mode, fn) => { const db = await idb(); return new Promise((res, rej) => { const t = db.transaction(store, mode); const out = fn(t.objectStore(store)); t.oncomplete = () => { db.close(); res(out?.result); }; t.onerror = t.onabort = () => { db.close(); rej(t.error || new Error('storage failed')); }; }); };

  // Compare and write in a single transaction so a stale tab cannot clobber another tab.
  async function changeFiles(changes, expected) {
    let stale = false;
    await tx(FILES, 'readwrite', (store) => {
      let pending = changes.size;
      for (const path of changes.keys()) {
        const read = store.get(path);
        read.onsuccess = () => {
          if (read.result?.text !== expected.get(path)) stale = true;
          if (--pending || stale) return;
          for (const [path, text] of changes) {
            if (text === undefined) store.delete(path);
            else store.put({ path, text });
          }
        };
      }
    });
    if (stale) throw conflict();
  }

  const idbBackend = {
    kind: 'idb', label: 'This browser (IndexedDB)',
    async load() { const rows = (await tx(FILES, 'readonly', (s) => s.getAll())) || []; return new Map(rows.map((r) => [r.path, r.text])); },
    // A second tab can edit a Markdown file without changing board metadata.
    matches(expected) {
      return tx(FILES, 'readonly', store => {
        const check = { result: true };
        for (const [path, text] of expected) {
          const read = store.get(path);
          read.onsuccess = () => { if (read.result?.text !== text) check.result = false; };
        }
        return check;
      });
    },
    put(path, text, expected) { return changeFiles(new Map([[path, text]]), expected); },
    putMany: changeFiles,
    del(paths, expected) { return changeFiles(new Map(paths.map((p) => [p, undefined])), expected); },
  };

  // ---- folder backend ----
  const handleOf = async (root, path, create) => {
    const parts = path.split('/'); let d = root;
    for (const part of parts.slice(0, -1)) d = await d.getDirectoryHandle(part, { create });
    return { dir: d, name: parts.at(-1) };
  };
  function folderBackend(root) {
    return {
      kind: 'folder', label: `Folder “${root.name}”`, root,
      async load() {
        const out = new Map(); let n = 0;
        const walk = async (d, prefix, depth) => {
          for await (const [name, h] of d.entries()) {
            if (h.kind === 'directory') { if (depth < 2 && !name.startsWith('.')) await walk(h, `${prefix}${name}/`, depth + 1); continue; }
            if (!(/\.md$/i.test(name) || (depth === 1 && (name === '.bengkel-bench.json' || name === ITEMS)))) continue;
            if (n >= MAX_FILES) throw new Error('This folder contains more than 3,000 project files. Choose a smaller folder.');
            const f = await h.getFile();
            if (f.size > fileLimit(name)) {
              if (name === ITEMS) throw new Error('Project items exceed 24 MiB. Your files are unchanged.');
              if (name === '.bengkel-bench.json') throw new Error('A project exceeds the 8 MB size limit. Its files are unchanged.');
              continue;
            }
            out.set(prefix + name, await f.text()); n++;
          }
        };
        await walk(root, '', 0);
        return out;
      },
      async matches(expected) {
        for (const [path, text] of expected) {
          const { dir, name } = await handleOf(root, path, false);
          const file = await (await dir.getFileHandle(name)).getFile();
          if (file.size > fileLimit(path) || await file.text() !== text) return false;
        }
        return true;
      },
      async put(path, text, expected) {
        const write = async () => {
          const { dir, name } = await handleOf(root, path, true);
          let fh;
          try { fh = await dir.getFileHandle(name); }
          catch (e) { if (e.name !== 'NotFoundError') throw e; }
          if (fh ? await (await fh.getFile()).text() !== expected.get(path) : expected.has(path)) throw conflict();
          if (!fh) fh = await dir.getFileHandle(name, { create: true });
          const w = await fh.createWritable();
          try { await w.write(text); await w.close(); }
          catch (e) { await w.abort().catch(() => {}); throw e; }
        };
        return navigator.locks ? navigator.locks.request('bengkel.file.' + path, write) : write();
      },
      // Folders lack multi-file transactions. Check all paths for known
      // conflicts before writing. Each put checks again under its file lock.
      async putMany(files, expected) {
        for (const path of files.keys()) {
          let content;
          try {
            const {dir, name} = await handleOf(root, path, false);
            const f = await (await dir.getFileHandle(name)).getFile();
            if (f.size > fileLimit(path)) throw conflict();
            content = await f.text();
          } catch (e) { if (e.name !== 'NotFoundError') throw e; }
          if (content !== expected.get(path)) throw conflict();
        }
        for (const [path, text] of files) await this.put(path, text, expected);
      },
      // Removing a project from a linked folder only marks its metadata hidden.
      async del() { throw new Error('Folder files cannot be deleted here.'); },
    };
  }
  const saveHandle = (h) => tx(HANDLES, 'readwrite', (s) => s.put(h, 'folder'));
  const loadHandle = async () => { try { return await tx(HANDLES, 'readonly', (s) => s.get('folder')); } catch { return null; } };
  const dropHandle = () => tx(HANDLES, 'readwrite', (s) => s.delete('folder')).catch(() => {});
  const folderSupported = () => typeof window.showDirectoryPicker === 'function';
  const permission = async (h, ask) => {
    const o = { mode: 'readwrite' };
    if ((await h.queryPermission(o)) === 'granted') return true;
    return ask && (await h.requestPermission(o)) === 'granted';
  };

  // The in-memory folder. io is what the brain code uses.
  const cache = new Map();
  let backend = idbBackend, queue = Promise.resolve(), writeError = null;
  const serial = (fn) => { const p = queue.then(fn); queue = p.catch(() => {}); return p; };
  // Publish changes to the cache only after durable storage succeeds. Storage switches
  // join the same queue, so a pending write cannot follow a user into another folder.
  function persist(files, multi) {
    const target = backend;
    const expected = new Map();
    for (const [path, text] of files) {
      if (typeof text !== 'string' || new Blob([text]).size > fileLimit(path)) {
        throw new Error(path.endsWith('.bengkel-bench.json') ? 'Project exceeds 8 MB. Use smaller images or fewer attachments.' : 'This file is too large.');
      }
      if (cache.has(path)) expected.set(path, cache.get(path));
    }
    return serial(async () => {
      if (target !== backend) throw conflict();
      if (multi) await target.putMany(files, expected);
      else await target.put(...files.entries().next().value, expected);
      for (const [path, text] of files) cache.set(path, text);
      writeError = null;
    }).catch((e) => { writeError = e; throw e; });
  }
  const io = {
    list: () => [...cache.keys()],
    get: (p) => cache.get(p),
    put(path, text) { return persist(new Map([[path, text]]), false); },
    putMany(files) { return persist(new Map(files), true); },
    del(prefix) {
      const target = backend;
      const hit = [...cache.keys()].filter((k) => k === prefix || k.startsWith(prefix.endsWith('/') ? prefix : prefix + '/'));
      const expected = new Map(hit.map((k) => [k, cache.get(k)]));
      return serial(async () => {
        if (target !== backend) throw conflict();
        await target.del(hit, expected);
        hit.forEach((k) => cache.delete(k));
      });
    },
  };
  // The sample only belongs in an empty browser store. Check and insert as a single transaction,
  // including across tabs. Do not expose any sample files in memory before the commit succeeds.
  async function seedBrowser(files) {
    if (backend !== idbBackend || cache.size) throw new Error('Open an empty browser workspace to try the sample.');
    let empty = false;
    await tx(FILES, 'readwrite', (store) => {
      const count = store.count();
      count.onsuccess = () => {
        if (count.result) return;
        empty = true;
        for (const [path, text] of files) store.add({ path, text });
      };
    });
    if (!empty) throw new Error('This browser already has a project. Reload to see it.');
    if (backend !== idbBackend) throw new Error('Sample saved. Choose “Use this browser” in Settings to open it.');
    for (const [path, text] of files) cache.set(path, text);
  }
  function use(b) {
    return serial(async () => {
      const files = await b.load();
      backend = b;
      cache.clear();
      for (const [k, v] of files) cache.set(k, v);
      return cache.size;
    });
  }
  return { io, idbBackend, folderBackend, use, seedBrowser: (files) => serial(() => seedBrowser(files)), folderSupported, saveHandle, loadHandle, dropHandle, permission, MAX_FILES,
    get backend() { return backend; }, get writeError() { return writeError; },
    wipeBrowser() { return serial(async () => {
      await tx(FILES, 'readwrite', (s) => s.clear());
      if (backend === idbBackend) cache.clear();
      await dropHandle();
    }); } };
})();
