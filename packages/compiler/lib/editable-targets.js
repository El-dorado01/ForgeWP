import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { closestMatch } from './closest-match.js';
import { discoverNextDynamicHierarchy, listNextPageRoutes } from './next-dynamic-routes.js';
import { postTypePascalCase } from './post-type-single.js';
import { BUILT_IN_POST_TYPES, projectPostTypes, reactPostTypeTemplates } from './post-types.js';
import { isSourceFile, resolveComponentFile } from './project-language.js';
import { discoverReactTemplates, resolvePageTemplateIntent } from './template-discovery.js';

/** Schema folders, the preferred one first. See hydration/editable-schemas.js. */
const SCHEMA_DIRS = ['cms/editables', 'src/cms/editables', 'src/editables'];
/** Names people use for the homepage. WordPress and ForgeWP call it the front page. */
const HOMEPAGE_NAMES = new Set(['frontpage', 'front', 'homepage', 'home', 'index', 'page']);

/** `AboutPage`, `about_page` and `about page` all become `about-page`. */
export function editableSlug(name) {
  return name
    .replace(/([a-z0-9])([A-Z])/g, '$1-$2')
    .replace(/[\s_]+/g, '-')
    .toLowerCase()
    .replace(/[^a-z0-9-]/g, '');
}

const plain = (slug) => slug.replace(/[-_]/g, '');
/** The name without its "Page" ending, so About and AboutPage compare as equal. */
const stem = (slug) => plain(slug).replace(/page$/, '');

function readPageConfig(file) {
  const body = /export\s+const\s+pageConfig\b[^=]*=\s*\{([\s\S]*?)\}/.exec(readFileSync(file, 'utf8'))?.[1] || '';
  return {
    postType: /\bpostType\s*:\s*['"]([^'"]+)['"]/.exec(body)?.[1],
    ...(/\bexportTemplate\s*:\s*false\b/.test(body) ? { exportTemplate: false } : {}),
  };
}

/**
 * Everything a page schema can belong to: the homepage, each page template,
 * and the single template of each post type. `slug` is the schema's file name.
 * @returns {{ slug: string, name: string, file: string | null }[]}
 */
export function editableTargets(themeRoot, config = {}) {
  const isNext = config.frameworkAdapter === 'nextjs';
  const relative = (file) => path.relative(themeRoot, file).replaceAll('\\', '/');
  const targets = [];
  const add = (target) => {
    if (!targets.some(({ slug }) => slug === target.slug)) targets.push(target);
  };
  const singles = new Map();

  if (isNext) {
    const routes = listNextPageRoutes(themeRoot);
    const home = routes.find(({ segments }) => segments.length === 0);
    add({ slug: 'front-page', name: 'FrontPage', file: home?.file ?? null });
    for (const { segments, file } of routes) {
      if (segments.length === 0) continue;
      const slug = segments.join('-').toLowerCase();
      add({ slug, name: postTypePascalCase(slug), file });
    }
    for (const { postType, file } of discoverNextDynamicHierarchy(themeRoot, { postTypes: config.postTypes || {} }).singleRoutes) {
      singles.set(postType, file);
    }
  } else {
    const home = resolveComponentFile(path.join(themeRoot, 'src', 'app', 'page'));
    add({ slug: 'front-page', name: 'FrontPage', file: home && existsSync(home) ? relative(home) : null });
    for (const page of discoverReactTemplates(themeRoot).pages) {
      const file = `src/app/pages/${page}`;
      let intent;
      try {
        intent = resolvePageTemplateIntent(page, readPageConfig(path.join(themeRoot, file)));
      } catch {
        continue; // The export itself reports an invalid post type key.
      }
      if (intent.kind === 'page') add({ slug: intent.slug, name: page.replace(/\.[jt]sx$/, ''), file });
    }
    for (const { kind, postType, file } of reactPostTypeTemplates(themeRoot)) {
      if (kind === 'single' && !singles.has(postType)) singles.set(postType, file);
    }
  }

  for (const postType of new Set([...singles.keys(), ...BUILT_IN_POST_TYPES, ...projectPostTypes(themeRoot, config)])) {
    add({ slug: `single-${postType}`, name: `Single${postTypePascalCase(postType)}`, file: singles.get(postType) ?? null });
  }
  return targets;
}

/** The target WordPress connects a schema file with this exact name to. */
function connectedTarget(slug, targets) {
  return (
    targets.find((target) => target.slug === slug) ||
    // The ACF rule drops "-page" from single schemas: single-hotel-page is for hotels.
    (slug.startsWith('single-') && targets.find((target) => target.slug === slug.replace(/-page$/, ''))) ||
    // hydration/editable-schemas.js reads page.ts as front-page.
    (slug === 'page' && targets.find((target) => target.slug === 'front-page')) ||
    null
  );
}

