'use strict';
// Keep local services, accounts and server data out of this static build.
const fs = require('node:fs');
const path = require('node:path');
const dist = path.join(__dirname, 'dist');
require('../app/build.js');
fs.rmSync(dist, { recursive: true, force: true });
fs.mkdirSync(dist);
for (const file of ['index.html', '404.html', 'landing.css', 'emoji-theme.css', 'landing.js', 'sample.js', 'icon.svg']) {
  fs.copyFileSync(path.join(__dirname, file), path.join(dist, file));
}
fs.cpSync(path.join(__dirname, '../app/dist'), path.join(dist, 'app'), { recursive: true });

// The self-contained browser workshop needs no backend, credentials or server code.
fs.mkdirSync(path.join(dist, 'workshop'));
fs.copyFileSync(path.join(__dirname, '../docs/workshop-architecture.html'), path.join(dist, 'workshop/index.html'));
fs.mkdirSync(path.join(dist, 'hq'));
fs.copyFileSync(path.join(__dirname, '../docs/bengkel-hq.html'), path.join(dist, 'hq/index.html'));

// Keep the classic planner's boot script independent of workshop preferences.
for (const name of ['appearance.css','typography.css']) {
  fs.copyFileSync(path.join(__dirname, '../web', name), path.join(dist,'app',name));
}
fs.copyFileSync(path.join(__dirname,'../web/theme.js'), path.join(dist,'theme.js'));

const { createHash } = require('node:crypto');
// The self-contained picker and six homepage badges ship independently.
const emoji = path.join(__dirname, '../docs/emoji-packs/release');
fs.cpSync(path.join(emoji, 'marks'), path.join(dist, 'emojis'), {recursive:true});
fs.copyFileSync(path.join(emoji, 'Bengkel-Emojis.html'), path.join(dist, 'emojis/index.html'));
function pinBadges(source) {
  return source.replace(/\/emojis\/[a-z]+\.png/g, asset=>{
    const bytes = fs.readFileSync(path.join(dist,asset));
    return asset+'?v='+createHash('sha256').update(bytes).digest('hex').slice(0,12);
  });
}
const sample = path.join(dist, 'sample.js');
const art = path.join(dist, 'art');
fs.mkdirSync(art);
fs.copyFileSync(path.join(__dirname, 'art/workshop.png'), path.join(art, 'workshop.png'));
// Reuse the same illustrations as the workshop gallery, without its example data.
const packs = require('../docs/template-packs/art.json');
for (const name of ['student', 'entrepreneur', 'small']) {
  fs.writeFileSync(path.join(art, name + '.svg'), packs[name]);
}
// Include just the referenced illustrations and pin their bytes before hashing the script.
const illustrated = fs.readFileSync(sample, 'utf8').replace(/\/art\/[a-z]+\.svg/g, asset => {
  const bytes = fs.readFileSync(path.join(__dirname, asset));
  fs.writeFileSync(path.join(dist, asset), bytes);
  return asset+'?v='+createHash('sha256').update(bytes).digest('hex').slice(0, 12);
});
fs.writeFileSync(sample, pinBadges(illustrated));
// The two standalone galleries continue to work without external assets.
function withAppearance(html, emoji) {
  const theme = '<script src="/theme.js"></script>\n<link rel="stylesheet" href="/app/appearance.css">';
  return html.replace('<html lang="en">', '<html lang="en" data-default-theme="light">')
    .replace('<meta charset="utf-8">', '<meta charset="utf-8">\n'+theme)
    .replace('</head>', (emoji ? '<link rel="stylesheet" href="/emoji-theme.css">\n' : '')+'</head>');
}
require('./marketplace/build.cjs')(dist);
for (const page of ['marketplace/index.html', 'index.html', '404.html', 'app/index.html', 'hq/index.html', 'emojis/index.html']) {
  const target = path.join(dist, page);
  let html = fs.readFileSync(target, 'utf8');
  if (page==='hq/index.html'||page==='emojis/index.html') html=withAppearance(html,page==='emojis/index.html');
  const versioned = html.replace(/(src|href)="(\/?(?:app\/)?[\w.-]+\.(?:css|js))"/g, (_, attr, asset) => {
    const file = path.join(asset.startsWith('/') ? dist : path.dirname(target), asset);
    const hash = createHash('sha256').update(fs.readFileSync(file)).digest('hex').slice(0, 12);
    return attr + '="' + asset + '?v=' + hash + '"';
  });
  fs.writeFileSync(target, page==='index.html' ? pinBadges(versioned) : versioned);
}
