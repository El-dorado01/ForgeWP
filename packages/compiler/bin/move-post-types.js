#!/usr/bin/env node

import { loadConfig } from '../lib/load-config.js';
import { movePostTypeTemplates } from '../lib/move-post-types.js';
import { POST_TYPE_DIR } from '../lib/template-discovery.js';
import { createUi } from '../lib/terminal-ui.js';

const ui = createUi();
const projectRoot = process.cwd();

console.log(ui.header('move:post-types', `single and archive templates into src/app/${POST_TYPE_DIR}`));

try {
  let config = {};
  try {
    config = await loadConfig(projectRoot);
  } catch {
    // Use defaults, like the other commands.
  }
  if ((config.frameworkAdapter || 'react') !== 'react') {
    console.log(`${ui.info('Nothing to move', `the ${config.frameworkAdapter} adapter keeps each post type in its own route folder`)}\n`);
    process.exit(0);
  }

  const { moved, skipped, updated } = movePostTypeTemplates(projectRoot);
  for (const { from, to } of moved) console.log(ui.done(`Moved ${from}`, to));
  for (const file of updated) console.log(ui.done('Updated imports', file));
  for (const file of skipped) {
    console.log(ui.warn(`Left ${file} in place`, `src/app/${POST_TYPE_DIR} already has a file with that name`));
  }
  if (moved.length === 0 && skipped.length === 0) console.log(ui.info('Nothing to move', 'every template is in its place'));
  console.log('');
} catch (err) {
  console.error(ui.errorBlock('move:post-types failed', err.message));
  process.exit(1);
}
