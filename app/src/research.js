// Local document reading. All optional decoders, image models and workers live next to the app.
'use strict';
window.BKResearch = (() => {
  const vendor = new URL('research/', document.baseURI);
  const asset = name => new URL(name, vendor).href;
  const sourceTypes = '.pdf,.txt,.md,.csv,.docx';
  const isPDF = card => /\.pdf$/i.test(card?.attachment?.name || '');
  const isSource = card => !card.quote && (card.reference || card.url || /\.(pdf|txt|md|csv|docx)$/i.test(card.attachment?.name || ''));
  const bounded = value => {
    if (value.length > 100000) throw Error('That text exceeds 100,000 characters. Paste a shorter section instead.');
    if (!value.trim()) throw Error('No readable text found. Paste the relevant section or try a clearer scan.');
    return value.trim();
  };
  const abort = signal => { if (signal?.aborted) throw new DOMException('Reading cancelled.', 'AbortError'); };
  function cancelable(promise, signal) {
    if (!signal) return promise;
    abort(signal);
    return new Promise((yes, no) => {
      const stop = () => no(new DOMException('Reading cancelled.', 'AbortError'));
      signal.addEventListener('abort', stop, { once:true });
      promise.then(yes, no).finally(() => signal.removeEventListener('abort', stop));
    });
  }

  // Read only word/document.xml from standard, unencrypted DOCX archives.
  async function docx(bytes, signal) {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const u16 = p => view.getUint16(p, true);
    const u32 = p => view.getUint32(p, true);
    const bad = () => Error('Couldn’t read this Word document. Save it as a standard .docx file or paste plain text.');
    let tail = bytes.length - 22;
    for (; tail >= Math.max(0, bytes.length - 65557); tail--) {
      if (u32(tail) === 0x06054b50 && tail + 22 + u16(tail + 20) === bytes.length) break;
    }
    if (tail < Math.max(0, bytes.length - 65557) || u16(tail + 10) > 4096) throw bad();
    const decode = blob => new TextDecoder().decode(blob);
    let p = u32(tail + 16);
    const max = 8 * 1024 * 1024;
    for (let i = 0; i < u16(tail + 10); ++i) {
      if (p + 46 > tail || u32(p) !== 0x02014b50) throw bad();
      const path = decode(bytes.subarray(p + 46, p + 46 + u16(p + 28)));
      if (path === 'word/document.xml') {
        const size = u32(p + 24), method = u16(p + 10), header = u32(p + 42);
        if ((u16(p + 8) & 1) || size > max || ![0,8].includes(method) || header + 30 > tail || u32(header) !== 0x04034b50) throw bad();
        const start = header + 30 + u16(header + 26) + u16(header + 28);
        if (start + u32(p + 20) > tail) throw bad();
        const data = bytes.subarray(start, start + u32(p + 20));
        let xml;
        if (method === 0) {
          if (size !== data.length) throw bad();
          xml = decode(data);
        } else {
          const reader = new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();
          const output = new Uint8Array(size);
          let pos = 0;
          try {
            while (true) {
              abort(signal);
              const { done, value } = await reader.read();
              if (done) break;
              if (pos + value.length > size) throw bad();
              output.set(value, pos); pos += value.length;
            }
          } finally { await reader.cancel().catch(() => {}); }
          if (size !== pos) throw bad();
          xml = decode(output);
        }
        if (/<!DOCTYPE|<!ENTITY/i.test(xml)) throw bad();
        const dom = new DOMParser().parseFromString(xml, 'application/xml');
        if (dom.querySelector('parsererror')) throw bad();
        const lines = Array.from(dom.getElementsByTagNameNS('*', 'p'), para =>
          Array.from(para.getElementsByTagNameNS('*', 't'), t => t.textContent).join(''));
        return lines.join('\n');
      }
      p += 46 + u16(p + 28) + u16(p + 30) + u16(p + 32);
    }
    throw bad();
  }

  async function openPDF(bytes, signal) {
    abort(signal);
    if (new TextDecoder().decode(bytes.subarray(0,5)) !== '%PDF-') throw Error('Choose a readable PDF.');
    const lib = await import('./research/pdf/pdf.min.mjs');
    abort(signal);
    lib.GlobalWorkerOptions.workerSrc = asset('pdf/pdf.worker.min.mjs');
    const job = lib.getDocument({
      data:bytes, isEvalSupported:false, enableXfa:false, useWorkerFetch:true,
      standardFontDataUrl:asset('pdf/standard_fonts/'), cMapUrl:asset('pdf/cmaps/'),
      cMapPacked:true, wasmUrl:asset('pdf/wasm/'), maxImageSize:24000000
    });
    let closed = false;
    const close = () => {
      if (closed) return;
      closed = true;
      signal?.removeEventListener('abort', close);
      job.destroy().catch(() => {});
    };
    signal?.addEventListener('abort', close, { once:true });
    try {
      const doc = await cancelable(job.promise, signal);
      return { doc, lib, close };
    } catch (err) {
      close(); abort(signal);
      throw Error(err.name === 'PasswordException' ? 'This PDF needs a password. Choose an unlocked copy.' : 'Couldn’t open this PDF. Try a different file or paste the text.');
    }
  }

  function renderPage(page, scale, canvas) {
    const original = page.getViewport({ scale:1 });
    const safe = Math.min(scale, 3072 / Math.max(original.width, original.height));
    if (!(safe > 0) || !Number.isFinite(safe)) throw Error('Unsupported PDF page dimensions.');
    const viewport = page.getViewport({ scale:safe });
    canvas.width = Math.ceil(viewport.width); canvas.height = Math.ceil(viewport.height);
    return page.render({ canvasContext:canvas.getContext('2d'), viewport, annotationMode:0 });
  }

  // Keep only one OCR worker per operation. Terminate it on cancellation as well as completion.
  function recognition(progress, signal) {
    let worker, closed = false;
    const close = () => {
      closed = true;
      signal?.removeEventListener('abort', close);
      if (worker) void worker.terminate();
      worker = null;
    };
    signal?.addEventListener('abort', close, { once:true });
    async function read(image) {
      abort(signal);
      try {
        if (!worker) {
          progress('Loading local English and Malay text recognition…');
          const { default:Tesseract } = await import('./research/ocr/tesseract.esm.min.js');
          abort(signal);
          // The library reports some model-load failures only through errorHandler.
          const ready = new Promise((resolve,reject) => {
            Tesseract.createWorker('eng+msa', 1, {
              workerBlobURL:false, workerPath:asset('ocr/worker.min.js'),
              corePath:asset('ocr/tesseract-core-lstm.js'), langPath:asset('ocr'),
              cacheMethod:'none', errorHandler:reject,
              logger:msg=>{
                if (!closed && msg.status === 'recognizing text') progress('Reading image locally · ' + Math.round(100 * msg.progress) + '%');
              }
            }).then(w => {
              if (closed) void w.terminate(); else worker = w;
              resolve();
            },reject);
          });
          await cancelable(ready, signal);
        }
        abort(signal);
        const r = await cancelable(worker.recognize(image), signal);
        return r.data.text.trim();
      } catch (err) {
        abort(signal);
        throw Error('Couldn’t recognise this image. Check the document tools are available, or paste your text.');
      }
    }
    return { read, close };
  }

  async function extract(file, onProgress, signal) {
    abort(signal);
    if (!file?.size || file.size > 12 * 1024 * 1024) throw Error('Choose a non-empty brief up to 12 MB.');
    const progress = typeof onProgress === 'function' ? onProgress : () => {};
    progress('Reading the file on this device…');
    const name = file.name || '';
    if (/\.(md|txt|csv)$/i.test(name) || /^text\/(markdown|plain|csv)$/.test(file.type)) {
      const text = await file.text(); abort(signal);
      return bounded(text);
    }
    if (/\.docx$/i.test(name)) return bounded(await docx(new Uint8Array(await file.arrayBuffer()), signal));
    const ocr = recognition(progress, signal);
    try {
      if (/\.(jpe?g|png|webp)$/i.test(name) || /^image\/(jpeg|png|webp)$/i.test(file.type)) {
        const pic = await createImageBitmap(file);
        try {
          const scale = Math.min(2, 3000 / Math.max(1, pic.width, pic.height));
          const c = document.createElement('canvas');
          c.width = Math.max(1, Math.round(pic.width * scale)); c.height = Math.max(1, Math.round(pic.height * scale));
          const ctx = c.getContext('2d');
          ctx.fillStyle = '#fff'; ctx.fillRect(0,0,c.width,c.height); ctx.drawImage(pic,0,0,c.width,c.height);
          return bounded(await ocr.read(c));
        } finally { pic.close(); }
      }
      if (!/\.pdf$/i.test(name) && file.type !== 'application/pdf') throw Error('Use a PDF, image, DOCX, Markdown, CSV or plain text file.');
      const pdf = await openPDF(new Uint8Array(await file.arrayBuffer()), signal);
      try {
        if (pdf.doc.numPages > 120) throw Error('This PDF has more than 120 pages. Choose a shorter extract.');
        let text = '', scanned = 0;
        for (let i = 1; i <= pdf.doc.numPages; i++) {
          abort(signal); progress('Reading page ' + i + ' of ' + pdf.doc.numPages + '…');
          const page = await pdf.doc.getPage(i);
          const { items } = await page.getTextContent();
          let value = items.map(item => (item.str || '') + (item.hasEOL ? '\n' : '')).join('').trim();
          if (!value) {
            if (++scanned > 12) throw Error('Choose up to 12 scanned pages at once.');
            const image = document.createElement('canvas');
            await renderPage(page,2,image).promise;
            value = await ocr.read(image);
          }
          text += value + '\n';
          if (text.length > 100000) bounded(text);
          page.cleanup();
        }
        abort(signal);
        return bounded(text);
      } finally { pdf.close(); }
    } finally { ocr.close(); }
  }

  const readable = card => /\.(pdf|txt|md|csv|docx)$/i.test(card.attachment?.name || '');
  const label = value => typeof value === 'string' ? value.trim() : '';
  const section = card => label(card.tag) || 'Unlabelled';
  function citation(card) {
    const {author, year, publisher} = card.reference || {};
    const text = [label(author), label(year) && '(' + label(year) + ')', label(card.title), label(publisher)];
    const url = window.BKExtras.link(card.url);
    return text.filter(Boolean).map(s => /[.!?]$/.test(s) ? s : s + '.').concat(url ? [url.href] : []).join(' ');
  }
  function passageDetail(card,{text,page,ocr}) {
    return '“' + text + '”\n\n' + citation(card) + (page ? ' · p. ' + page : '') + (ocr ? ' · OCR transcription' : '');
  }
  function download(text) {
    const a = document.createElement('a');
    const src = URL.createObjectURL(new Blob([text + '\n'], {type:'text/plain;charset=utf-8'}));
    a.href = src; a.download = 'bibliography.txt'; document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(src), 10000);
  }
  function open(api, initial) {
    const {h, icon, button, tool, field, input} = api;
    const m = api.modal('Research library','rs-library');
    const X = window.BKExtras;
    const title = m.d.querySelector('h2');
    const byId = id => api.cards.find(c => c.id === id);
    const quotes = src => api.cards.filter(c => c.quote?.sourceId === src.id);
    const selected = new Set((api.selected || []).map(byId).filter(Boolean).map(c => c.quote?.sourceId || c.id));
    const hint = text => h('p','ws-hint',text);
    const row = (...kids) => h('div','rs-row',kids);
    const main = (text, glyph, fn) => button(text,glyph,fn,'ws-btn main');
    const back = (text, fn) => button(text, 'arrow-left', fn, 'ws-btn rs-back');
    const visit = card => { m.close(); api.setMode?.(card.status === 'idea' ? 'canvas' : 'board'); api.reveal(card); };
    let controller;
    function reset(heading, wide=false) {
      controller?.abort();
      controller = new AbortController();
      const {signal} = controller;
      title.textContent = heading;
      m.d.classList.toggle('rs-wide',wide);
      m.body.replaceChildren(); m.footer.replaceChildren(); m.error.textContent = '';
      m.body.scrollTop = 0;
      return signal;
    }
    m.d.addEventListener('close', () => controller?.abort());
    const showError = (signal,e) => {
      if (!signal.aborted) m.error.textContent = e?.message || 'Unable to read this source.';
    };
    function library() {
      const signal = reset('Research library');
      const upload = h('input'); upload.type = 'file'; upload.accept = sourceTypes; upload.hidden = true;
      const add = main('Add document','upload',() => upload.click());
      upload.onchange = async () => {
        const file = upload.files[0];
        if (!file) return;
        m.error.textContent = ''; add.disabled = true;
        try {
          if (!readable({attachment:file}) || /^image\//.test(file.type) || !file.size || file.size > 2097152)
            throw Error('Choose a PDF, DOCX, Markdown, CSV or text file up to 2 MB.');
          const {attachment} = await X.read(file);
          abort(signal);
          const name = attachment.name.replace(/\.[^.]+$/, '') || attachment.name;
          const [created] = await api.addCards([{title:name, tag:'Sources', reference:{}, attachment, status:'idea'}]);
          if (!signal.aborted) reader(created);
        } catch(e) { showError(signal,e); }
        finally { add.disabled = false; upload.value = ''; }
      };
      const manual = button('Add reference','plus',() => edit(null),'ws-btn outline');
      const sources = api.cards.filter(isSource);
      const chosen = () => sources.filter(c => selected.has(c.id));
      const bib = button('Bibliography','book-open',() => bibliography(chosen().length ? chosen() : sources),'ws-btn outline');
      const count = hint('');
      const update = () => {
        const n = chosen().length;
        count.textContent = n ? n + ' selected for bibliography' : sources.length === 1 ? '1 source included' : 'All ' + sources.length + ' sources included';
      };
      m.body.append(row(add, upload, manual),
        hint('Read and highlight a PDF, DOCX, Markdown, CSV or text file up to 2 MB. Add web pages and books by hand.'));
      if (!sources.length) {
        m.body.append(h('div','rs-empty',icon('book-open'),h('strong',null,'Collect sources for this project'),
          hint('Each source becomes a card. Save a passage to connect it to the original on your canvas.')));
        return;
      }
      const groups = new Map();
      for (const c of sources) {
        if (!groups.has(section(c))) groups.set(section(c),[]);
        groups.get(section(c)).push(c);
      }
      for (const [tag, list] of [...groups].sort(([a],[b]) => a.localeCompare(b))) {
        const group = h('section','rs-group',h('h3',null,tag,' · ',list.length));
        for (const c of list) {
          const check = h('input'); check.type = 'checkbox'; check.checked = selected.has(c.id);
          check.setAttribute('aria-label','Include ' + c.title + ' in bibliography');
          check.onchange = () => { if (check.checked) selected.add(c.id); else selected.delete(c.id); update(); };
          const type = readable(c) ? c.attachment.name.split('.').pop().toUpperCase() : X.link(c.url)?.hostname || 'Reference';
          const detail = [type,label(c.reference?.author),label(c.reference?.year)].filter(Boolean);
          const n = quotes(c).length;
          if (n) detail.push(n + (n === 1 ? ' passage' : ' passages'));
          const read = button(h('span',null,h('strong',null,c.title),h('small',null,detail.join(' · '))),
            readable(c) ? 'file-text' : 'book-open',() => reader(c),'ws-btn rs-source');
          group.append(h('div','rs-source-row',check,read,tool('Edit citation for ' + c.title,'pencil',() => edit(c))));
        }
        m.body.append(group);
      }
      update();
      m.footer.append(count,bib);
    }
    async function updateCitation(id,values) {
      const old = byId(id);
      if (!old) throw Error('Source unavailable.');
      const event = {at:new Date().toISOString(),text:'Edited citation.'};
      const source = {...old,...values,events:[...(Array.isArray(old.events) ? old.events : []),event]};
      // Update generated notes in the same undo step. Leave edited passages exactly as written.
      const cards = api.cards.map(c => {
        if (c.id === id) return source;
        if (c.quote?.sourceId !== id || c.detail !== passageDetail(old,c.quote)) return c;
        return {...c,detail:passageDetail(source,c.quote)};
      });
      await api.commit({cards,canvas:api.canvas});
      return source;
    }
    function edit(card) {
      const signal = reset(card ? 'Edit citation' : 'Add reference');
      const ref = card?.reference;
      const url = input(card?.url,'https://…',4096);
      const name = input(card?.title,'Book, article or paper title',200);
      const author = input(ref?.author,'Name or organisation',180);
      const year = input(ref?.year,'2026',16);
      const publisher = input(ref?.publisher,'Journal, website or publisher',180);
      const tag = input(card?.tag || 'Sources','e.g. Literature review',35);
      const preview = hint('');
      const fields = () => ({
        title:name.value.trim(),url:url.value.trim(),tag:tag.value.trim(),
        reference:{author:author.value.trim(),year:year.value.trim(),publisher:publisher.value.trim()}
      });
      const update = () => { preview.textContent = citation(fields()); };
      for (const f of [name,author,year,publisher,url]) f.oninput = update;
      update();
      m.body.append(field('Title',name),field('Web address',url),
        h('div','ws-fields',field('Author',author),field('Year',year)),field('Publication',publisher),
        field('Section label',tag),preview);
      const save = main('Save reference','check', async () => {
        const values = fields();
        if (!values.title) { name.focus(); throw Error('Give this source a title.'); }
        if (values.url && !X.link(values.url)) { url.focus(); throw Error('Enter a valid http or https address.'); }
        save.disabled = true;
        try {
          const source = card ? await updateCitation(card.id,values) : (await api.addCards([{...values,status:'idea'}]))[0];
          if (!signal.aborted) reader(source);
        } catch(e) { showError(signal,e); }
        finally { save.disabled = false; }
      });
      m.footer.append(back('Library',library),save);
      name.focus();
    }
    function bibliography(list) {
      reset('Bibliography');
      const text = h('textarea','ws-input rs-bib');
      text.readOnly = true; text.rows = 10;
      text.value = list.map(citation).sort((a,b) => a.localeCompare(b)).join('\n\n');
      const feedback = hint('Check spelling, dates and the required citation style before submitting.');
      const copy = button('Copy','copy',async () => {
        try { await navigator.clipboard.writeText(text.value); feedback.textContent = 'Bibliography copied.'; }
        catch { text.focus(); text.select(); feedback.textContent = 'Text selected. Use your device’s Copy command.'; }
      },'ws-btn outline');
      m.body.append(field(list.length + (list.length === 1 ? ' reference' : ' references'),text),feedback);
      m.footer.append(back('Library',library),copy,main('Download','download',() => download(text.value)));
    }
    async function reader(card, first = 1) {
      const file = readable(card);
      const signal = reset(card.title, file);
      const url = X.link(card.url);
      const controls = row(back('Library',library),button('Edit citation','pencil',() => edit(card)));
      if (url) {
        const a = h('a','ws-btn outline',icon('external-link'),'Visit source');
        a.href = url.href; a.target = '_blank'; a.rel = 'noopener noreferrer'; controls.append(a);
      }
      if (file) controls.append(tool('Download document','download',() => X.download(card.attachment)));
      const preview = hint(citation(card));
      preview.hidden = !url && !card.reference?.author && !card.reference?.year && !card.reference?.publisher;
      const toolbar = h('div','rs-toolbar');
      const view = h('div','rs-view');
      const aside = h('div','rs-side');
      const history = h('div','rs-history');
      const selection = h('blockquote','rs-sample');
      const entry = h('textarea','ws-input'); entry.maxLength = 3000; entry.rows = 4;
      entry.placeholder = 'Paste a passage from this source';
      const number = input('','Optional',5); number.inputMode = 'numeric';
      const tag = input(card.tag || 'Sources','e.g. Literature review',35);
      const save = main('Save passage','sticky-note',addQuote);
      const feedback = hint(''); feedback.setAttribute('role','status');
      let pdf, page = 1, pageJob, scale = 1, textOnly = false, layer, passage, saving = false, scanned = false;
      const sheet = h('div','rs-sheet',toolbar,view);
      m.body.append(controls,preview);
      if (file) {
        aside.append(selection,field('Section label',tag));
        m.body.append(h('div','rs-layout',sheet,aside));
      } else {
        aside.append(field('Passage',entry),h('div','ws-fields',field('Page number',number),field('Section label',tag)));
        m.body.append(aside);
        entry.oninput = refresh;
      }
      aside.append(save,feedback,history);
      signal.addEventListener('abort',() => { pageJob?.abort(); CSS.highlights?.delete('bengkel-quote'); });
      function refresh() {
        if (file) {
          selection.textContent = passage?.text || 'Select text on the page to save it as a linked card.';
          selection.classList.toggle('rs-picked',!!passage);
        }
        save.disabled = saving || !(file ? passage : entry.value.trim());
      }
      const canLink = (c,item) => c?.required === true && !c.checkedAt && c.status !== 'idea' &&
        c.id !== item.id && c.id !== card.id && c.evidenceId !== item.id;
      function evidencePicker(item, targets) {
        const box = h('div','rs-evidence');
        const open = button('Use as evidence','link-2',() => {
          const choice = h('select','ws-input');
          choice.add(new Option('Choose a requirement',''));
          for (const c of targets) choice.add(new Option(c.title,c.id));
          const warning = h('small');
          warning.setAttribute('role','status');
          const cancel = button('Cancel',null,() => { box.replaceChildren(open); open.focus(); });
          const link = main('Link',null,async () => {
            const target = targets.find(c => c.id === choice.value);
            const current = byId(choice.value);
            if (!target || !canLink(current,item) || current.evidenceId !== target.evidenceId ||
                byId(item.id)?.quote?.sourceId !== card.id) {
              updateHistory();
              feedback.textContent = 'Requirements changed. Choose a requirement again.';
              return;
            }
            choice.disabled = link.disabled = cancel.disabled = true;
            m.error.textContent = '';
            try {
              await api.patch(target.id,{evidenceId:item.id});
              if (signal.aborted) return;
              feedback.textContent = 'Linked to “' + target.title + '”. Review it in Final checks.';
              updateHistory(item.id);
            } catch (e) {
              choice.disabled = link.disabled = cancel.disabled = false;
              showError(signal,e);
            }
          });
          link.disabled = true;
          choice.onchange = () => {
            const previous = targets.find(c => c.id === choice.value)?.evidenceId;
            warning.textContent = previous ? 'Replace the link to ' + (byId(previous)?.title || 'another card') + '?' : '';
            link.textContent = previous ? 'Replace link' : 'Link';
            link.disabled = !choice.value;
          };
          box.replaceChildren(field('Required task',choice),warning,row(link,cancel));
          choice.focus();
        });
        box.append(open);
        return box;
      }
      function updateHistory(focusId) {
        const list = quotes(card);
        const required = api.cards.filter(c => c.required === true);
        history.replaceChildren();
        if (!list.length) return;
        history.append(h('h3',null,'Saved passages · ',list.length));
        for (const item of list) {
          const q = item.quote;
          const actions = row();
          if (pdf && q.page) actions.append(button('Page ' + q.page,null,() => show(q.page)));
          if (item.tag) actions.append(h('small',null,item.tag));
          actions.append(tool('Find passage card','pin',() => visit(item)));
          const clip = h('div','rs-clipping',actions,h('p',null,q.text));
          const linked = required.filter(c => c.evidenceId === item.id);
          if (linked.length) clip.append(h('small','rs-linked','Evidence for ',linked.map(c => c.title).join(' · ')));
          const targets = required.filter(c => canLink(c,item));
          if (targets.length) clip.append(evidencePicker(item,targets));
          history.append(clip);
          if (item.id === focusId) { clip.tabIndex = -1; clip.focus(); }
        }
      }
      async function addQuote() {
        if (saving) return;
        const text = file ? passage?.text : entry.value.trim();
        if (!text) return;
        if (text.length > 3000) throw Error('Select a shorter passage of up to 3,000 characters.');
        if (!file && number.value.trim() && !/^[1-9]\d{0,4}$/.test(number.value.trim())) throw Error('Enter a positive page number.');
        const n = file ? (pdf ? page : null) : (Number(number.value) || null);
        const quote = {sourceId:card.id,page:n,text};
        if (file) Object.assign(quote,{start:passage.start,end:passage.end});
        if (scanned) quote.ocr = true;
        if (quotes(card).some(c => c.quote.page === n && c.quote.text === text && c.quote.start === quote.start))
          throw Error('This passage is already saved.');
        const id = crypto.randomUUID();
        const summary = text.replace(/\s+/g,' ');
        const title = '“' + (summary.length > 102 ? summary.slice(0,101) + '…' : summary) + '”';
        const detail = passageDetail(card,quote);
        saving = true; refresh(); m.error.textContent = '';
        try {
          const [created] = await api.addCards([{id,title,detail,quote,status:'idea',color:'butter',tag:tag.value.trim()}],
            [{from:card.id,to:id}]);
          if (signal.aborted) return;
          entry.value = ''; passage = null;
          window.getSelection()?.removeAllRanges();
          updateHistory(); highlight(layer,quotes(card),pdf ? page : null);
          feedback.replaceChildren('Saved. ',button('Find card','pin',() => visit(created)));
        } catch (e) { showError(signal,e); }
        finally { saving = false; refresh(); }
      }
      refresh(); updateHistory();
      if (!file) return;

      document.addEventListener('selectionchange', () => {
        const sel = window.getSelection();
        if (!layer || !sel?.rangeCount || saving) return;
        const r = sel.getRangeAt(0);
        if (!layer.contains(r.commonAncestorContainer)) return;
        const raw = r.toString();
        const text = raw.trim();
        passage = null;
        if (text) {
          const prefix = document.createRange();
          prefix.selectNodeContents(layer); prefix.setEnd(r.startContainer,r.startOffset);
          const start = prefix.toString().length + raw.length - raw.trimStart().length;
          passage = {text,start,end:start + text.length};
        }
        refresh();
      },{signal});
      const busy = text => view.replaceChildren(hint(text));
      const error = (e, local) => {
        if (signal.aborted || local?.aborted) return;
        busy('Couldn’t display this page.'); showError(signal,e);
      };
      const layerReady = target => {
        layer = target;
        highlight(layer,quotes(card),pdf ? page : null);
        view.scrollTop = view.scrollLeft = 0;
      };
      const plain = text => {
        const paper = h('div','rs-text',text); view.replaceChildren(paper);
        layerReady(paper);
      };
      async function show(to) {
        pageJob?.abort(); pageJob = new AbortController();
        const local = pageJob.signal;
        CSS.highlights?.delete('bengkel-quote');
        page = Math.max(1,Math.min(pdf.doc.numPages,Number.isInteger(to) ? to : 1));
        layer = passage = null; scanned = false; refresh(); m.error.textContent = ''; feedback.textContent = '';
        busy('Reading page ' + page + '…');
        const prev = tool('Previous page','chevron-left',() => show(page-1));
        const next = tool('Next page','chevron-right',() => show(page+1));
        prev.disabled = page === 1; next.disabled = page === pdf.doc.numPages;
        const selectPage = input(String(page),'',8); selectPage.inputMode = 'numeric'; selectPage.setAttribute('aria-label','Page number');
        selectPage.onkeydown = e => { if (e.key === 'Enter') show(Number(selectPage.value)); };
        const zoomOut = tool('Zoom out','zoom-out',() => { scale -= .25; return show(page); });
        const zoomIn = tool('Zoom in','zoom-in',() => { scale += .25; return show(page); });
        zoomOut.disabled = textOnly || scale <= .75; zoomIn.disabled = textOnly || scale >= 2.5;
        const mode = button(textOnly ? 'Original' : 'Text',null,() => {textOnly = !textOnly; return show(page);},'ws-btn outline');
        toolbar.replaceChildren(row(prev, selectPage, h('span',null,'/ ',pdf.doc.numPages),next),row(zoomOut,zoomIn,mode));
        try {
          const sheet = await pdf.doc.getPage(page); abort(local);
          const content = await sheet.getTextContent(); abort(local);
          const original = sheet.getViewport({scale:1});
          const factor = Math.min(1500, Math.max(240,view.clientWidth - 24) * scale) / original.width;
          const viewport = sheet.getViewport({scale:factor});
          const picture = h('div','rs-paper');
          picture.style.width = viewport.width + 'px'; picture.style.height = viewport.height + 'px';
          const canvas = h('canvas'); canvas.setAttribute('aria-hidden','true');
          const overlay = h('div','rs-layer');
          overlay.style.setProperty('--total-scale-factor',String(viewport.scale));
          picture.append(canvas,overlay); view.replaceChildren(picture);
          const job = renderPage(sheet,Math.max(1.7,factor * devicePixelRatio),canvas);
          local.addEventListener('abort', () => job.cancel(),{once:true});
          await job.promise; abort(local);
          if (!content.items.some(i => i.str?.trim())) {
            const recognise = button('Read scan','scan',async () => {
              recognise.disabled = true;
              const ocr = recognition(msg => { if (!local.aborted) feedback.textContent = msg; },local);
              try {
                const text = bounded(await ocr.read(canvas)); abort(local);
                scanned = true; plain(text);
                recognise.replaceWith(button('Original',null,() => show(page),'ws-btn outline'));
                feedback.textContent = 'Automatic transcription. Check the original before quoting.';
              } catch(e) { showError(local,e); }
              finally { ocr.close(); recognise.disabled = false; }
            },'ws-btn outline');
            mode.replaceWith(recognise);
            feedback.textContent = 'This page has no text layer. Read the scan locally in English and Malay.';
            return;
          }
          const text = new pdf.lib.TextLayer({container:overlay,textContentSource:content,viewport});
          await text.render(); abort(local);
          for (const br of overlay.querySelectorAll('br')) br.before('\n');
          if (textOnly) plain(overlay.textContent);
          else layerReady(overlay);
        } catch(e) { error(e,local); }
      }
      busy('Opening local document…');
      try {
        const {name,data} = card.attachment;
        if (typeof data !== 'string' || data.length > 2900000) throw Error('Unable to read this attachment.');
        const bytes = Uint8Array.from(atob(data),c => c.charCodeAt(0));
        if (isPDF(card)) {
          pdf = await openPDF(bytes,signal); abort(signal);
          updateHistory(); await show(first);
        } else {
          const text = await extract(new File([bytes],name),null,signal);
          abort(signal); plain(text);
        }
      } catch(e) { error(e); }
    }
    m.show();
    const item = byId(initial);
    const card = item?.quote ? byId(item.quote.sourceId) : item;
    if (card && isSource(card)) reader(card,item?.quote?.page);
    else {
      library();
      if (initial) m.error.textContent = 'This source is no longer in the project. The passage remains on its card.';
    }
  }

  // Restore only exact matches. A replaced document must never inherit unrelated highlights.
  function highlight(layer, cards, page) {
    if (!layer || !CSS.highlights || !window.Highlight) return;
    const marks = new Highlight();
    CSS.highlights.set('bengkel-quote',marks);
    const targets = cards.map(c => c.quote).filter(q => q.page === page &&
      Number.isInteger(q.start) && Number.isInteger(q.end) && q.start >= 0 && q.end > q.start);
    if (!targets.length) return;
    const text = layer.textContent;
    const walk = document.createTreeWalker(layer,NodeFilter.SHOW_TEXT);
    const nodes = [];
    for (let n, offset = 0; (n = walk.nextNode()); offset += n.length) nodes.push([offset,n]);
    for (const {text:passage,start,end} of targets) {
      if (text.slice(start,end) !== passage || end > text.length) continue;
      const a = nodes.find(([offset,n]) => offset + n.length > start);
      const b = nodes.find(([offset,n]) => offset + n.length >= end);
      if (!a || !b) continue;
      const range = new Range();
      range.setStart(a[1],start-a[0]); range.setEnd(b[1],end-b[0]); marks.add(range);
    }
  }
  return {open,extract};
})();
