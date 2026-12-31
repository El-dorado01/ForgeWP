import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { closestMatch } from './closest-match.js';
import { loadMockData } from './functions/seed-mock-data.js';
import { discoverNextDynamicHierarchy } from './next-dynamic-routes.js';
import { POST_TYPE_DIR, resolvePageTemplateIntent } from './template-discovery.js';

/** cms/*.json files that hold something other than posts. */
const NON_POST_JSON = new Set([
  'menus.json',
  'users.json',
  'roles.json',
  'sessions.json',
  'translations.json',
  'mock-data.json',
]);
/** mock-data keys that never become a custom post type. */
const BUILT_IN_KEYS = new Set(['posts', 'pages', 'post', 'page', 'menus', 'attachment']);
/** Post types WordPress registers itself. */
export const BUILT_IN_POST_TYPES = ['post', 'page', 'attachment'];

/**
 * Everything the export reads custom post types from: cms/mock-data, other
 * cms/*.json files, and `postTypes` in wp.config (declared types without
 * sample posts get an empty list).
 * @returns {Record<string, any>}
 */
export function loadPostTypeSources(themeRoot, config = {}) {
  let sources = { ...loadMockData(themeRoot) };
  const cmsDir = path.join(themeRoot, 'cms');
  if (existsSync(cmsDir)) {
    for (const file of readdirSync(cmsDir)) {
      if (!file.endsWith('.json') || NON_POST_JSON.has(file)) continue;
      try {
        const content = JSON.parse(readFileSync(path.join(cmsDir, file), 'utf8'));
        if (content && typeof content === 'object' && !Array.isArray(content)) {
          sources = { ...sources, ...content };
        }
      } catch {}
    }
  }
  if (config?.postTypes && typeof config.postTypes === 'object') {
    for (const postType of Object.keys(config.postTypes)) {
      if (!sources[postType]) sources[postType] = [];
    }
  }
  return sources;
}

/** Keys of `sources` that the export registers as custom post types. */
export function customPostTypeKeys(sources) {
  return Object.keys(sources).filter((key) => !BUILT_IN_KEYS.has(key) && !key.startsWith('_'));
}

