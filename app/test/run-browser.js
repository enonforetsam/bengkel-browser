'use strict';
const { spawnSync } = require('node:child_process');
const path = require('node:path');
const checks = [
  'workspace-data', 'sample-check', 'ideas-check', 'canvas-tools-check', 'browser-check',
  'planner-check', 'assistant-check', 'notes-check', 'share-check',
  'brief-check', 'finish-check', 'studio-check', 'research-check', 'live-check',
];
for (const name of checks) {
  console.log('Running', name);
  const child = spawnSync(process.execPath, [path.join(__dirname, name + '.js')], { stdio: 'inherit' });
  if (child.error) throw child.error;
  if (child.status !== 0) process.exit(child.status || 1);
}
