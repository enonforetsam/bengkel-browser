'use strict';
// Secret scan for anything written into a brain. Brains are plain Markdown that people sync, share and
// feed to AI models, so tokens, keys, private-key blocks and passwords are redacted before every write.
// Deliberately broad: a false positive costs a "[redacted]" marker, a false negative leaks a credential.

const PATTERNS = [
  ['private key', /-----BEGIN [A-Z0-9 ]*PRIVATE KEY(?: BLOCK)?-----[\s\S]*?(?:-----END [A-Z0-9 ]*PRIVATE KEY(?: BLOCK)?-----|$)/g],
  ['Anthropic key', /\bsk-ant-[A-Za-z0-9_-]{16,}/g],
  ['OpenAI-style key', /\bsk-(?:proj-|live-|test-)?[A-Za-z0-9_-]{20,}/g],
  ['GitHub token', /\b(?:gh[pousr]_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,})/g],
  ['GitLab token', /\bglpat-[A-Za-z0-9_-]{20,}/g],
  ['Slack token', /\bxox[abposr]-[A-Za-z0-9-]{10,}/g],
  ['AWS access key', /\b(?:AKIA|ASIA)[A-Z0-9]{16}\b/g],
  ['Google API key', /\bAIza[0-9A-Za-z_-]{35}\b/g],
  ['Stripe key', /\b[rs]k_(?:live|test)_[A-Za-z0-9]{16,}/g],
  ['npm token', /\bnpm_[A-Za-z0-9]{30,}/g],
  ['Tailscale key', /\btskey-[A-Za-z0-9-]{20,}/g],
  ['JWT', /\beyJ[A-Za-z0-9_-]{8,}\.eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}/g],
  ['bearer token', /\b(Bearer)\s+[A-Za-z0-9._~+/=-]{16,}/gi],
  ['URL credentials', /\b([a-z][a-z0-9+.-]*:\/\/)[^\s:/@]+:[^\s@/]+@/gi],
  // key = value / key: value for names that mean "secret" (password, token, api key, ...)
  ['password or secret', /\b((?:[A-Za-z0-9_]*(?:password|passwd|passphrase|secret|token|api[_-]?key|access[_-]?key|private[_-]?key)[A-Za-z0-9_]*)\s*["']?\s*[:=]\s*)(["']?)([^\s"'`,;]{6,})\2/gi],
];

// Returns { text, found: [kind, ...] }. Keeps the label ("password: ", "Bearer ") so the note still reads.
function scrub(input) {
  let text = String(input ?? '');
  const found = [];
  for (const [kind, re] of PATTERNS) {
    text = text.replace(re, (...m) => {
      if (kind === 'password or secret') {
        const v = m[3];
        // Skip placeholders and plain words: real values are long, or mix in digits/symbols.
        if (/^(?:\[redacted|<|\$\{|\$[A-Z_]|\*+$|x+$|none$|null$|true$|false$|required$|optional$|redacted$)/i.test(v) || !(v.length >= 12 || /[0-9]/.test(v) && /[A-Za-z]/.test(v))) return m[0];
        found.push(kind);
        return `${m[1]}[redacted: ${kind}]`;
      }
      found.push(kind);
      if (kind === 'bearer token') return `${m[1]} [redacted: ${kind}]`;
      if (kind === 'URL credentials') return `${m[1]}[redacted: ${kind}]@`;
      return `[redacted: ${kind}]`;
    });
  }
  return { text, found };
}

// One short note to append when something was redacted.
const note = (found) => (found.length ? `(secret scan: redacted ${found.length} item${found.length > 1 ? 's' : ''}: ${[...new Set(found)].join(', ')})` : '');

module.exports = { scrub, note, PATTERNS };
