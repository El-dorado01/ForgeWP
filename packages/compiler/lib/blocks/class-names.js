import { createRequire } from 'node:module';
import path from 'node:path';
import { traverse, tryParseSource } from './ast-parser.js';

const HELPERS = ['cn', 'clsx', 'cx', 'classNames'];
const helperCall = new RegExp(`\\b(?:${HELPERS.join('|')})\\(`);

/** @type {Map<string, (classes: string) => string>} */
const merges = new Map();

/** The project's own Tailwind merge, which `cn` uses in React: in `text-sm text-lg` the last one wins. */
function mergeOf(themeRoot) {
  if (!merges.has(themeRoot)) {
    const require = createRequire(path.join(themeRoot, 'package.json'));
    let merge = (classes) => classes;
    try {
      merge = require('tailwind-merge').twMerge ?? merge;
    } catch {
      // Not installed: keep every class, as before.
    }
    merges.set(themeRoot, merge);
  }
  return merges.get(themeRoot);
}

/** The text of an argument that is known now, or null. */
function staticClasses(node) {
  while (node.type === 'ParenthesizedExpression') node = node.expression;
  if (node.type === 'StringLiteral') return node.value;
  if (node.type === 'NullLiteral' || node.type === 'BooleanLiteral') return '';
  if (node.type === 'Identifier' && node.name === 'undefined') return '';
  return null;
}

/**
 * Writes `cn('text-sm', 'text-lg')` as the class names it gives in React. Blocks are compiled from
 * markup, where `cn` isn't there to call. A call with a value from WordPress stays as it is.
 *
 * @param {string} jsx
 * @param {string} themeRoot
 */
export function writeOutStaticClassNames(jsx, themeRoot) {
  const ast = helperCall.test(jsx) ? tryParseSource(`(${jsx})`) : null;
  if (!ast) return jsx;
  const edits = [];
  traverse(ast, {
    CallExpression(callPath) {
      const { callee, arguments: args, start, end } = callPath.node;
      if (callee.type !== 'Identifier' || !HELPERS.includes(callee.name)) return;
      const parts = args.map(staticClasses);
      if (parts.includes(null)) return;
      const classes = parts.filter(Boolean).join(' ').replace(/\s+/g, ' ').trim();
      edits.push([start - 1, end - 1, JSON.stringify(callee.name === 'cn' ? mergeOf(themeRoot)(classes) : classes)]);
      callPath.skip();
    },
  });
  return edits
    .sort((a, b) => b[0] - a[0])
    .reduce((out, [start, end, text]) => out.slice(0, start) + text + out.slice(end), jsx);
}

/** `cn` for the block editor, where calls with a value from WordPress run. */
export function classNameHelpersFor(code) {
  return HELPERS.filter((name) => new RegExp(`\\b${name}\\(`).test(code) && !new RegExp(`\\b(?:var|const|let|function)\\s+${name}\\b`).test(code)).map(
    (name) =>
      `var ${name} = function() { var out = []; (function add(list) { list.forEach(function(item) { if (!item || item === true) return; if (Array.isArray(item)) add(item); else if (typeof item === 'object') Object.keys(item).forEach(function(key) { if (item[key]) out.push(key); }); else out.push(item); }); })([].slice.call(arguments)); return out.join(' '); };`,
  );
}
