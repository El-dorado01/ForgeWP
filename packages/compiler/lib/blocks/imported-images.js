import path from 'node:path';
import { readComponentSource } from '../hydration/is-interactive.js';
import { traverse, tryParseSource } from './ast-parser.js';
import { writeOutStaticLists } from './static-lists.js';

const IMAGE_FILE = /\.(?:png|jpe?g|webp|svg|gif|avif)$/i;

/** @type {{ themeRoot: string, packagedPath?: (srcPath: string) => string }|null} */
let project = null;

/**
 * Runs `task` while readBlockSource() knows the project, and (during an export) where each
 * imported file was packaged.
 *
 * @template T
 * @param {string} themeRoot
 * @param {((srcPath: string) => string)|undefined} packagedPath
 * @param {() => T} task
 * @returns {T}
 */
export function withImportedImages(themeRoot, packagedPath, task) {
  const previous = project;
  project = { themeRoot, packagedPath: packagedPath || (previous?.themeRoot === themeRoot ? previous.packagedPath : undefined) };
  try {
    return task();
  } finally {
    project = previous;
  }
}

/**
 * Source of a block, a component it uses, or a schema. Blocks are compiled from source, where
 * `import hero from '../assets/hero.jpg'` has no value, so each use of the import is written
 * as the image's path in the theme. A list that the file declares above the component has no
 * value there either, so writeOutStaticLists() writes its items out.
 * @param {string} filePath
 * @returns {string}
 */
export function readBlockSource(filePath) {
  const code = readComponentSource(filePath);
  return project ? writeOutStaticLists(inlineImportedImages(code, filePath, project)) : code;
}

export function inlineImportedImages(code, filePath, { themeRoot, packagedPath }) {
  if (!/\bfrom\s+['"][^'"]+\.(?:png|jpe?g|webp|svg|gif|avif)['"]/i.test(code)) return code;
  const ast = tryParseSource(code);
  if (!ast) return code;

  const edits = [];
  traverse(ast, {
    ImportDeclaration(importPath) {
      const { source, specifiers } = importPath.node;
      if (!IMAGE_FILE.test(source.value)) return;
      const local = specifiers.find((s) => s.type === 'ImportDefaultSpecifier')?.local.name;
      const srcPath = local && projectPath(source.value, filePath, themeRoot);
      if (!srcPath) return;
      const value = JSON.stringify(`/${packagedPath ? packagedPath(srcPath) : srcPath}`);
      for (const { node, parent } of importPath.scope.getBinding(local)?.referencePaths ?? []) {
        if (parent.type === 'ObjectProperty' && parent.shorthand) {
          edits.push([parent.start, parent.end, `${local}: ${value}`]);
        } else if (parent.type === 'MemberExpression' && parent.object === node && parent.property.name === 'src') {
          // Next.js imports an image as an object.
          edits.push([parent.start, parent.end, value]);
        } else if (node.type === 'Identifier') {
          edits.push([node.start, node.end, value]);
        }
      }
    },
  });

  return edits
    .sort((a, b) => b[0] - a[0])
    .reduce((text, [start, end, value]) => text.slice(0, start) + value + text.slice(end), code);
}

/** An imported file as its path in the project, with public/ files as they are served. */
function projectPath(specifier, filePath, themeRoot) {
  let file;
  if (specifier.startsWith('.')) file = path.resolve(path.dirname(filePath), specifier);
  else if (specifier.startsWith('@/')) file = path.join(themeRoot, 'src', specifier.slice(2));
  else if (specifier.startsWith('/')) file = path.join(themeRoot, 'public', specifier);
  else return null;
  const relative = path.relative(themeRoot, file).replace(/\\/g, '/').replace(/^public\//, '');
  return relative.startsWith('..') ? null : relative;
}
