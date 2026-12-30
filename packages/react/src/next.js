/**
 * @forgewp/react/next
 *
 * Next.js configuration wrapper for the ForgeWP Next.js App Router adapter.
 * Encapsulates:
 * - Boundary-selected static export (`output: 'export'` by default for native
 *   WordPress theme extraction, or standard Next server output when
 *   `FORGEWP_DEPLOYMENT_MODE=decoupled`).
 * - `transpilePackages: ['@forgewp/react']` so Next compiles ForgeWP's source package.
 * - Webpack `resolve.extensionAlias` mapping `.js` -> `['.ts', '.tsx', '.js']`
 *   so non-Vite webpack builds resolve TypeScript source imports cleanly.
 *
 * Written in JavaScript (types in next.d.ts): Node loads a next.config.mjs itself,
 * and it does not strip types from TypeScript files inside node_modules.
 */

const VALID_REDIRECT_STATUSES = new Set([301, 302, 307, 308]);

/** The `images.remotePatterns` entry for a site's address, or null without a valid one. */
function toRemotePattern(siteUrl) {
  try {
    const { protocol, hostname, port } = new URL(String(siteUrl || '').trim());
    if (!/^https?:$/.test(protocol)) return null;
    return { protocol: protocol.slice(0, -1), hostname, port, pathname: '/**' };
  } catch {
    return null;
  }
}

