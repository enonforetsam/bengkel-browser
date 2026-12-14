// Bengkel theme boot: runs before the page paints (not deferred), so there is no flash of the wrong theme.
// Dark by default; follows the system's light/dark setting unless a theme was picked in Settings.
'use strict';
(() => {
  const KEY = 'bengkel.theme', root = document.documentElement;
  let pref = 'system';
  try { pref = localStorage.getItem(KEY) || 'system'; } catch { /* storage off: follow the system */ }
  const mq = window.matchMedia ? matchMedia('(prefers-color-scheme: light)') : null;
  const apply = () => { root.dataset.theme = pref === 'light' || pref === 'dark' ? pref : mq && mq.matches ? 'light' : 'dark'; };
  apply();
  mq?.addEventListener?.('change', () => { if (pref === 'system') apply(); });
  window.BengkelTheme = {
    get: () => pref,
    set: (v) => { pref = v === 'light' || v === 'dark' ? v : 'system'; try { if (pref === 'system') localStorage.removeItem(KEY); else localStorage.setItem(KEY, pref); } catch { /* not kept */ } apply(); },
  };
})();
