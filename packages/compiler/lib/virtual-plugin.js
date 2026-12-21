import fs from 'node:fs';
import path from 'node:path';
import { loadConfig } from './load-config.js';
import { buildFormsPreviewData, formsPreviewScript } from './forms-preview.js';
import { buildDevPresets, devPresetsScript } from './dev-presets.js';

/**
 * ForgeWP Vite Virtual Plugin
 *
 * Provides zero-clutter virtual runtime module resolution and dynamic dev-mode
 * mock data injection directly from local `cms/*.ts` files into the browser runtime.
 *
 * @param {Object} options
 * @param {string} [options.projectRoot]
 * @returns {import('vite').Plugin}
 */
export function forgewpVirtualPlugin(options = {}) {
  const projectRoot = options.projectRoot || process.cwd();

  const VIRTUAL_RUNTIME_ID = 'virtual:forgewp-runtime';
  const RESOLVED_RUNTIME_ID = '\0' + VIRTUAL_RUNTIME_ID;
  let development = false;
  let formPreview = buildFormsPreviewData({});
  let authPreview = {};
  let devPresets = buildDevPresets({});
  async function refreshForms() {
    const configPath = path.join(projectRoot, 'wp.config.ts');
    const config = fs.existsSync(configPath) ? await loadConfig(projectRoot) : {};
    formPreview = buildFormsPreviewData(config);
    devPresets = buildDevPresets(config);
    const auth = config.auth || {};
    authPreview = { registration: auth.features?.registration, emailVerification: auth.features?.emailVerification, autoLoginAfterSignup: auth.features?.autoLoginAfterSignup, defaultRole: auth.defaultRole, loginField: auth.loginField, registrationMetaFields: auth.registrationMetaFields || [], reservedUsernames: (auth.reservedUsernames || ['admin', 'system', 'root']).map((name) => name.toLowerCase()) };
  }
  const isFormSource = (file) => {
    const relative = path.relative(projectRoot, file).replaceAll('\\', '/');
    return relative === 'wp.config.ts' || (relative.startsWith('cms/mail/') && relative.endsWith('.json')) || (relative.startsWith('cms/forms/') && /\.[jt]sx?$/.test(relative));
  };
  function reloadForms(server) {
    const module = server.moduleGraph.getModuleById(RESOLVED_RUNTIME_ID);
    if (module) server.moduleGraph.invalidateModule(module);
    server.ws.send({ type: 'full-reload' });
  }

  function hasPackage(pkgName) {
    const pkgPath = path.join(projectRoot, 'package.json');
    if (fs.existsSync(pkgPath)) {
      try {
        const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
        return Boolean(
          (pkg.dependencies && pkg.dependencies[pkgName]) ||
          (pkg.devDependencies && pkg.devDependencies[pkgName]) ||
          (pkg.peerDependencies && pkg.peerDependencies[pkgName]),
        );
      } catch (e) {}
    }
    return false;
  }

  return {
    name: 'forgewp-virtual-runtime',
    configResolved(config) { development = config.command === 'serve'; },
    async buildStart() {
      if (!development) return;
      await refreshForms();
      this.addWatchFile?.(path.join(projectRoot, 'wp.config.ts'));
    },
    configureServer(server) {
      if (typeof server?.middlewares?.use === 'function') {
        server.middlewares.use(async (req, res, next) => {
        const rawUrl = req.url || '/';
        let pathname = '/';
        try {
          pathname = new URL(rawUrl, 'http://localhost').pathname;
        } catch {
          pathname = rawUrl.split('?')[0];
        }

        if (pathname !== '/wp-json' && !pathname.startsWith('/wp-json/')) {
          return next();
        }

        const wpUrl = process.env.FORGEWP_WP_URL?.trim();
        if (wpUrl) {
          try {
            const targetUrl = `${wpUrl.replace(/\/+$/, '')}${rawUrl}`;
            const method = (req.method || 'GET').toUpperCase();
            const forwardHeaders = {};
            for (const key of ['accept', 'authorization', 'content-type', 'cookie', 'x-wp-nonce', 'x-forgewp-cart-token']) {
              const val = req.headers?.[key];
              if (val !== undefined) forwardHeaders[key] = Array.isArray(val) ? val.join(', ') : String(val);
            }

            let bodyBuffer;
            if (method !== 'GET' && method !== 'HEAD') {
              const chunks = [];
              for await (const chunk of req) {
                chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
              }
              if (chunks.length > 0) bodyBuffer = Buffer.concat(chunks);
            }

            const upstream = await fetch(targetUrl, {
              method,
              headers: forwardHeaders,
              body: bodyBuffer,
            });

            res.statusCode = upstream.status;
            const contentType = upstream.headers.get('content-type');
            if (contentType) res.setHeader('Content-Type', contentType);
            if (typeof upstream.headers.getSetCookie === 'function') {
              const cookies = upstream.headers.getSetCookie();
              if (cookies.length > 0) res.setHeader('Set-Cookie', cookies);
            } else {
              const cookie = upstream.headers.get('set-cookie');
              if (cookie) res.setHeader('Set-Cookie', cookie);
            }
            const buf = Buffer.from(await upstream.arrayBuffer());
            res.end(buf);
          } catch (err) {
            res.statusCode = 502;
            res.setHeader('Content-Type', 'application/json; charset=utf-8');
            res.end(
              JSON.stringify({
                code: 'forgewp_proxy_error',
                message: err?.message || 'Failed to reach FORGEWP_WP_URL.',
                data: { status: 502 },
              }),
            );
          }
          return;
        }

        const normalizedPath = pathname.replace(/\/+$/, '') || '/';
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        if (normalizedPath === '/wp-json/wp/v2/users/me') {
          res.statusCode = 401;
          res.end(
            JSON.stringify({
              code: 'rest_not_logged_in',
              message: 'You are not currently logged in.',
              data: { status: 401 },
            }),
          );
          return;
        }

        res.statusCode = 404;
        res.end(
          JSON.stringify({
            code: 'rest_no_route',
            message: 'No route was found matching the URL and request method.',
            data: { status: 404 },
          }),
        );
        });
      }

      const formsDir = path.join(projectRoot, 'cms/forms');
      server.watcher.add(formsDir);
      server.watcher.add(path.join(projectRoot, 'cms/mail'));
      const onStructureChange = async (file) => {
        if (!isFormSource(file)) return;
        try { await refreshForms(); reloadForms(server); }
        catch (error) { server.ws.send({ type: 'error', err: { message: error.message, stack: error.stack } }); }
      };
      server.watcher.on('add', onStructureChange);
      server.watcher.on('unlink', onStructureChange);
      server.httpServer?.once('close', () => {
        server.watcher.off('add', onStructureChange);
        server.watcher.off('unlink', onStructureChange);
      });
    },
    async handleHotUpdate({ file, server }) {
      if (!isFormSource(file)) return;
      await refreshForms();
      reloadForms(server);
      return [];
    },

    resolveId(id) {
      if (id === VIRTUAL_RUNTIME_ID) {
        return RESOLVED_RUNTIME_ID;
      }
      return null;
    },

    transform(code, id) {
      const cleanId = id.split('?')[0].replace(/\\/g, '/');
      if (
        (cleanId.endsWith('/src/main.tsx') ||
          cleanId.endsWith('/src/main.jsx') ||
          cleanId.endsWith('/src/main.ts') ||
          cleanId.endsWith('/src/main.js') ||
          cleanId.endsWith('/src/index.tsx') ||
          cleanId.endsWith('/src/index.jsx')) &&
        !code.includes('virtual:forgewp-runtime')
      ) {
        return {
          code: `import 'virtual:forgewp-runtime';\n` + code,
          map: null,
        };
      }
      return null;
    },

    load(id) {
      if (id === RESOLVED_RUNTIME_ID) {
        const cmsDir = path.join(projectRoot, 'cms');
        const hasWooCommerce = hasPackage('@forgewp/woocommerce');
        const hasAuth = hasPackage('@forgewp/auth');

        const imports = [];
        const unwrapLogic = [
          `const _u = (m, ...ks) => { const o = Object(m); for (const k of ks) if (o[k] !== undefined) return o[k]; return m; };`,
        ];

        const findCmsModule = (baseName, exts = ['.ts', '.mjs', '.js']) => {
          for (const ext of exts) {
            const full = path.join(cmsDir, `${baseName}${ext}`);
            if (fs.existsSync(full)) return `/cms/${baseName}${ext}`;
          }
          return null;
        };

        // 1. Mock Data / Posts
        const mockDataMod = findCmsModule('mock-data');
        const mockDataJson = path.join(cmsDir, 'mock-data.json');
        if (mockDataMod) {
          imports.push(`import * as rawMockData from '${mockDataMod}';`);
          unwrapLogic.push(
            `const mockData = _u(rawMockData, 'default', 'mockData') || {};`,
          );
        } else if (fs.existsSync(mockDataJson)) {
          imports.push(`import rawMockData from '/cms/mock-data.json';`);
          unwrapLogic.push(
            `const mockData = _u(rawMockData, 'default', 'mockData') || {};`,
          );
        } else {
          unwrapLogic.push(`const mockData = {};`);
        }

        // 2. Menus
        const menusMod = findCmsModule('menus');
        const menusJson = path.join(cmsDir, 'menus.json');
        if (menusMod) {
          imports.push(`import * as rawMenusData from '${menusMod}';`);
          unwrapLogic.push(
            `const menusData = _u(rawMenusData, 'default', 'menus') || {};`,
          );
        } else if (fs.existsSync(menusJson)) {
          imports.push(`import rawMenusData from '/cms/menus.json';`);
          unwrapLogic.push(
            `const menusData = _u(rawMenusData, 'default', 'menus') || {};`,
          );
        } else {
          unwrapLogic.push(`const menusData = {};`);
        }

        // 3. Translations
        const transMod = findCmsModule('translations');
        const transJson = path.join(cmsDir, 'translations.json');
        if (transMod) {
          imports.push(`import * as rawTranslationsData from '${transMod}';`);
          unwrapLogic.push(
            `const translationsData = _u(rawTranslationsData, 'default', 'translations') || {};`,
          );
        } else if (fs.existsSync(transJson)) {
          imports.push(`import rawTranslationsData from '/cms/translations.json';`);
          unwrapLogic.push(
            `const translationsData = _u(rawTranslationsData, 'default', 'translations') || {};`,
          );
        } else {
          unwrapLogic.push(`const translationsData = {};`);
        }

        // 4. Products (WooCommerce)
        if (hasWooCommerce) {
          const prodTs = path.join(cmsDir, 'products.ts');
          const prodJson = path.join(cmsDir, 'products.json');
          if (fs.existsSync(prodTs) || fs.existsSync(prodJson)) {
            const isTs = fs.existsSync(prodTs);
            const importPath = isTs ? '/cms/products.ts' : '/cms/products.json';
            imports.push(
              isTs
                ? `import * as rawProductsData from '${importPath}';`
                : `import rawProductsData from '${importPath}';`,
            );
            unwrapLogic.push(
              `const normalizedProducts = _u(rawProductsData, 'default', 'products', 'product') || [];`,
            );
            unwrapLogic.push(
              `const productsMap = Array.isArray(normalizedProducts) ? { product: normalizedProducts } : normalizedProducts;`,
            );
          } else {
            unwrapLogic.push(`const productsMap = {};`);
          }
        } else {
          unwrapLogic.push(`const productsMap = {};`);
        }

        // 5. Auth (Users, Roles, Sessions)
        if (hasAuth) {
          const usersTs = path.join(cmsDir, 'users.ts');
          const usersJson = path.join(cmsDir, 'users.json');
          if (fs.existsSync(usersTs) || fs.existsSync(usersJson)) {
            const isTs = fs.existsSync(usersTs);
            const importPath = isTs ? '/cms/users.ts' : '/cms/users.json';
            imports.push(
              isTs
                ? `import * as rawUsersData from '${importPath}';`
                : `import rawUsersData from '${importPath}';`,
            );
            unwrapLogic.push(
              `const usersData = _u(rawUsersData, 'default', 'users');`,
            );
          } else {
            unwrapLogic.push(`const usersData = [];`);
          }

          const rolesTs = path.join(cmsDir, 'roles.ts');
          const rolesJson = path.join(cmsDir, 'roles.json');
          if (fs.existsSync(rolesTs) || fs.existsSync(rolesJson)) {
            const isTs = fs.existsSync(rolesTs);
            const importPath = isTs ? '/cms/roles.ts' : '/cms/roles.json';
            imports.push(
              isTs
                ? `import * as rawRolesData from '${importPath}';`
                : `import rawRolesData from '${importPath}';`,
            );
            unwrapLogic.push(
              `const rolesData = _u(rawRolesData, 'default', 'roles');`,
            );
          } else {
            unwrapLogic.push(`const rolesData = {};`);
          }

          const sessionsJson = path.join(cmsDir, 'sessions.json');
          if (fs.existsSync(sessionsJson)) {
            imports.push(`import rawSessionsData from '/cms/sessions.json';`);
            unwrapLogic.push(`const sessionsData = rawSessionsData || [];`);
          } else {
            unwrapLogic.push(`const sessionsData = [];`);
          }
        }

        // 6. Site options & Theme mods
        const siteOptionsMod = findCmsModule('site-options');
        const siteSettingsJson = path.join(cmsDir, 'site-settings.json');
        if (siteOptionsMod) {
          imports.push(
            `import * as rawOptionsData from '${siteOptionsMod}';`,
          );
          unwrapLogic.push(
            `const optionsData = _u(rawOptionsData, 'default', 'siteOptions', 'options') || {};`,
          );
        } else if (fs.existsSync(siteSettingsJson)) {
          imports.push(
            `import rawSiteSettings from '/cms/site-settings.json';`,
          );
          unwrapLogic.push(
            `const optionsData = (rawSiteSettings && rawSiteSettings.options) || {};`,
          );
        } else {
          unwrapLogic.push(`const optionsData = {};`);
        }

        const themeModsMod = findCmsModule('theme-mods');
        if (themeModsMod) {
          imports.push(`import * as rawModsData from '${themeModsMod}';`);
          unwrapLogic.push(
            `const modsData = _u(rawModsData, 'default', 'themeMods') || {};`,
          );
        } else if (fs.existsSync(siteSettingsJson)) {
          unwrapLogic.push(
            `const modsData = (typeof rawSiteSettings !== 'undefined' && rawSiteSettings.theme_mods) || {};`,
          );
        } else {
          unwrapLogic.push(`const modsData = {};`);
        }

        return `
${imports.join('\n')}

${unwrapLogic.join('\n')}

if (typeof window !== 'undefined') {
  window._forgeWpMockSiteSettings = {
    options: optionsData,
    theme_mods: modsData,
  };
  window._forgeWpMockPosts = {
    ...mockData,
    ...productsMap,
  };
  window._forgeWpMockMenus = menusData;
  window._forgeWpMockTranslations = translationsData;
  ${development ? devPresetsScript(devPresets) : ''}
  ${development ? formsPreviewScript(formPreview) : ''}
  ${development ? `window._forgeWpAuthPreview = ${JSON.stringify(authPreview)};` : ''}
  ${hasAuth ? `window._forgeWpMockUsers = usersData;\n  window._forgeWpMockRoles = rolesData;\n  window._forgeWpMockSessions = sessionsData;` : ''}
}

export default {
  mockData,
  menusData,
  translationsData,
};
`;
      }

      return null;
    },
  };
}

export default forgewpVirtualPlugin;