function normalizeRedirectPath(raw) {
  const clean = String(raw).split(/[?#]/)[0].replace(/\/+$/, '');
  return clean === '' ? '/' : clean;
}

/**
 * Convert ForgeWP declarative redirects (`wp.config.ts` `redirects`) into
 * Next.js `redirects()` entries.
 *
 * `ifNotFound: true` has no direct Next.js filesystem fallback equivalent:
 * when `appRoutes` contains the normalized `from` path, the rule is skipped so
 * it does not shadow an existing App Router page (flagged by `forgewp doctor`).
 */
export function toNextRedirects(rules, options = {}) {
  if (!rules || rules.length === 0) {
    return { redirects: [], skippedIfNotFound: [] };
  }
  if (!Array.isArray(rules)) {
    throw new Error('[ForgeWP] redirects must be an array of { from, to, status?, ifNotFound? }.');
  }
  const normalizedAppRoutes = new Set();
  if (options.appRoutes) {
    for (const r of options.appRoutes) {
      normalizedAppRoutes.add(normalizeRedirectPath(r));
    }
  }
  const seen = new Set();
  const redirects = [];
  const skippedIfNotFound = [];
  for (let i = 0; i < rules.length; i++) {
    const r = rules[i];
    const where = `redirects[${i}]`;
    if (!r || typeof r !== 'object') {
      throw new Error(`[ForgeWP] ${where} must be an object.`);
    }
    if (typeof r.from !== 'string' || !r.from.startsWith('/') || r.from.startsWith('//')) {
      throw new Error(`[ForgeWP] ${where}.from must be a site path starting with "/" (got ${JSON.stringify(r.from)}).`);
    }
    if (/[?#]/.test(r.from)) {
      throw new Error(`[ForgeWP] ${where}.from must not contain a query or fragment.`);
    }
    const isExternal = /^https?:\/\//i.test(r.to);
    if (typeof r.to !== 'string' ||
      (!isExternal && !(r.to.startsWith('/') && !r.to.startsWith('//')))) {
      throw new Error(`[ForgeWP] ${where}.to must be a site path starting with "/" or an http(s) URL.`);
    }
    const status = (r.status ?? 301);
    if (!VALID_REDIRECT_STATUSES.has(status)) {
      throw new Error(`[ForgeWP] ${where}.status must be 301, 302, 307 or 308.`);
    }
    const from = normalizeRedirectPath(r.from);
    if (seen.has(from)) {
      throw new Error(`[ForgeWP] ${where}.from "${r.from}" is listed twice.`);
    }
    seen.add(from);
    if (!isExternal && normalizeRedirectPath(r.to) === from) {
      throw new Error(`[ForgeWP] ${where} redirects "${r.from}" to itself.`);
    }
    if (r.ifNotFound === true && normalizedAppRoutes.has(from)) {
      skippedIfNotFound.push({ ...r, from, status, ifNotFound: true });
      continue;
    }
    redirects.push({
      source: from,
      destination: r.to,
      statusCode: status,
    });
  }
  return { redirects, skippedIfNotFound };
}

async function detectAppRouterPageMatch(routePath, projectRoot) {
  try {
    const fsSpec = 'node:fs';
    const pathSpec = 'node:path';
    const fsMod = await import(/* @vite-ignore */ fsSpec);
    const pathMod = await import(/* @vite-ignore */ pathSpec);
    const existsSync = fsMod.existsSync ?? fsMod.default?.existsSync;
    const join = pathMod.join ?? pathMod.default?.join;
    if (typeof existsSync !== 'function' || typeof join !== 'function') {
      return false;
    }
    const normalized = normalizeRedirectPath(routePath);
    const segments = normalized === '/' ? [] : normalized.slice(1).split('/');
    const appRoots = [
      join(projectRoot, 'src', 'app'),
      join(projectRoot, 'app'),
    ];
    const exts = ['tsx', 'jsx', 'ts', 'js', 'mjs'];
    for (const appRoot of appRoots) {
      if (!existsSync(appRoot))
        continue;
      const targetDir = join(appRoot, ...segments);
      for (const ext of exts) {
        if (existsSync(join(targetDir, `page.${ext}`))) {
          return true;
        }
      }
    }
  } catch {
    // Non-Node runtime: skip filesystem probe
  }
  return false;
}

/**
 * Strip JS/TS comments outside string literals so URLs like `https://...`
 * inside strings are preserved intact.
 */
function stripJsCommentsPreserveStrings(source) {
  let out = '';
  let i = 0;
  const len = source.length;
  let quote = null;
  while (i < len) {
    const ch = source[i];
    const next = source[i + 1];
    if (quote) {
      out += ch;
      if (ch === '\\' && i + 1 < len) {
        out += next;
        i += 2;
        continue;
      }
      if (ch === quote)
        quote = null;
      i++;
      continue;
    }
    if (ch === "'" || ch === '"' || ch === '`') {
      quote = ch;
      out += ch;
      i++;
      continue;
    }
    if (ch === '/' && next === '/') {
      i += 2;
      while (i < len && source[i] !== '\n')
        i++;
      continue;
    }
    if (ch === '/' && next === '*') {
      i += 2;
      while (i + 1 < len && !(source[i] === '*' && source[i + 1] === '/'))
        i++;
      i += 2;
      continue;
    }
    out += ch;
    i++;
  }
  return out;
}

/**
 * Extract a balanced bracketed substring starting at `openIdx` (respecting quotes).
 */
function extractBalancedBlock(source, openIdx, openChar, closeChar) {
  if (source[openIdx] !== openChar)
    return null;
  let depth = 0;
  let quote = null;
  for (let i = openIdx; i < source.length; i++) {
    const ch = source[i];
    if (quote) {
      if (ch === '\\') {
        i++;
        continue;
      }
      if (ch === quote)
        quote = null;
      continue;
    }
    if (ch === "'" || ch === '"' || ch === '`') {
      quote = ch;
      continue;
    }
    if (ch === openChar)
      depth++;
    else if (ch === closeChar) {
      depth--;
      if (depth === 0)
        return source.slice(openIdx, i + 1);
    }
  }
  return null;
}

/**
 * Statically extract `redirects: [ { from, to, status?, ifNotFound? }, ... ]`
 * from a `wp.config.{ts,js,mjs,cjs}` source string without executing TS/ESM
 * imports (avoids Next.js config-loader crashes on `.js` TS extensions).
 */
export function extractRedirectsFromWpConfigSource(source) {
  const clean = stripJsCommentsPreserveStrings(source);
  const match = /\bredirects\s*:\s*\[/.exec(clean);
  if (!match)
    return [];
  const openBracketIdx = match.index + match[0].length - 1;
  const arrayLiteral = extractBalancedBlock(clean, openBracketIdx, '[', ']');
  if (!arrayLiteral)
    return [];
  const inner = arrayLiteral.slice(1, -1);
  const rules = [];
  let i = 0;
  while (i < inner.length) {
    if (inner[i] === '{') {
      const objLiteral = extractBalancedBlock(inner, i, '{', '}');
      if (!objLiteral)
        break;
      i += objLiteral.length;
      const fromMatch = /(?:^|[{,\s])['"]?from['"]?\s*:\s*(['"`])((?:\\.|(?!\1).)*)\1/.exec(objLiteral);
      const toMatch = /(?:^|[{,\s])['"]?to['"]?\s*:\s*(['"`])((?:\\.|(?!\1).)*)\1/.exec(objLiteral);
      if (!fromMatch || !toMatch)
        continue;
      const statusMatch = /(?:^|[{,\s])['"]?status['"]?\s*:\s*(\d+)/.exec(objLiteral);
      const ifNotFoundMatch = /(?:^|[{,\s])['"]?ifNotFound['"]?\s*:\s*(true|false)/.exec(objLiteral);
      const rule = {
        from: fromMatch[2],
        to: toMatch[2],
      };
      if (statusMatch) {
        rule.status = Number(statusMatch[1]);
      }
      if (ifNotFoundMatch) {
        rule.ifNotFound = ifNotFoundMatch[1] === 'true';
      }
      rules.push(rule);
    } else {
      i++;
    }
  }
  return rules;
}

async function loadRedirectsFromWpConfig(projectRoot) {
  try {
    const fsSpec = 'node:fs';
    const pathSpec = 'node:path';
    const fsMod = await import(/* @vite-ignore */ fsSpec);
    const pathMod = await import(/* @vite-ignore */ pathSpec);
    const existsSync = fsMod.existsSync ?? fsMod.default?.existsSync;
    const readFileSync = fsMod.readFileSync ?? fsMod.default?.readFileSync;
    const join = pathMod.join ?? pathMod.default?.join;
    if (typeof existsSync !== 'function' ||
      typeof readFileSync !== 'function' ||
      typeof join !== 'function') {
      return [];
    }
    const candidates = [
      'wp.config.ts',
      'wp.config.mts',
      'wp.config.mjs',
      'wp.config.js',
      'wp.config.cjs',
    ];
    for (const file of candidates) {
      const full = join(projectRoot, file);
      if (!existsSync(full))
        continue;
      const source = readFileSync(full, 'utf8');
      return extractRedirectsFromWpConfigSource(source);
    }
  } catch {
    // Non-Node runtime or unreadable config
  }
  return [];
}

function readEnvDeploymentMode() {
  const raw = globalThis.process?.env?.FORGEWP_DEPLOYMENT_MODE ?? 'native';
  return raw === 'decoupled' ? 'decoupled' : 'native';
}

function isNativeExportEnv() {
  return globalThis.process?.env?.FORGEWP_NATIVE_EXPORT === '1';
}

function resolveLocalLoaderPath(filename) {
  const selfUrl = String(import.meta.url || '');
  const withoutProtocol = selfUrl.replace(/^file:\/\//i, '');
  const decoded = decodeURIComponent(withoutProtocol);
  // Strip leading slash on Windows drive paths (e.g. /C:/foo -> C:/foo)
  const normalized = /^\/[A-Za-z]:\//.test(decoded) ? decoded.slice(1) : decoded;
  const lastSlash = normalized.lastIndexOf('/');
  const dir = lastSlash >= 0 ? normalized.slice(0, lastSlash) : '.';
  return `${dir}/${filename}`;
}

/**
 * Wrap a Next.js configuration object with ForgeWP's required build and module
 * resolution settings for both native WordPress theme export and decoupled
 * Next.js deployment.
 *
 * @example
 * ```ts
 * // next.config.ts or next.config.mjs
 * import { withForgeWP } from '@forgewp/react/next';
 *
 * export default withForgeWP({
 *   // your custom Next.js config options
 * });
 * ```
 */
export function withForgeWP(nextConfig = {}, options = {}) {
  const nativeExport = isNativeExportEnv();
  if (nativeExport) {
    if (options.deploymentMode === 'decoupled') {
      throw new Error(`FORGEWP_NEXT_MODE_CONFLICT: withForgeWP() received deploymentMode: 'decoupled' during FORGEWP_NATIVE_EXPORT=1. Native WordPress theme export requires static export mode.`);
    }
    if (nextConfig.output !== undefined && nextConfig.output !== 'export') {
      throw new Error(`FORGEWP_NEXT_OUTPUT_CONFLICT: withForgeWP() received output: '${nextConfig.output}' during FORGEWP_NATIVE_EXPORT=1. Native WordPress theme export requires output: 'export'.`);
    }
  }
  const mode = nativeExport
    ? 'native'
    : (options.deploymentMode ?? readEnvDeploymentMode());
  const isDecoupled = mode === 'decoupled';
  const existingTranspile = Array.isArray(nextConfig.transpilePackages)
    ? nextConfig.transpilePackages
    : [];
  const extraTranspile = Array.isArray(options.transpilePackages)
    ? options.transpilePackages
    : [];
  const transpilePackages = Array.from(new Set(['@forgewp/react', ...existingTranspile, ...extraTranspile]));
  const userWebpack = typeof nextConfig.webpack === 'function' ? nextConfig.webpack : null;
  const autoHydrateEnabled = Boolean(options.autoHydrate);
  const autoHydrateTrigger = typeof options.autoHydrate === 'object' && options.autoHydrate?.defaultTrigger
    ? options.autoHydrate.defaultTrigger
    : 'visible';
  // Next.js refuses its image optimizer with `output: 'export'`, in `next dev` too.
  const shouldSetUnoptimizedImages = !isDecoupled &&
    (nextConfig.output ?? 'export') === 'export' &&
    nextConfig.images?.unoptimized === undefined &&
    !nextConfig.images?.loader;
  const existingTurbopack = nextConfig.turbopack && typeof nextConfig.turbopack === 'object'
    ? nextConfig.turbopack
    : {};
  const existingTurboRules = existingTurbopack.rules && typeof existingTurbopack.rules === 'object'
    ? existingTurbopack.rules
    : {};
  const tsExtLoader = {
    loader: resolveLocalLoaderPath('next-ts-ext-loader.cjs'),
  };
  const nativeExportLoaders = [];
  if (!isDecoupled && nativeExport) {
    nativeExportLoaders.push({
      loader: resolveLocalLoaderPath('next-link-identity-loader.cjs'),
    });
    if (autoHydrateEnabled) {
      nativeExportLoaders.push({
        loader: resolveLocalLoaderPath('next-auto-hydrate-loader.cjs'),
        options: {
          projectRoot: globalThis.process?.cwd?.() || '.',
          defaultTrigger: autoHydrateTrigger,
        },
      });
    }
  }
  const mergeTurboRule = (glob, extraLoaders, defaultCondition) => {
    const prev = existingTurboRules[glob];
    const prevLoaders = Array.isArray(prev?.loaders) ? prev.loaders : [];
    const condition = prev?.condition ?? defaultCondition;
    return {
      ...(prev && typeof prev === 'object' ? prev : {}),
      ...(condition ? { condition } : {}),
      loaders: [...prevLoaders, ...extraLoaders],
    };
  };
  const turbopackRules = {
    ...existingTurboRules,
    '*.ts': mergeTurboRule('*.ts', [tsExtLoader]),
    '*.tsx': mergeTurboRule('*.tsx', [tsExtLoader, ...nativeExportLoaders]),
    ...(nativeExportLoaders.length > 0
      ? {
        '*.jsx': mergeTurboRule('*.jsx', nativeExportLoaders, {
          not: 'foreign',
        }),
      }
      : {}),
  };
  const turbopackConfig = {
    ...existingTurbopack,
    rules: turbopackRules,
  };
  const existingEnv = nextConfig.env && typeof nextConfig.env === 'object' ? nextConfig.env : {};
  const serverWpUrl = globalThis.process?.env?.FORGEWP_WP_URL;
  const explicitPublicWpUrl = existingEnv.NEXT_PUBLIC_FORGEWP_WP_URL ??
    globalThis.process?.env?.NEXT_PUBLIC_FORGEWP_WP_URL;
  const shouldExposeWpUrlToClient = !nativeExport &&
    typeof serverWpUrl === 'string' &&
    serverWpUrl.trim() !== '' &&
    !(typeof explicitPublicWpUrl === 'string' && explicitPublicWpUrl.trim() !== '');
  // In decoupled mode the photos picked in WordPress come from its address, which next/image
  // only loads when the config names it.
  const wpPhotoPattern = isDecoupled ? toRemotePattern(serverWpUrl) : null;
  const hasExplicitRedirects = options.redirects !== undefined;
  const configuredRedirects = Array.isArray(options.redirects)
    ? options.redirects
    : [];
  const userRedirects = typeof nextConfig.redirects === 'function' ? nextConfig.redirects : null;
  const shouldWireRedirects = isDecoupled && (!hasExplicitRedirects || configuredRedirects.length > 0);
  // Validate explicit rules eagerly at config load time so invalid redirects fail fast
  if (configuredRedirects.length > 0) {
    toNextRedirects(configuredRedirects, { appRoutes: options.appRoutes });
  }
  const wrapped = {
    ...nextConfig,
    ...(isDecoupled || nextConfig.output !== undefined
      ? {}
      : { output: 'export' }),
    ...(shouldSetUnoptimizedImages
      ? { images: { ...(nextConfig.images || {}), unoptimized: true } }
      : {}),
    ...(wpPhotoPattern
      ? {
        images: {
          ...(nextConfig.images || {}),
          remotePatterns: [...(nextConfig.images?.remotePatterns || []), wpPhotoPattern],
        },
      }
      : {}),
    ...(shouldExposeWpUrlToClient
      ? {
        env: {
          ...existingEnv,
          NEXT_PUBLIC_FORGEWP_WP_URL: serverWpUrl.trim(),
        },
      }
      : {}),
    ...(shouldWireRedirects
      ? {
        async redirects() {
          const projectRoot = globalThis.process?.cwd?.() || '.';
          const rules = hasExplicitRedirects
            ? configuredRedirects
            : await loadRedirectsFromWpConfig(projectRoot);
          const matchedRoutes = new Set(options.appRoutes || []);
          for (const rule of rules) {
            if (rule && rule.ifNotFound === true && typeof rule.from === 'string') {
              const norm = normalizeRedirectPath(rule.from);
              if (!matchedRoutes.has(norm) && (await detectAppRouterPageMatch(norm, projectRoot))) {
                matchedRoutes.add(norm);
              }
            }
          }
          const { redirects: forgeWpEntries } = toNextRedirects(rules, { appRoutes: matchedRoutes });
          const existing = userRedirects ? await userRedirects() : [];
          return [
            ...forgeWpEntries,
            ...(Array.isArray(existing) ? existing : []),
          ];
        },
      }
      : {}),
    transpilePackages,
    turbopack: turbopackConfig,
    webpack(config, context) {
      config.resolve = config.resolve || {};
      const existingAlias = config.resolve.extensionAlias || {};
      config.resolve.extensionAlias = {
        ...existingAlias,
        '.js': Array.from(new Set(['.ts', '.tsx', ...(existingAlias['.js'] || []), '.js'])),
        '.jsx': Array.from(new Set(['.tsx', ...(existingAlias['.jsx'] || []), '.jsx'])),
      };
      if (!isDecoupled && nativeExport) {
        config.module = config.module || {};
        config.module.rules = Array.isArray(config.module.rules)
          ? config.module.rules
          : [];
        config.module.rules.push({
          test: /\.(tsx|jsx)$/,
          exclude: /node_modules/,
          enforce: 'pre',
          use: [{ loader: resolveLocalLoaderPath('next-link-identity-loader.cjs') }],
        });
        if (autoHydrateEnabled) {
          config.module.rules.push({
            test: /\.(tsx|jsx)$/,
            exclude: /node_modules/,
            enforce: 'pre',
            use: [
              {
                loader: resolveLocalLoaderPath('next-auto-hydrate-loader.cjs'),
                options: {
                  projectRoot: context?.dir || globalThis.process?.cwd?.() || '.',
                  defaultTrigger: autoHydrateTrigger,
                },
              },
            ],
          });
        }
      }
      return userWebpack ? userWebpack(config, context) : config;
    },
  };
  return wrapped;
}

export default withForgeWP;