/** Post types the project's own PHP (src/server/plugin) registers. */
function companionPostTypes(themeRoot) {
  const pluginDir = path.join(themeRoot, 'src', 'server', 'plugin');
  if (!existsSync(pluginDir)) return [];
  const found = [];
  for (const file of readdirSync(pluginDir, { recursive: true })) {
    if (!file.endsWith('.php') || /(^|[\\/])(vendor|node_modules)[\\/]/.test(file)) continue;
    const php = readFileSync(path.join(pluginDir, file), 'utf8');
    for (const match of php.matchAll(/\bregister_post_type\s*\(\s*['"]([a-z0-9_-]+)['"]/g)) found.push(match[1]);
  }
  return found;
}

function usesWooCommerce(themeRoot) {
  try {
    const pkg = JSON.parse(readFileSync(path.join(themeRoot, 'package.json'), 'utf8'));
    return Boolean(pkg.dependencies?.['@forgewp/woocommerce'] || pkg.devDependencies?.['@forgewp/woocommerce']);
  } catch {
    return false;
  }
}

/** Every custom post type this project defines or has code for. */
export function projectPostTypes(themeRoot, config = {}) {
  return [
    ...new Set([
      ...customPostTypeKeys(loadPostTypeSources(themeRoot, config)),
      ...companionPostTypes(themeRoot),
      ...(usesWooCommerce(themeRoot) ? ['product'] : []),
    ]),
  ];
}

/** The post type a src/app/pages file is the single template of, or null. */
function pagesSinglePostType(name, source) {
  const pageConfig = /export\s+const\s+pageConfig\b[^=]*=\s*\{([\s\S]*?)\}/.exec(source)?.[1] || '';
  const postType = /\bpostType\s*:\s*['"]([^'"]+)['"]/.exec(pageConfig)?.[1];
  const exportTemplate = !/\bexportTemplate\s*:\s*false\b/.test(pageConfig);
  try {
    const intent = resolvePageTemplateIntent(name, { postType, exportTemplate });
    return intent.kind === 'single' ? intent.singleSlug : null;
  } catch {
    return null; // The export itself reports an invalid post type key.
  }
}

/**
 * React/Vite: single-<type> and archive-<type> files in src/app/cpts or
 * directly in src/app, plus src/app/pages files that export as a single template (SingleProject.tsx, pageConfig.postType).
 * @returns {{ file: string, kind: 'single' | 'archive', postType: string }[]}
 */
export function reactPostTypeTemplates(themeRoot) {
  const list = (dir) => (existsSync(dir) ? readdirSync(dir).filter((name) => /\.(?:tsx|jsx)$/.test(name)).sort() : []);
  const pagesDir = path.join(themeRoot, 'src', 'app', 'pages');
  const inFolder = (rel) =>
    list(path.join(themeRoot, rel))
      .map((name) => /^(single|archive)-(.+)\.(?:tsx|jsx)$/.exec(name))
      .filter(Boolean)
      .map(([name, kind, postType]) => ({ file: `${rel}/${name}`, kind, postType }));
  return [
    ...inFolder(`src/app/${POST_TYPE_DIR}`),
    ...inFolder('src/app'),
    ...list(pagesDir)
      .map((name) => ({
        file: `src/app/pages/${name}`,
        kind: 'single',
        postType: pagesSinglePostType(name, readFileSync(path.join(pagesDir, name), 'utf8')),
      }))
      .filter(({ postType }) => postType),
  ];
}

/** Next.js: <base>/[slug]/page and <base>/page routes, by the post type they export for. */
function nextPostTypeTemplates(themeRoot, config) {
  const { singleRoutes, archiveRoutes } = discoverNextDynamicHierarchy(themeRoot, { postTypes: config.postTypes || {} });
  return [
    ...singleRoutes.map(({ file, postType }) => ({ file, kind: 'single', postType })),
    ...archiveRoutes.map(({ file, postType }) => ({ file, kind: 'archive', postType })),
  ];
}

/**
 * Single and archive templates whose post type the project does not define.
 * WordPress never loads them unless a plugin registers the type.
 * @returns {{ file: string, postType: string, suggestion: string | null }[]}
 */
export function findUnmatchedPostTypeTemplates(themeRoot, config = {}) {
  const isNext = config.frameworkAdapter === 'nextjs';
  const templates = isNext ? nextPostTypeTemplates(themeRoot, config) : reactPostTypeTemplates(themeRoot);
  if (templates.length === 0) return [];

  const custom = projectPostTypes(themeRoot, config);
  const known = [...BUILT_IN_POST_TYPES, ...custom];
  return templates
    .filter(({ kind, postType }) =>
      !known.some((type) =>
        postType === type ||
        // single-<type>-<slug> is WordPress's template for one specific post.
        (!isNext && kind === 'single' && postType.startsWith(`${type}-`)),
      ),
    )
    .map(({ file, postType }) => ({ file, postType, suggestion: closestMatch(postType, custom) }));
}

/** React/Vite: post type templates directly in src/app instead of their own folder. */
export function misplacedPostTypeTemplates(themeRoot) {
  return reactPostTypeTemplates(themeRoot).filter(({ file }) => path.posix.dirname(file) === 'src/app');
}

/**
 * React/Vite: files named after a WordPress template that the export never uses.
 * - `taxonomies`: taxonomy files in src/app/cpts. They only work directly in src/app.
 * - `postTerms`: category and tag files. Post categories and tags use archive.tsx,
 *   and WordPress never loads a taxonomy template for them.
 * @returns {{ taxonomies: string[], postTerms: string[] }}
 */
export function ignoredTermTemplates(themeRoot) {
  const folder = `src/app/${POST_TYPE_DIR}`;
  const files = ['src/app', folder].flatMap((rel) => {
    const dir = path.join(themeRoot, rel);
    return existsSync(dir) ? readdirSync(dir).sort().map((name) => `${rel}/${name}`) : [];
  });
  const isPostTerm = (file) => /\/(?:category|tag|taxonomy-(?:category|post_tag))(?:-[^/]+)?\.[jt]sx$/.test(file);
  return {
    taxonomies: files.filter(
      (file) => file.startsWith(`${folder}/`) && /\/taxonomy(?:-[^/]+)?\.[jt]sx$/.test(file) && !isPostTerm(file),
    ),
    postTerms: files.filter(isPostTerm),
  };
}

const count = (n, noun) => `${n} ${noun}${n === 1 ? '' : 's'}`;

/**
 * Problems with single and archive templates, in the warning shape used by
 * export-theme.js. doctor prints the same list.
 * @returns {{ code: string, message: string, details: string[] }[]}
 */
export function postTypeTemplateWarnings(themeRoot, config = {}) {
  const isNext = config.frameworkAdapter === 'nextjs';
  const warnings = [];

  const unmatched = findUnmatchedPostTypeTemplates(themeRoot, config);
  if (unmatched.length > 0) {
    warnings.push({
      code: 'unmatched-post-type-template',
      message: `${count(unmatched.length, 'template')} without a matching post type. WordPress will not use ${unmatched.length === 1 ? 'it' : 'them'}.`,
      details: [
        ...unmatched.map(
          ({ file, postType, suggestion }) =>
            `${file}: there is no "${postType}" post type.${suggestion ? ` Did you mean "${suggestion}"?` : ''}`,
        ),
        `${isNext ? 'Rename the route folder' : 'Rename the file'} to match a post type, or create the type with "pnpm forgewp make:post-type <slug>".`,
        'If a WordPress plugin registers the post type, you can ignore this.',
      ],
    });
  }
  if (isNext) return warnings;

  const { taxonomies, postTerms } = ignoredTermTemplates(themeRoot);
  if (taxonomies.length > 0) {
    warnings.push({
      code: 'misplaced-taxonomy-template',
      message: `${count(taxonomies.length, 'taxonomy template')} in src/app/${POST_TYPE_DIR}/. The export does not use ${taxonomies.length === 1 ? 'it' : 'them'} there.`,
      details: [...taxonomies, 'Move taxonomy files to src/app/ and update their imports.'],
    });
  }
  if (postTerms.length > 0) {
    warnings.push({
      code: 'unused-post-term-template',
      message: `${count(postTerms.length, 'category or tag file')} not used as a WordPress template.`,
      details: [
        ...postTerms,
        'Post categories and tags use src/app/archive.tsx.',
        'If the file is a component, move it to src/components/ to hide this warning.',
      ],
    });
  }

  const folder = `src/app/${POST_TYPE_DIR}`;
  const inFolder = (file) => existsSync(path.join(themeRoot, folder, path.basename(file)));
  const misplaced = misplacedPostTypeTemplates(themeRoot).map(({ file }) => file);
  const duplicates = misplaced.filter(inFolder);
  const movable = misplaced.filter((file) => !inFolder(file));
  if (duplicates.length > 0) {
    warnings.push({
      code: 'duplicate-post-type-template',
      message: `${count(duplicates.length, 'template')} also in ${folder}/. The export uses the one in ${folder}/.`,
      details: [...duplicates, 'Delete the copy you do not need.'],
    });
  }
  if (movable.length > 0) {
    warnings.push({
      code: 'misplaced-post-type-template',
      message: `${count(movable.length, 'post type template')} outside ${folder}/. The export still works.`,
      details: [...movable, 'Run "pnpm forgewp move:cpts" to move them and update their imports.'],
    });
  }
  return warnings;
}
