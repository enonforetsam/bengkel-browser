'use strict';

const fs = require('node:fs');
const path = require('node:path');
const {parseArgs} = require('node:util');
const {makeKitValidator} = require('./validator.cjs');

function readJSON(file) {
  const stat = fs.statSync(file);
  if (!stat.isFile() || stat.size > 16 * 1024 * 1024) {
    throw new Error('Choose a JSON file up to 16 MiB');
  }
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (error) {
    if (error instanceof SyntaxError) throw new Error('Invalid JSON');
    throw error;
  }
}

function catalogueFor(data) {
  const validID = id => typeof id === 'string' && /^[a-z0-9-]+$/.test(id);
  const invalid = () => { throw new Error('Expected a Bengkel kit catalogue'); };
  if (!Array.isArray(data?.modules) || !data.modules.every(validID) || !Array.isArray(data.widgets)) invalid();
  const modules = new Set(data.modules);
  const cards = new Map();
  for (const item of data.widgets) {
    if (!validID(item?.key) || cards.has(item.key) || typeof item.title !== 'string' ||
        !Array.isArray(item.sources) || !item.sources.every(id => modules.has(id))) invalid();
    cards.set(item.key, item);
  }
  return {modules, cards, check: makeKitValidator(cards, modules)};
}

function run() {
  const {values, positionals: files} = parseArgs({
    allowPositionals: true,
    options: {
      catalogue: {type: 'string'},
      list: {type: 'boolean'},
      help: {type: 'boolean', short: 'h'},
    },
  });
  if (values.help || (!values.list && !files.length)) {
    console.log('node validate.cjs [--catalogue Bengkel-SDK.json] [--list] [kit.json ...]');
    return values.help ? 0 : 1;
  }
  const catalogue = readJSON(values.catalogue || path.join(__dirname, 'catalogue.json'));
  const {modules, cards, check} = catalogueFor(catalogue);
  if (values.list) {
    console.log('Widget ID\tTitle\tRequired modules');
    for (const card of cards.values()) console.log([card.key, JSON.stringify(card.title), card.sources.join(', ')].join('\t'));
    console.log('Module IDs\n' + [...modules].join(', '));
  }
  let failures = 0;
  for (const file of files) {
    try {
      const kit = check(readJSON(file));
      const widgets = kit.panels.flat();
      const sources = new Set([...widgets.flatMap(id => cards.get(id).sources), ...kit.actions.map(a => a.source)]);
      console.log('OK', JSON.stringify(file), '·', widgets.length, 'widgets ·', kit.actions.length, 'shortcuts');
      if (sources.size) console.log('  Requires', [...sources].join(', '));
    } catch (error) {
      failures++;
      console.error('Rejected', JSON.stringify(file), '·', error.message);
    }
  }
  return failures ? 1 : 0;
}

if (require.main === module) {
  try {
    process.exitCode = run();
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
module.exports = {catalogueFor};
