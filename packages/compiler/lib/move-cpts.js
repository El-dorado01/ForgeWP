import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { traverse, tryParseSource } from './blocks/ast-parser.js';
import { misplacedPostTypeTemplates } from './post-types.js';
import { POST_TYPE_DIR } from './template-discovery.js';

const SOURCE_FILE = /\.(?:tsx?|jsx?|mjs)$/;
const stripExtension = (file) => file.replace(SOURCE_FILE, '');

function sourceFiles(dir) {
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    if (entry.name === 'node_modules') return [];
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return sourceFiles(full);
    return SOURCE_FILE.test(entry.name) ? [full] : [];
  });
}

/** String literals that hold a module path: import, export … from, import(), import.meta.glob(), new URL(…, import.meta.url). */
function modulePathLiterals(ast) {
  const literals = [];
  const add = (node) => {
    if (node?.type === 'StringLiteral') literals.push(node);
    else if (node?.type === 'ArrayExpression') node.elements.forEach(add);
  };
  const isImportMeta = (node, property) =>
    node?.type === 'MemberExpression' && node.object.type === 'MetaProperty' && node.property.name === property;
  traverse(ast, {
    'ImportDeclaration|ExportNamedDeclaration|ExportAllDeclaration|ImportExpression'({ node }) {
      add(node.source);
    },
    TSImportType({ node }) {
      add(node.argument || node.source);
    },
    CallExpression({ node }) {
      if (node.callee.type === 'Import' || isImportMeta(node.callee, 'glob')) add(node.arguments[0]);
    },
    NewExpression({ node }) {
      if (node.callee.name === 'URL' && isImportMeta(node.arguments[1], 'url')) add(node.arguments[0]);
    },
  });
  return literals;
}

/** Replaces module paths in `source`; `rewrite` returns the new path or null. */
function rewriteModulePaths(source, ast, rewrite) {
  return modulePathLiterals(ast)
    .map((node) => ({ node, next: rewrite(node.value) }))
    .filter(({ node, next }) => next !== null && next !== node.value)
    .sort((a, b) => b.node.start - a.node.start)
    .reduce(
      (code, { node, next }) => code.slice(0, node.start + 1) + next + code.slice(node.end - 1),
      source,
    );
}

function relativeModule(fromFile, target) {
  const relative = path.relative(path.dirname(fromFile), target).replaceAll('\\', '/');
  return relative.startsWith('.') ? relative : `./${relative}`;
}

/**
 * Moves single-<type> and archive-<type> files from src/app into
 * src/app/<POST_TYPE_DIR>, and updates their own imports and every import of
 * them in src/. A file whose name is taken in the folder stays where it is.
 * Everything is read and parsed first, so a file that can't be parsed stops the
 * move before anything changes.
 * @returns {{ moved: { from: string, to: string }[], skipped: string[], updated: string[] }}
 */
export function movePostTypeTemplates(themeRoot) {
  const srcDir = path.join(themeRoot, 'src');
  const abs = (file) => path.join(themeRoot, file);
  const rel = (file) => path.relative(themeRoot, file).replaceAll('\\', '/');

  const moves = new Map(); // old absolute path -> new absolute path
  const skipped = [];
  for (const { file } of misplacedPostTypeTemplates(themeRoot)) {
    const target = path.join(srcDir, 'app', POST_TYPE_DIR, path.basename(file));
    if (existsSync(target)) skipped.push(file);
    else moves.set(abs(file), target);
  }
  if (moves.size === 0) return { moved: [], skipped, updated: [] };

  // Imports usually leave the extension out.
  const newModulePath = new Map(moves);
  for (const [from, to] of moves) newModulePath.set(stripExtension(from), stripExtension(to));

  const writes = [];
  for (const file of sourceFiles(srcDir)) {
    const source = readFileSync(file, 'utf8');
    const isMoved = moves.has(file);
    if (!isMoved && !/(?:single|archive)-/.test(source)) continue;
    const ast = tryParseSource(source);
    if (!ast) throw new Error(`${rel(file)} has a syntax error, so its imports can't be updated. Nothing was moved.`);

    const destination = moves.get(file) || file;
    const next = rewriteModulePaths(source, ast, (value) => {
      if (value.startsWith('@/')) {
        const target = newModulePath.get(path.join(srcDir, value.slice(2)));
        return target ? `@/${path.relative(srcDir, target).replaceAll('\\', '/')}` : null;
      }
      if (!/^\.{1,2}(?:\/|$)/.test(value)) return null;
      const current = path.resolve(path.dirname(file), value);
      const target = newModulePath.get(current);
      if (!target && !isMoved) return null;
      return relativeModule(destination, target || current);
    });
    if (next !== source) writes.push({ file, next });
  }

  for (const { file, next } of writes) writeFileSync(file, next, 'utf8');
  mkdirSync(path.join(srcDir, 'app', POST_TYPE_DIR), { recursive: true });
  for (const [from, to] of moves) renameSync(from, to);

  return {
    moved: [...moves].map(([from, to]) => ({ from: rel(from), to: rel(to) })),
    skipped,
    updated: writes.filter(({ file }) => !moves.has(file)).map(({ file }) => rel(file)),
  };
}
