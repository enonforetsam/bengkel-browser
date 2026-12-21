// Keep this factory self-contained. The offline workshop embeds it verbatim.
function makeKitValidator(cards, modules) {
  function check(ok, message) {
    if (!ok) throw new Error('Unsupported kit · ' + message);
  }
  function fields(item, keys, path) {
    check(item && typeof item === 'object' && !Array.isArray(item), path + ' must be an object');
    check(Object.keys(item).length === keys.length && keys.every(key => Object.hasOwn(item, key)),
      path + ' must contain exactly ' + keys.join(', '));
  }
  function text(value, limit, path, required = false) {
    check(typeof value === 'string' && value.length <= limit, path + ' must be text up to ' + limit + ' characters');
    if (required) check(value.trim(), path + ' cannot be blank');
  }
  return function checkedKit(raw) {
    fields(raw, ['format', 'name', 'panels', 'actions'], 'Kit');
    check(raw.format === 'bengkel.kit/1', 'Expected format bengkel.kit/1');
    text(raw.name, 48, 'name', true);
    check(Array.isArray(raw.panels) && raw.panels.length === 3, 'panels must have three arrays');
    const seen = new Set();
    for (const [index, lane] of raw.panels.entries()) {
      check(Array.isArray(lane), 'panels[' + index + '] must be an array');
      for (const [position, id] of lane.entries()) {
        const path = 'panels[' + index + '][' + position + ']';
        check(cards.has(id), path + ' must be a known widget ID');
        check(!seen.has(id), path + ' repeats a widget');
        seen.add(id);
        check(seen.size <= 100, 'Use up to 100 widgets');
      }
    }
    check(Array.isArray(raw.actions) && raw.actions.length <= 12, 'actions must be an array of up to 12 shortcuts');
    check(seen.size || raw.actions.length, 'Add a widget or shortcut');
    for (const [index, action] of raw.actions.entries()) {
      const path = 'actions[' + index + ']';
      fields(action, ['label', 'source', 'field', 'note'], path);
      text(action.label, 60, path + '.label', true);
      check(modules.has(action.source), path + '.source must be a known module ID');
      text(action.field, 70, path + '.field');
      text(action.note, 1600, path + '.note');
    }
    return structuredClone(raw);
  };
}

// Node export
module.exports = {makeKitValidator};
