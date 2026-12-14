#!/usr/bin/env node
'use strict';
// Builds the static site for bengkel.io/app into app/dist/ (no dependencies, relative paths, so it can be
// served from any folder). The shared UI (web/app.css, map.js, boot.js, icon.svg, fonts/) is copied as is.
//   node app/build.js
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const dist = path.join(__dirname, 'dist');
fs.rmSync(dist, { recursive: true, force: true });
fs.mkdirSync(dist, { recursive: true });
const copy = (from, to) => fs.copyFileSync(from, path.join(dist, to));
for (const f of ['app.css', 'map.js', 'boot.js', 'icon.svg']) copy(path.join(root, 'web', f), f);
// The homepage and workshop share the same locally served, two-ink venue print.
copy(path.join(root, 'site', 'art', 'bookshop.svg'), 'bookshop.svg');
// Fonts (SIL OFL 1.1) with their licence files, as served self-hosted.
fs.mkdirSync(path.join(dist, 'fonts'));
for (const f of fs.readdirSync(path.join(root, 'web', 'fonts'))) copy(path.join(root, 'web', 'fonts', f), path.join('fonts', f));
for (const f of ['browser.css', 'shell.js', 'index.html', 'icons.js', 'workspace.js', 'workspace.css', 'ideas.js', 'ideas.css', 'assistant.js', 'assistant.css', 'notes.js', 'notes.css', 'planner.js', 'share.js', 'extras.js', 'planner.css', 'share.css', 'extras.css', 'research.js', 'research.css', 'studio.js', 'studio.css', 'live.js', 'live.css', 'finish.js', 'finish.css']) copy(path.join(__dirname, 'src', f), f);
for (const f of ['brain.js', 'zip.js', 'store.js', 'chat.js']) copy(path.join(__dirname, 'src', 'lib', f), f);
fs.cpSync(path.join(__dirname,'vendor','research'), path.join(dist,'research'), {recursive:true});
// The secret scan is the self-hosted one, wrapped for the browser (one list of patterns, not two).
const sec = fs.readFileSync(path.join(root, 'src', 'core', 'secrets.js'), 'utf8');
fs.writeFileSync(path.join(dist, 'secrets.js'), `'use strict';\n// Generated from src/core/secrets.js by app/build.js. Do not edit.\nwindow.BKSecrets = (() => {\n  const module = { exports: {} };\n${sec}\n  return module.exports;\n})();\n`);
const files = fs.readdirSync(dist, { recursive: true }).filter((f) => fs.statSync(path.join(dist, f)).isFile()).sort();
console.log(`app/dist: ${files.length} files, ${files.reduce((n, f) => n + fs.statSync(path.join(dist, f)).size, 0)} bytes\n  ${files.join(', ')}`);
