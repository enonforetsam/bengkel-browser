'use strict';
const fs = require('node:fs');
const path = require('node:path');
const sdk = path.join(__dirname, '../../tools/workshop-kits');
const catalogue = require(path.join(sdk, 'catalogue.json'));
const {check} = require(path.join(sdk, 'validate.cjs')).catalogueFor(catalogue);
const art = require('../../docs/template-packs/art.json');
const starters = require('./starters.json');
for (const {kit,cover} of starters) {
  check(kit);
  if (!art[cover]) throw Error('Unknown starter cover');
}
module.exports = function buildMarket(dist) {
  const dir = path.join(dist,'marketplace');
  fs.mkdirSync(dir,{recursive:true});
  for(const file of ['index.html','market.js','market.css','editor.js']){
    fs.copyFileSync(path.join(__dirname,file),path.join(dir,file));
  }
  for(const [name,svg] of Object.entries(art)){
    fs.writeFileSync(path.join(dir, name+'.svg'),svg);
  }
  const factory = fs.readFileSync(path.join(sdk,'validator.cjs'),'utf8').split('// Node export')[0];
  fs.writeFileSync(path.join(dir,'kits.js'),factory+
    `\nconst kitCatalogue = ${JSON.stringify(catalogue)};\nconst starters = ${JSON.stringify(starters)};\n`);
};
