#!/usr/bin/env node

import readline from 'node:readline/promises';
import { stdin as input, stdout as output } from 'node:process';
import { makeArchive } from '../lib/make-single.js';
import { createUi } from '../lib/terminal-ui.js';

const ui = createUi();
const { c } = ui;

const args = process.argv.slice(2);
let postType = args.find((arg) => !arg.startsWith('-'));

// Support --name project or --name=project
const nameIndex = args.indexOf('--name');
if (nameIndex !== -1 && args[nameIndex + 1]) {
  postType = args[nameIndex + 1];
} else {
  const nameEqual = args.find((arg) => arg.startsWith('--name='));
  if (nameEqual) postType = nameEqual.split('=')[1];
}

// Only ask when someone is at the keyboard; otherwise fall through to the missing-name error.
if (!postType && process.stdin.isTTY) {
  const rl = readline.createInterface({ input, output });
  try {
    postType = (await rl.question(`  ${c.orange(ui.symbols.active)} Post type name: `)).trim();
  } catch {}
  rl.close();
}

if (!postType) {
  console.error(ui.errorBlock('Missing post type name.', `Example: ${ui.command('pnpm forgewp make:archive project')}`));
  process.exit(1);
}

try {
  console.log('');
  const result = await makeArchive(process.cwd(), { postType: postType.toLowerCase(), ui });
  if (!result.ok) {
    console.error(ui.errorBlock(result.message, ...(result.details || [])));
    process.exit(1);
  }
  console.log('');
} catch (err) {
  console.error(ui.errorBlock('make:archive failed', err.message));
  process.exit(1);
}
