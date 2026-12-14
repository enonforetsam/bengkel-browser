'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const B = require('../src/lib/brain');
const Z = require('../src/lib/zip');
const secrets = require('../../src/core/secrets');

const memIo = () => { const m = new Map(); return { m, list: () => [...m.keys()], get: (p) => m.get(p), async put(p, t) { m.set(p, t); }, async del(pre) { for (const k of [...m.keys()]) if (k.startsWith(pre)) m.delete(k); } }; };
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'bk-browser-'));

test('writes readable Markdown and redacts credentials before saving decisions', async () => {
  const io = memIo(), br = B.create(io, secrets.scrub);
  const p = { id: 'my-app', name: 'My App' };
  const at = '2026-11-06T14:05:00.000Z';
  assert.deepEqual(await br.ensure(p, ''), ['context', 'decisions', 'log']);
  await br.appendLog(p, { at, task: 'demo', event: 'built', text: 'Fixed the parser' });
  assert.equal(br.readContext(p).log, '- 2026-11-06 14:05 UTC | demo | built | Fixed the parser');
  const fake = 'ghp_' + 'x'.repeat(36);
  const found = await br.appendDecisions(p, { at, items: ['Dates are UTC', 'token: ' + fake], source: 'you' });
  assert.ok(found.length);
  const saved = io.get('my-app/decisions.md');
  assert.match(saved, /Dates are UTC/);
  assert.match(saved, /redacted/);
  assert.ok(!saved.includes(fake));
  await io.put('my-app/context.md', '# My App\n\nmine\n');
  assert.deepEqual(await br.ensure(p, ''), []);
  assert.equal(br.readContext(p).context, '# My App\n\nmine');
});

test('the note graph resolves aliases and rejects paths outside the project', async () => {
  const io = memIo(), br = B.create(io, secrets.scrub);
  const a = { id: 'alpha', name: 'Alpha' };
  await br.ensure(a, '## Basics\n\n- x\n');
  for (let i = 0; i < 40; i++) await br.appendLog(a, { at: '2026-11-06T14:00:00Z', event: 'created', text: 'line ' + i });
  assert.equal(br.readContext(a).log.split('\n').length, 30);
  await io.put('alpha/plan.md', 'See [[context]], [[decisions|the decisions]] and [[beta/brief#top]].\n');
  await io.put('alpha/sub/deep.md', 'Back to [[plan]]\n');
  await io.put('alpha/sub/deeper/nested/too-deep.md', 'ignored');
  const graph = br.graph(a);
  assert.equal(graph.nodes.length, 5);
  assert.deepEqual(graph.edges.map(e => e.to).sort(), ['n:alpha/context.md', 'n:alpha/decisions.md', 'n:alpha/plan.md', 'x:beta/brief']);
  assert.match(br.readNote(a, 'alpha/plan.md').text, /decisions/);
  for (const bad of ['beta/context.md', 'alpha/../beta/context.md', 'alpha/.bengkel-bench.json']) {
    assert.throws(() => br.readNote(a, bad));
    await assert.rejects(br.writeNote(a, bad, 'x'));
  }
  await assert.rejects(br.writeNote(a, 'alpha/.hidden.md', 'x'));
  await assert.rejects(br.writeNote(a, 'alpha/x.txt', 'x'));
});

test('an oversized edit leaves the saved note intact', async () => {
  const io = memIo(), br = B.create(io, secrets.scrub), p = { id: 'alpha', name: 'Alpha' };
  await br.writeNote(p, 'alpha/plan.md', 'Original');
  await assert.rejects(br.writeNote(p, 'alpha/plan.md', 'x'.repeat(200001)), /200,000/);
  assert.equal(io.get('alpha/plan.md'), 'Original');
});

test('extracts deduplicated wiki links and Markdown front matter references', () => {
  const md = '---\nup: x.md\nsources: [a.md, https://example.org/z.md, b.md]\n---\n[[a]] [[a|b]] [[a#h]] [[ spaced ]] [[broken';
  assert.deepEqual(B.linksIn(md), ['a', 'spaced', 'x.md', 'a.md', 'b.md']);
});

test('timestamps are UTC and project slugs are bounded', () => {
  assert.equal(B.stamp('2026-11-06T23:59:00Z'), '2026-11-06 23:59 UTC');
  assert.equal(B.slug('My App!'), 'my-app');
  assert.equal(B.slug('a'.repeat(100)), 'a'.repeat(40));
  assert.equal(B.slug('---'), '');
});

test('zip: round trip, valid structure, and unsafe archives are refused', async () => {
  const entries = [{ path: 'alpha/context.md', text: '# Alpha: context\nhéllo ✓\n' }, { path: 'alpha/.bengkel-bench.json', text: '{"a":1}' }, { path: 'alpha/notes/n.md', text: 'x'.repeat(5000) }];
  const bytes = Z.makeZip(entries);
  assert.deepEqual(await Z.readZip(bytes), entries);
  // Python's zipfile (CRC and structure check), when available.
  const f = path.join(tmp(), 'x.zip'); fs.writeFileSync(f, bytes);
  const { spawnSync } = require('node:child_process');
  const py = spawnSync('python3', ['-I', '-c', 'import sys,zipfile;z=zipfile.ZipFile(sys.argv[1]);assert z.testzip() is None;print(",".join(sorted(z.namelist())))', f], { encoding: 'utf8' });
  if (py.status === 0) assert.equal(py.stdout.trim(), entries.map((e) => e.path).sort().join(','));
  for (const bad of ['../evil.md', '/abs.md', 'a/../../b.md', 'C:/x.md', 'a\\b.md']) await assert.rejects(Z.readZip(Z.makeZip([{ path: bad, text: 'x' }])), /unsafe path/, bad);
  await assert.rejects(Z.readZip(new Uint8Array([1, 2, 3, 4])), /not a zip/);
  // other file types are skipped, not extracted
  assert.deepEqual((await Z.readZip(Z.makeZip([{ path: 'a/x.exe', text: 'x' }, { path: 'a/y.md', text: 'y' }]))).map((e) => e.path), ['a/y.md']);
  // a deflate-compressed entry (what most zip tools write) is read too
  const deflated = spawnSync('python3', ['-I', '-c', 'import sys,zipfile;z=zipfile.ZipFile(sys.argv[1],"w",zipfile.ZIP_DEFLATED);z.writestr("b/context.md","# B: context\\n"*200);z.close()', path.join(path.dirname(f), 'd.zip')]);
  if (deflated.status === 0) { const r = await Z.readZip(new Uint8Array(fs.readFileSync(path.join(path.dirname(f), 'd.zip')))); assert.equal(r[0].path, 'b/context.md'); assert.ok(r[0].text.startsWith('# B: context')); }
});
