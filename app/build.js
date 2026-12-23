#!/usr/bin/env node
'use strict';
// Builds the static site for bengkel.io/app into app/dist/ (no dependencies, relative paths, so it can be
// served from any folder). The shared UI (web/typography.css, app.css, map.js, boot.js, fonts/) is copied as is.
//   node app/build.js
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const dist = path.join(__dirname, 'dist');
fs.rmSync(dist, { recursive: true, force: true });
fs.mkdirSync(dist, { recursive: true });
const copy = (from, to) => fs.copyFileSync(from, path.join(dist, to));
for (const f of ['typography.css', 'appearance.css', 'app.css', 'map.js', 'boot.js', 'icon.svg']) copy(path.join(root, 'web', f), f);
copy(path.join(root,'site','art','sign.svg'),'sign.svg');
for (const file of ['home.css','panes.css','home.js','desk.svg','kopi.svg']) copy(path.join(__dirname,'src',file),file);
// The homepage and workshop share the same locally served, two-ink venue print.
copy(path.join(root, 'site', 'art', 'bookshop.svg'), 'bookshop.svg');
// Fonts (SIL OFL 1.1) with their licence files, as served self-hosted.
fs.mkdirSync(path.join(dist, 'fonts'));
for (const f of fs.readdirSync(path.join(root, 'web', 'fonts'))) copy(path.join(root, 'web', 'fonts', f), path.join('fonts', f));
for (const f of ['browser.css', 'shell.js', 'index.html', 'icons.js', 'connected.js', 'graph.js', 'layout-worker.js', 'layout.wasm', 'connected.css', 'wiki.js', 'board.js', 'board.css', 'workspace.js', 'workspace.css', 'ideas.js', 'ideas.css', 'assistant.js', 'assistant.css', 'notes.js', 'notes.css', 'planner.js', 'share.js', 'extras.js', 'planner.css', 'share.css', 'extras.css', 'research.js', 'research.css', 'studio.js', 'studio.css', 'live.js', 'live.css', 'reply.js', 'file-check.js', 'submission.js', 'submission.css', 'finish.js', 'finish.css']) copy(path.join(__dirname, 'src', f), f);
for (const f of ['brain.js', 'zip.js', 'store.js', 'chat.js']) copy(path.join(__dirname, 'src', 'lib', f), f);
// A downloaded case study has no server. Package its fonts and licences for
// the export step without loading a second copy of the fonts in the workshop.
const fonts = fs.readFileSync(path.join(dist, 'typography.css'), 'utf8')
  .replace(/@font-face\{[^}]*jetbrains-mono[^}]*\}/g, '')
  .replace(/url\("fonts\/([\w-]+)-latin-wght-normal\.woff2"\)/g, (_, family) => {
    const file = path.join(dist, 'fonts', family + '-latin-wght-normal.woff2');
    const licence = fs.readFileSync(path.join(dist, 'fonts', 'OFL-' + family + '.txt'), 'utf8');
    return '/* ' + licence + ' */ url("data:font/woff2;base64,' + fs.readFileSync(file).toString('base64') + '")';
  });
fs.writeFileSync(path.join(dist, 'case-study-fonts.css'), fonts);

const studio = path.join(dist, 'studio.css');
const mark = fs.readFileSync(path.join(dist, 'icon.svg')).toString('base64');
fs.writeFileSync(studio, fs.readFileSync(studio, 'utf8').replace('url("icon.svg")', 'url("data:image/svg+xml;base64,' + mark + '")'));
fs.cpSync(path.join(__dirname,'vendor','research'), path.join(dist,'research'), {recursive:true});
for (const f of ['agent-review.js','memory-rules.js','memory-core.js','memory-ai.js','memory.js','memory.css','interview.js','interview-local.js','interview-ai.js','interview.css','business.js','business.css','business-local.js','business-plan.js','workbench.js','workbench.css','bench-edit.js','bench-edit.css','bench-crm.js','bench-crm.css','bench-ai.js','bench-ai.css','links.js','passages.js','passages.css','frames.js','frames.css','inbox.js','impact.js','impact.css'])
  copy(path.join(__dirname,'src',f),f);
// The secret scan is the self-hosted one, wrapped for the browser (one list of patterns, not two).
const sec = fs.readFileSync(path.join(root, 'src', 'core', 'secrets.js'), 'utf8');
fs.writeFileSync(path.join(dist, 'secrets.js'), `'use strict';\n// Generated from src/core/secrets.js by app/build.js. Do not edit.\nwindow.BKSecrets = (() => {\n  const module = { exports: {} };\n${sec}\n  return module.exports;\n})();\n`);
const files = fs.readdirSync(dist, { recursive: true }).filter((f) => fs.statSync(path.join(dist, f)).isFile()).sort();
// Generate a matching app shell per release, including the worker and Wasm
// layout. Optional OCR models and user content never enter the offline cache.
function buildOffline(folder){
  const shell = files.map(f=>f.split(path.sep).join('/')).filter(f=>!f.startsWith('research/')&&!f.endsWith('.txt')&&f!=='offline.js');
  const digest = require('node:crypto').createHash('sha256');
  for(const f of shell)digest.update(f).update(fs.readFileSync(path.join(folder,f)));
  const html=fs.readFileSync(path.join(folder,'index.html'),'utf8');
  const refs=new Map(Array.from(html.matchAll(/(?:src|href)="([\w.-]+\.(?:css|js))(\?v=[a-f0-9]+)"/g),m=>[m[1],m[1]+m[2]]));
  const assets=shell.map(f=>f==='index.html'?'./':refs.get(f)||f);
  const sw = fs.readFileSync(path.join(__dirname,'src','offline.js'),'utf8');
  fs.writeFileSync(path.join(folder,'offline.js'), 'const assets='+JSON.stringify(assets)+', version="'+digest.update(sw).digest('hex').slice(0,20)+'";\n'+sw);
}
buildOffline(dist);
module.exports={buildOffline};
files.push('offline.js');
console.log(`app/dist: ${files.length} files, ${files.reduce((n, f) => n + fs.statSync(path.join(dist, f)).size, 0)} bytes\n  ${files.join(', ')}`);