/** The target a name means, also when it is spelled differently from the page. */
function intendedTarget(slug, targets) {
  return (
    connectedTarget(slug, targets) ||
    targets.find((target) => plain(target.slug) === plain(slug)) ||
    (stem(slug) && targets.find((target) => stem(target.slug) === stem(slug))) ||
    (HOMEPAGE_NAMES.has(plain(slug)) && targets.find((target) => target.slug === 'front-page')) ||
    null
  );
}

/** A page or post type with a similar name, for "Did you mean". */
function suggestTarget(slug, targets) {
  const single = targets.find((target) => target.slug === `single-${slug}`);
  if (single) return single;
  const match = closestMatch(slug, targets.map((target) => target.slug));
  return targets.find((target) => target.slug === match) ?? null;
}

/**
 * Which schema file a name given to make:editable should create.
 * `target` is null when the project has nothing with that name yet.
 */
export function resolveEditableTarget(themeRoot, name, config = {}) {
  const requested = editableSlug(name);
  const targets = editableTargets(themeRoot, config);
  // A slug that already works keeps its spelling, except "page", which is only an alias.
  const connected = requested === 'page' ? null : connectedTarget(requested, targets);
  const target = connected || intendedTarget(requested, targets);
  return {
    requested,
    slug: connected ? requested : (target?.slug ?? requested),
    target,
    suggestion: target ? null : suggestTarget(requested, targets),
    targets,
  };
}

function sourceFiles(dir) {
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return entry.name === 'sections' ? [] : sourceFiles(full);
    return isSourceFile(entry.name) ? [full] : [];
  });
}

/** Schema slugs that a block reads, so they work without a page of their own. */
function schemasUsedByBlocks(themeRoot) {
  const used = new Set();
  const visit = (dir) => {
    if (!existsSync(dir)) return;
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        if (entry.name !== 'node_modules') visit(full);
        continue;
      }
      if (!isSourceFile(entry.name)) continue;
      const code = readFileSync(full, 'utf8');
      if (!/@forgewp-block|\bdefineBlock\s*\(/.test(code) && !full.replaceAll('\\', '/').includes('/src/blocks/')) continue;
      for (const [, name] of code.matchAll(/editables\/([\w-]+)(?:\.[jt]sx?)?['"]/g)) used.add(editableSlug(name));
      for (const [, name] of code.matchAll(/^\s*\*?.*?\bfrom:\s*['"]?([\w-]+)/gm)) used.add(editableSlug(name));
    }
  };
  visit(path.join(themeRoot, 'src'));
  return used;
}

/** Page schemas whose name matches nothing, so their fields never show up in WordPress. */
export function findUnconnectedEditables(themeRoot, config = {}) {
  const files = SCHEMA_DIRS.flatMap((dir) => sourceFiles(path.join(themeRoot, dir)))
    .map((full) => ({
      file: path.relative(themeRoot, full).replaceAll('\\', '/'),
      slug: path.basename(full, path.extname(full)).replace(/([a-z0-9])([A-Z])/g, '$1-$2').toLowerCase(),
      code: readFileSync(full, 'utf8'),
    }))
    .filter(({ code }) => /export\s+const\s+(?:editable|pageEditableSections)\b/.test(code));
  if (files.length === 0) return [];

  const targets = editableTargets(themeRoot, config);
  const unconnected = files.filter(({ slug }) => !connectedTarget(slug, targets));
  if (unconnected.length === 0) return [];
  const usedByBlocks = schemasUsedByBlocks(themeRoot);
  return unconnected
    .filter(({ slug }) => !usedByBlocks.has(editableSlug(slug)))
    .map(({ file, slug }) => ({ file, slug, suggestion: intendedTarget(slug, targets) || suggestTarget(slug, targets) }));
}

/**
 * The same problem in the warning shape used by export-theme.js. doctor prints it too.
 * @returns {{ code: string, message: string, details: string[] }[]}
 */
export function editableTargetWarnings(themeRoot, config = {}) {
  const unconnected = findUnconnectedEditables(themeRoot, config);
  if (unconnected.length === 0) return [];
  const one = unconnected.length === 1;
  return [
    {
      code: 'unconnected-editable',
      message: `${unconnected.length} field ${one ? 'file does' : 'files do'} not match a page. WordPress will not show ${one ? 'its' : 'their'} fields.`,
      details: [
        ...unconnected.map(({ file, slug, suggestion }) =>
          suggestion
            ? `${file}: rename it to ${suggestion.slug}${path.extname(file)} if it is for ${suggestion.file || suggestion.name}, and update its imports.`
            : `${file}: there is no page called "${slug}".`,
        ),
        'A field file needs the name of its page. For the homepage, that is front-page.',
        'To add a missing page, run "pnpm forgewp make:page <Name>".',
      ],
    },
  ];
}
