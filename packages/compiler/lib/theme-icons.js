/**
 * Icons from the project's icon packages.
 *
 * A `<WpIcon>` in a page template has a name that is known during export, so its SVG is
 * rendered once here and written into the template (createIconRenderer).
 *
 * In a block, or in an icon field, WordPress looks the name up when the page is shown.
 * The theme always carries the short built-in list (icon-registry.js) for that. The other
 * names it can meet are written somewhere in the theme's source, so their SVGs are added
 * to the list (collectThemeIcons).
 */
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { traverse, tryParseSource } from './blocks/ast-parser.js';
import { FORGEWP_ICON_SVGS } from './icon-registry.js';

const PACKAGE_NAME = /^(?:@[a-z0-9-~][a-z0-9-._~]*\/)?[a-z0-9-~][a-z0-9-._~]*(?:\/[a-z0-9-._~]+)*$/i;

const toPascalCase = (slug) => {
  const camel = slug.replace(/[-_]([a-zA-Z0-9])/g, (_, c) => c.toUpperCase());
  return camel.charAt(0).toUpperCase() + camel.slice(1);
};

const isComponent = (value) =>
  typeof value === 'function' || Boolean(value && (value.$$typeof || value.render));

/**
 * Load a package the way the project would. Some icon packages (lucide-react 0.475) are
 * marked as ES modules but offer a CommonJS file to require(), which Node then refuses.
 */
async function loadPackage(require, id) {
  try {
    return require(id);
  } catch {
    // Fall through to the ES module build.
  }
  try {
    let dir = path.dirname(require.resolve(id));
    while (!existsSync(path.join(dir, 'package.json')) || !readPackage(dir).name) {
      const parent = path.dirname(dir);
      if (parent === dir) return null;
      dir = parent;
    }
    const pkg = readPackage(dir);
    if (pkg.name !== id) return null;
    const file = path.join(dir, pkg.module || pkg.main || 'index.js');
    return await import(pathToFileURL(file).href);
  } catch {
    return null;
  }
}

const readPackage = (dir) => JSON.parse(readFileSync(path.join(dir, 'package.json'), 'utf8'));

/** Text of the theme's source files that mention an icon. */
function readIconSources(themeRoot, dirs) {
  const sources = [];
  const walk = (dir) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        if (entry.name !== 'node_modules' && !entry.name.startsWith('.')) walk(full);
      } else if (/\.[jt]sx?$/.test(entry.name)) {
        const source = readFileSync(full, 'utf8');
        if (/icon/i.test(source)) sources.push(source);
      }
    }
  };
  for (const dir of dirs) {
    const full = path.join(themeRoot, dir);
    if (existsSync(full)) walk(full);
  }
  return sources;
}

const SOURCE_DIRS = ['src', 'app', 'components'];

