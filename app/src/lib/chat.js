// Static pages and project chat call the chosen provider directly. In the bundled
// workbench, business requests use the local ChatGPT or Hermes worker. "Remember on this
// device" is opt-in and stores it in this browser's localStorage only; Forget key removes both.
'use strict';
window.BKChat = (() => {
  const PROVIDERS = {
    anthropic: { label: 'Anthropic', host: 'api.anthropic.com', model: 'claude-sonnet-5-5', url: 'https://api.anthropic.com/v1/messages' },
    openai: { label: 'OpenAI', host: 'api.openai.com', model: 'gpt-4o-mini', url: 'https://api.openai.com/v1/chat/completions' },
  };
  // Only the bundled 127.0.0.1 server marks its shell. Never probe localhost
  // or forward a stored key on a hosted, desktop or single-file page.
  const hermes = window.location?.protocol==='http:' && window.location.hostname==='127.0.0.1' &&
    !!window.document?.querySelector('head > meta[name="bengkel-hermes"][content="local-v1"]');
  if (hermes) PROVIDERS.openai.model='gpt-5.4-mini';
  const LS = { key: 'bengkel.key', prefs: 'bengkel.chatPrefs' };
  let memKey = null, memProvider = null, remembered = false;  // the key is bound to the provider it was entered for
  const ls = { get: (k) => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch { /* private mode */ } }, del: (k) => { try { localStorage.removeItem(k); } catch { /* ignore */ } } };

  let prefs = { provider: 'anthropic', models: {}, priceIn: '', priceOut: '', sendBrains: false };
  try { prefs = { ...prefs, ...JSON.parse(ls.get(LS.prefs) || '{}') }; } catch { /* defaults */ }
  if (!PROVIDERS[prefs.provider]) prefs.provider = 'anthropic';
  try { const k = JSON.parse(ls.get(LS.key) || 'null'); if (k?.key && PROVIDERS[k.provider]) { memKey = k.key; memProvider = k.provider; remembered = true; prefs.provider = k.provider; } } catch { /* none */ }

  const savePrefs = () => ls.set(LS.prefs, JSON.stringify(prefs)); // never contains the key
  const active = () => memProvider || prefs.provider;
  const model = () => prefs.models[active()] || PROVIDERS[active()].model;

  function setKey(provider, key, remember) {
    key = String(key || '').trim();
    if (!key) throw new Error('Paste a key first.');
    if (/\s/.test(key) || key.length < 12) throw new Error('That does not look like an API key.');
    if (hermes && memKey && (provider!==memProvider || key!==memKey)) ls.del('bengkel.hermesNotes');
    prefs.provider = provider; memProvider = provider; memKey = key; remembered = !!remember; savePrefs();
    if (remember) ls.set(LS.key, JSON.stringify({ provider, key })); else ls.del(LS.key);
  }
  function setRemember(remember) {
    if (!memKey) return;
    remembered = !!remember;
    if (remember) ls.set(LS.key, JSON.stringify({ provider: memProvider, key: memKey })); else ls.del(LS.key);
  }
  function forget() { if(hermes)ls.del('bengkel.hermesNotes'); memKey = null; memProvider = null; remembered = false; prefs.sendBrains = false; savePrefs(); ls.del(LS.key); }

  // Spend from the prices you typed in (US$ per million tokens). No price table is built in: prices change.
  function spend(u) {
    const a = parseFloat(prefs.priceIn), b = parseFloat(prefs.priceOut);
    if (!(a >= 0) || !(b >= 0) || prefs.priceIn === '' || prefs.priceOut === '') return null;
    return (u.input * a + u.output * b) / 1e6;
  }
  const fmtUsage = (u) => {
    const s = spend(u);
    return `${u.input.toLocaleString('en')} in / ${u.output.toLocaleString('en')} out tokens${s == null ? '' : ` · about $${s < 0.01 ? s.toFixed(4) : s.toFixed(2)}`}`;
  };

  // Structured business turns only. A failed local request must never be
  // replayed directly to a provider or retried with a different key.
  async function localTurn(system, text, notes, signal) {
    const errors = {
      busy:'A review is already running. Try again in a moment.',
      timeout:'Your AI took too long. Try a smaller request.',
      provider:'Check your provider key, model and connection.',
      memory:'Hermes could not safely load a note. Review the selected notes and try again.',
      input:'Check the selected context, model and key.'
    };
    let response, data;
    try {
      response = await fetch(location.origin+'/_bengkel/hermes', {
        method:'POST', redirect:'error', mode:'same-origin', credentials:'omit', referrerPolicy:'same-origin',
        headers:{'Content-Type':'application/json','X-Bengkel-Request':'hermes-v1'},
        cache:'no-store', signal,
        body:JSON.stringify({provider:memProvider,model:model(),key:memKey,system,text,notes})
      });
      data = await response.json();
    } catch (e) { if (e.name==='AbortError') throw e; }
    if (response?.ok && typeof data?.text==='string' && data.text && data.text.length<=32000) {
      return {text:data.text, model:model()};
    }
    const message = Object.hasOwn(errors,data?.error) ? errors[data.error] : 'Reopen the Bengkel launcher and try again.';
    throw Object.assign(Error(message),{name:'HermesError'});
  }

  // messages: [{ role: 'user'|'assistant', text }], system: string. → { text, usage:{input,output}, model }
  async function ask(system, messages, signal, business) {
    if (hermes && business && window.BKConnect?.plan) return window.BKConnect.ask(system,messages[0].text,signal);
    if (!memKey) throw new Error('Chat is off. Add an API key in Settings to turn it on.');
    if (hermes && business) return localTurn(system, messages[0].text, business.notes||[], signal);
    const prov = memProvider, p = PROVIDERS[prov], m = model();
    let res;
    const body = prov === 'anthropic'
      ? { model: m, max_tokens: 1500, system, messages: messages.map((x) => ({ role: x.role, content: x.text })) }
      : { model: m, [hermes?'max_completion_tokens':'max_tokens']: 1500, messages: [{ role: 'system', content: system }, ...messages.map((x) => ({ role: x.role, content: x.text }))] };
    const headers = prov === 'anthropic'
      ? { 'content-type': 'application/json', 'x-api-key': memKey, 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true' }
      : { 'content-type': 'application/json', authorization: `Bearer ${memKey}` };
    try { res = await fetch(p.url, { method: 'POST', headers, body: JSON.stringify(body), signal, credentials: 'omit', referrerPolicy: 'no-referrer', cache: 'no-store' }); }
    catch (e) { if (e.name === 'AbortError') throw e; throw new Error(`Could not reach ${p.host}. Check your connection (an extension or network filter may block it).`); }
    let data = null; try { data = await res.json(); } catch { /* not JSON */ }
    if (!res.ok) {
      // Provider error text can quote part of the key, so a rejected key gets a fixed message.
      if (res.status === 401 || res.status === 403) throw new Error(`${p.label} did not accept the key (HTTP ${res.status}). Check it in Settings.`);
      const msg = String(data?.error?.message || data?.message || '').replace(/\s+/g, ' ').slice(0, 300);
      throw new Error(`${p.label} said no (HTTP ${res.status})${msg ? `: ${msg.split(memKey).join('[key]')}` : '.'}`);
    }
    const text = prov === 'anthropic' ? (data?.content || []).filter((c) => c.type === 'text').map((c) => c.text).join('\n') : data?.choices?.[0]?.message?.content;
    if (!text) throw new Error(`${p.label} sent an empty answer.`);
    const u = data.usage || {};
    return { text: String(text), model: data.model || m, usage: { input: u.input_tokens ?? u.prompt_tokens ?? 0, output: u.output_tokens ?? u.completion_tokens ?? 0 } };
  }
  return { PROVIDERS, hermes, prefs, savePrefs, model, setKey, setRemember, forget, ask, fmtUsage, spend,
    get on() { return !!memKey; }, get remembered() { return remembered; }, get provider() { return active(); } };
})();
