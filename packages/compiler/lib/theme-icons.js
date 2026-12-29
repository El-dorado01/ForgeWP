/**
 * Static `<WpIcon>` names.
 *
 * The theme's PHP carries a small icon registry (icon-registry.js) for names that are
 * only known in WordPress, such as an editable icon field. A name that is already known
 * during export can be any icon of the package, so its SVG is rendered once here and
 * written into the template.
 */
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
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

/** Icon packages the theme's source asks for. */
function scanProviders(themeRoot) {
  const providers = new Set();
  const walk = (dir) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        if (entry.name !== 'node_modules' && !entry.name.startsWith('.')) walk(full);
      } else if (/\.[jt]sx?$/.test(entry.name)) {
        const source = readFileSync(full, 'utf8');
        if (!source.includes('WpIcon')) continue;
        providers.add('lucide');
        for (const [, id] of source.matchAll(/\bprovider\s*[=:]\s*\{?\s*["'`]([^"'`]+)["'`]/g)) {
          providers.add(id);
        }
      }
    }
  };
  for (const dir of ['src', 'app', 'components']) {
    const full = path.join(themeRoot, dir);
    if (existsSync(full)) walk(full);
  }
  return [...providers].filter((id) => id !== 'dashicons' && id !== 'custom');
}

/**
 * @param {string} themeRoot
 * @returns {Promise<(icon: { name: string, provider?: string, className?: string, attrs?: Record<string, string> }) => string|null>}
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

  return ({ name, provider = 'lucide', className = '', attrs = {} }) => {
    const mod = name && packages.get(provider);
    if (!mod) return null;
    const pascal = toPascalCase(name);
    const Icon = [mod[pascal], mod[`${pascal}Icon`], mod[name], mod.default?.[pascal]].find(isComponent);
    if (!Icon) {
      if (!FORGEWP_ICON_SVGS[name] && !missing.has(name)) {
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
}