/** Icon packages the theme's source asks for. */
function scanProviders(themeRoot) {
  const providers = new Set();
  for (const source of readIconSources(themeRoot, SOURCE_DIRS)) {
    if (!source.includes('WpIcon')) continue;
    providers.add('lucide');
    for (const [, id] of source.matchAll(/\bprovider\s*[=:]\s*\{?\s*["'`]([^"'`]+)["'`]/g)) {
      providers.add(id);
    }
  }
  return [...providers].filter((id) => id !== 'dashicons' && id !== 'custom');
}

const ICON_NAME = /^[a-z][a-z0-9]*(?:[-_][a-z0-9]+)*$/i;
const nameOf = (node) => node?.name ?? node?.value;

/** Every string written inside a node: `'a'`, `x ? 'a' : 'b'`, `['a', { value: 'b' }]`. */
function stringsIn(node, found = []) {
  if (Array.isArray(node)) {
    for (const item of node) stringsIn(item, found);
  } else if (node && typeof node.type === 'string') {
    if (node.type === 'StringLiteral') found.push(node.value);
    else if (node.type === 'TemplateLiteral' && node.expressions.length === 0) {
      found.push(node.quasis[0].value.cooked);
    } else {
      for (const key of Object.keys(node)) {
        if (key !== 'loc' && !key.endsWith('Comments')) stringsIn(node[key], found);
      }
    }
  }
  return found;
}

/** The options object of an icon field: `icon({ ... })` or `{ control: 'icon', ... }`. */
function iconFieldOptions(node) {
  if (node?.type === 'CallExpression' && nameOf(node.callee) === 'icon') {
    return node.arguments[0]?.type === 'ObjectExpression' ? node.arguments[0] : null;
  }
  const isField = node?.type === 'ObjectExpression' && node.properties.some(
    (prop) => nameOf(prop.key) === 'control' && prop.value?.value === 'icon',
  );
  return isField ? node : null;
}

/**
 * Icon names in one source file. `exact` names were given to <WpIcon> or an icon field;
 * `likely` names only sit under a key or variable called something like `icon`.
 */
function findIconNames(source) {
  const exact = new Set();
  const likely = new Set();
  const ast = tryParseSource(source);
  if (!ast) return { exact, likely };
  const add = (set, names) => names.forEach((name) => ICON_NAME.test(name) && set.add(name));

  // Rows of a repeater use the field's own key, whatever it is called.
  const fieldKeys = new Set();
  traverse(ast, {
    ObjectProperty({ node }) {
      if (iconFieldOptions(node.value)) fieldKeys.add(nameOf(node.key));
    },
  });
  const isIconKey = (key) => /icon/i.test(key ?? '') || fieldKeys.has(key);

  // Dashicons are a font and custom icons live in WordPress: neither is in a package.
  const notAPackage = (items) => items.some(
    (item) => nameOf(item.key ?? item.name) === 'provider'
      && stringsIn(item.value).some((id) => id === 'dashicons' || id === 'custom'),
  );

  const readField = (node) => {
    const options = iconFieldOptions(node);
    if (options && notAPackage(options.properties)) return;
    for (const prop of options?.properties ?? []) {
      const key = nameOf(prop.key);
      if (key === 'default' || key === 'options') add(exact, stringsIn(prop.value));
    }
  };

  traverse(ast, {
    JSXOpeningElement({ node }) {
      if (nameOf(node.name) !== 'WpIcon' || notAPackage(node.attributes)) return;
      const attr = node.attributes.find((item) => nameOf(item.name) === 'name');
      if (attr) add(exact, stringsIn(attr.value));
    },
    CallExpression({ node }) {
      readField(node);
    },
    ObjectExpression({ node }) {
      readField(node);
    },
    ObjectProperty({ node, parentPath }) {
      if (!isIconKey(nameOf(node.key)) || iconFieldOptions(node.value)) return;
      // The icon of a block itself is a WordPress Dashicon, not one of these.
      const call = parentPath.parent;
      if (call?.type === 'CallExpression' && nameOf(call.callee) === 'defineBlock') return;
      add(likely, stringsIn(node.value));
    },
    JSXAttribute({ node }) {
      if (/icon/i.test(nameOf(node.name) ?? '')) add(likely, stringsIn(node.value));
    },
    VariableDeclarator({ node }) {
      if (/icon/i.test(nameOf(node.id) ?? '')) add(likely, stringsIn(node.init));
    },
    AssignmentPattern({ node }) {
      if (/icon/i.test(nameOf(node.left) ?? '')) add(likely, stringsIn(node.right));
    },
  });
  return { exact, likely };
}

/**
 * SVGs for the icon names in the theme's source that the built-in list doesn't have, so
 * blocks and icon fields can show them in WordPress.
 *
 * @param {string} themeRoot
 * @param {Awaited<ReturnType<typeof createIconRenderer>>} renderIcon
 * @returns {Record<string, string>} name → SVG, or `provider:name` for other icon packages
 */
export function collectThemeIcons(themeRoot, renderIcon) {
  const icons = {};
  const { providers = [] } = renderIcon;
  if (providers.length === 0) return icons;
  for (const source of readIconSources(themeRoot, [...SOURCE_DIRS, 'cms'])) {
    const { exact, likely } = findIconNames(source);
    for (const name of new Set([...exact, ...likely])) {
      for (const provider of providers) {
        // PHP looks icons up in lower case (sanitize_title).
        const key = `${provider === 'lucide' ? '' : `${provider}:`}${name.toLowerCase()}`;
        if (icons[key] || FORGEWP_ICON_SVGS[key]) continue;
        // With several packages, a name belongs to only one of them.
        const quiet = !exact.has(name) || providers.length > 1;
        const svg = renderIcon({ name, provider, quiet });
        if (svg) icons[key] = svg;
      }
    }
  }
  return icons;
}

/**
 * @param {string} themeRoot
 * @returns {Promise<((icon: { name: string, provider?: string, className?: string, attrs?: Record<string, string>, quiet?: boolean }) => string|null) & { providers?: string[] }>}
 *   Gives the SVG, or null when the project can't provide it (dashicons, custom icons, a
 *   package that isn't installed, an unknown name).
 */
export async function createIconRenderer(themeRoot) {
  const require = createRequire(path.join(themeRoot, 'package.json'));
  const packages = new Map();
  for (const provider of scanProviders(themeRoot)) {
    const id = provider === 'lucide' ? 'lucide-react' : provider;
    const mod = PACKAGE_NAME.test(id) ? await loadPackage(require, id) : null;
    if (mod) packages.set(provider, mod);
  }
  if (packages.size === 0) return () => null;
  const missing = new Set();

  let createElement;
  let renderToStaticMarkup;
  try {
    ({ createElement } = require('react'));
    ({ renderToStaticMarkup } = require('react-dom/server'));
  } catch {
    return () => null;
  }

  const renderIcon = ({ name, provider = 'lucide', className = '', attrs = {}, quiet = false }) => {
    const mod = name && packages.get(provider);
    if (!mod) return null;
    const pascal = toPascalCase(name);
    const Icon = [mod[pascal], mod[`${pascal}Icon`], mod[name], mod.default?.[pascal]].find(isComponent);
    if (!Icon) {
      if (!quiet && !FORGEWP_ICON_SVGS[name] && !missing.has(name)) {
        missing.add(name);
        console.warn(
          `⚠️  [ForgeWP Warning]: <WpIcon name="${name}" /> prints nothing in WordPress: "${provider}" has no icon with that name.`,
        );
      }
      return null;
    }
    try {
      const svg = renderToStaticMarkup(
        createElement(Icon, { ...attrs, ...(className ? { className } : {}) }),
      );
      return svg.startsWith('<svg') ? svg : null;
    } catch {
      return null;
    }
  };
  renderIcon.providers = [...packages.keys()];
  return renderIcon;
}
