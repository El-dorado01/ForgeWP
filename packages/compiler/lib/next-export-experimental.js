import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  writeFileSync,
} from 'node:fs';
import path from 'node:path';
import { extractNextStaticMarkup } from './next-route-extractor.js';
import { applyVerifiedNextLinksToMarkup } from './next-link-transform.js';
import { generateTheme } from './generate-theme.js';
import { validateExport } from './validate-export.js';
import { assertZipCreated, zipTheme } from './zip-theme.js';

/**
 * Determine the primary theme-relative CSS file path produced by packageNextAssets().
 * @param {string[]} stylesheets
 */
export function resolvePackagedCssPath(stylesheets) {
  if (stylesheets.length === 0) return 'assets/next-empty.css';
  if (stylesheets.length === 1) return `assets/${path.basename(stylesheets[0])}`;
  return 'assets/next-bundle.css';
}

/**
 * Build pseudo-route asset entries for non-page templates (single, archive, and hierarchyTemplates)
 * so dynamic and CPT template stylesheets participate in shared vs. route-scoped partitioning.
 *
 * @param {import('./index.js').ForgeWPStaticMarkup | null | undefined} markup
 */
export function getExtraStylesheetEntriesFromMarkup(markup) {
  const entries = [];
  if (!markup || typeof markup !== 'object') return entries;
  if (markup.singleAssets) {
    entries.push({ path: '~single', kind: 'single', assets: markup.singleAssets });
  }
  if (markup.archiveAssets) {
    entries.push({ path: '~archive', kind: 'archive', assets: markup.archiveAssets });
  }
  if (Array.isArray(markup.hierarchyTemplates)) {
    for (const tpl of markup.hierarchyTemplates) {
      if (tpl && tpl.templateName && tpl.assets) {
        entries.push({
          path: `~hierarchy:${tpl.templateName}`,
          kind: tpl.kind || 'single',
          assets: tpl.assets,
        });
      }
    }
  }
  return entries;
}

/**
 * Partition extracted Next.js route stylesheets into:
 * - `sharedStylesheets`: stylesheets present on ALL primary routes, in the exact
 *   DOM `<head>` cascade order observed on the first primary route.
 * - `routeOnlyByPath`: map of route path -> route-specific stylesheets in exact DOM order.
 * - `routeAssetMap`: map of source stylesheet relPath -> theme-relative `assets/css/<name>` path.
 *
 * @param {import('./index.js').ForgeWPStaticRoute[]} routes
 * @param {Array<{ path: string, kind?: string, assets?: import('./index.js').ForgeWPStaticRouteAssets }>} [extraEntries]
 */
export function partitionNextStylesheets(routes = [], extraEntries = []) {
  const allEntries = [
    ...(Array.isArray(routes) ? routes : []),
    ...(Array.isArray(extraEntries) ? extraEntries : []),
  ];
  const primaryEntries = allEntries.filter((r) => r.kind !== 'not-found');
  const scopeEntries = primaryEntries.length > 0 ? primaryEntries : allEntries;

  const sharedStylesheets = [];
  if (scopeEntries.length > 0) {
    const firstOrder = scopeEntries[0].assets?.stylesheets || [];
    const otherSets = scopeEntries
      .slice(1)
      .map((r) => new Set(r.assets?.stylesheets || []));
    for (const css of firstOrder) {
      if (otherSets.every((set) => set.has(css))) {
        sharedStylesheets.push(css);
      }
    }
  }

  const sharedSet = new Set(sharedStylesheets);
  const routeOnlyByPath = new Map();
  const routeAssetMap = new Map();
  const usedBasenames = new Set();

  for (const route of allEntries) {
    const routeOnly = (route.assets?.stylesheets || []).filter(
      (css) => !sharedSet.has(css),
    );
    if (routeOnly.length > 0) {
      routeOnlyByPath.set(route.path, routeOnly);
      for (const rel of routeOnly) {
        if (!routeAssetMap.has(rel)) {
          const base = path.basename(rel);
          let targetName = base;
          let counter = 2;
          while (usedBasenames.has(targetName)) {
            const ext = path.extname(base);
            const stem = path.basename(base, ext);
            targetName = `${stem}-${counter}${ext}`;
            counter += 1;
          }
          usedBasenames.add(targetName);
          routeAssetMap.set(rel, `assets/css/${targetName}`);
        }
      }
    }
  }

  return {
    sharedStylesheets,
    routeOnlyByPath,
    routeAssetMap,
  };
}

/**
 * Inject route-scoped `<link rel="stylesheet">` tags into each route's `headHtml`
 * (including `singleHeadHtml`, `archiveHeadHtml`, and `hierarchyTemplates[].headHtml`)
 * for stylesheets that belong only to a subset of routes, preventing cross-route
 * CSS leakage while preserving exact Next.js cascade order.
 *
 * @param {import('./index.js').ForgeWPStaticMarkup} markup
 * @returns {import('./index.js').ForgeWPStaticMarkup}
 */
export function injectRouteScopedStylesheetLinks(markup) {
  const routes = Array.isArray(markup?.routes) ? markup.routes : [];
  const extraEntries = getExtraStylesheetEntriesFromMarkup(markup);
  const { routeOnlyByPath, routeAssetMap } = partitionNextStylesheets(
    routes,
    extraEntries,
  );
  if (routeOnlyByPath.size === 0) {
    return markup;
  }

  const buildLinksHtml = (routeOnly) =>
    routeOnly
      .map((rel) => {
        const assetRel = routeAssetMap.get(rel);
        return `<link rel="stylesheet" href="<?php echo esc_url(get_template_directory_uri()); ?>/${assetRel}" />`;
      })
      .join('');

  let updatedHomeHead = markup.headHtml || '';
  const updatedRoutes = routes.map((route) => {
    const routeOnly = routeOnlyByPath.get(route.path);
    if (!routeOnly || routeOnly.length === 0) return route;
    const linksHtml = buildLinksHtml(routeOnly);
    const nextHead = `${route.headHtml || ''}${linksHtml}`;
    if (route.kind === 'home') {
      updatedHomeHead = `${updatedHomeHead}${linksHtml}`;
    }
    return {
      ...route,
      headHtml: nextHead,
    };
  });

  const singleOnly = routeOnlyByPath.get('~single');
  const updatedSingleHead =
    singleOnly && singleOnly.length > 0
      ? `${markup.singleHeadHtml || ''}${buildLinksHtml(singleOnly)}`
      : markup.singleHeadHtml;

  const archiveOnly = routeOnlyByPath.get('~archive');
  const updatedArchiveHead =
    archiveOnly && archiveOnly.length > 0
      ? `${markup.archiveHeadHtml || ''}${buildLinksHtml(archiveOnly)}`
      : markup.archiveHeadHtml;

  const updatedHierarchy = Array.isArray(markup.hierarchyTemplates)
    ? markup.hierarchyTemplates.map((tpl) => {
        const tplOnly = routeOnlyByPath.get(`~hierarchy:${tpl.templateName}`);
        if (!tplOnly || tplOnly.length === 0) return tpl;
        return {
          ...tpl,
          headHtml: `${tpl.headHtml || ''}${buildLinksHtml(tplOnly)}`,
        };
      })
    : markup.hierarchyTemplates;

  return {
    ...markup,
    headHtml: updatedHomeHead,
    ...(updatedSingleHead !== undefined ? { singleHeadHtml: updatedSingleHead } : {}),
    ...(updatedArchiveHead !== undefined ? { archiveHeadHtml: updatedArchiveHead } : {}),
    routes: updatedRoutes,
    ...(updatedHierarchy !== undefined ? { hierarchyTemplates: updatedHierarchy } : {}),
  };
}

const NEXT_FONT_EXT_RE = /\.(?:woff2?|ttf|otf|eot)$/i;

/**
 * Rewrite `/_next/static/media/<file>` and `../media/<file>` CSS `url(...)` references
 * (emitted by `next/font/google`, `next/font/local`, and static CSS imports) into
 * theme-relative `./fonts/<file>` / `../fonts/<file>` or `./media/<file>` / `../media/<file>`,
 * copying the underlying files from `out/_next/static/media/` into the exported theme.
 */
function rewriteNextMediaUrlsInCss(
  cssContent,
  outExportDir,
  outDir,
  cssTargetRel,
  assetFiles,
  fontFiles,
  mediaFiles,
) {
  if (!cssContent) return cssContent;
  const cssDir = path.posix.dirname(cssTargetRel);
  const mediaSrcDir = path.join(outExportDir, '_next', 'static', 'media');

  return cssContent.replace(
    /url\(\s*(['"]?)(?:\/?_next\/static\/media\/|\.\.\/media\/)([^)'"\s?#]+)([^)'"\s]*)\1\s*\)/gi,
    (fullMatch, quote, rawFile, suffix) => {
      const filename = path.posix.basename(rawFile);
      const srcPath = path.join(mediaSrcDir, filename);
      if (!existsSync(srcPath)) return fullMatch;

      const isFont = NEXT_FONT_EXT_RE.test(filename);
      const destRel = isFont ? `assets/fonts/${filename}` : `assets/media/${filename}`;
      const destPath = path.join(outDir, destRel);
      mkdirSync(path.dirname(destPath), { recursive: true });
      if (!existsSync(destPath)) {
        copyFileSync(srcPath, destPath);
      }

      const srcRel = `_next/static/media/${filename}`;
      assetFiles[srcRel] = destRel;
      if (isFont) fontFiles.add(destRel);
      else mediaFiles.add(destRel);

      let relFromCss = path.posix.relative(cssDir, destRel);
      if (!relFromCss.startsWith('.')) relFromCss = `./${relFromCss}`;
      return `url(${quote}${relFromCss}${suffix || ''}${quote})`;
    },
  );
}

/**
 * Rewrite `/_next/static/media/<file>` URLs in extracted Next.js HTML (`<img src>`,
 * `<link rel="preload" as="font">`, etc.) to `/assets/fonts/<file>` or `/assets/media/<file>`
 * so `markup-processor.js` resolves them via `get_theme_file_uri(...)` and attaches
 * Sharp responsive WebP `srcset` attributes automatically.
 *
 * @param {import('./index.js').ForgeWPStaticMarkup} markup
 * @returns {import('./index.js').ForgeWPStaticMarkup}
 */
export function rewriteNextMediaUrlsInMarkup(markup) {
  if (!markup || typeof markup !== 'object') return markup;

  const rewriteHtml = (html) => {
    if (typeof html !== 'string') return html;
    // An imported image that is a field's default is URL-encoded inside the field's marker.
    return html.replace(/%2F(?:_|%5F)next%2Fstatic%2Fmedia%2F/gi, '%2Fassets%2Fmedia%2F').replace(
      /\/_next\/static\/media\/([^"'\s<>?#]+)([^"'\s<>]*)/gi,
      (_match, rawFile, suffix) => {
        const filename = path.posix.basename(rawFile);
        const targetDir = NEXT_FONT_EXT_RE.test(filename)
          ? '/assets/fonts'
          : '/assets/media';
        return `${targetDir}/${filename}${suffix || ''}`;
      },
    );
  };

  return {
    ...markup,
    appHtml: rewriteHtml(markup.appHtml),
    headerHtml: rewriteHtml(markup.headerHtml),
    footerHtml: rewriteHtml(markup.footerHtml),
    headHtml: rewriteHtml(markup.headHtml),
    notFoundHtml: rewriteHtml(markup.notFoundHtml),
    singleHtml: rewriteHtml(markup.singleHtml),
    singleHeadHtml: rewriteHtml(markup.singleHeadHtml),
    archiveHtml: rewriteHtml(markup.archiveHtml),
    archiveHeadHtml: rewriteHtml(markup.archiveHeadHtml),
    routes: Array.isArray(markup.routes)
      ? markup.routes.map((route) => ({
          ...route,
          html: rewriteHtml(route.html),
          headHtml: rewriteHtml(route.headHtml),
        }))
      : markup.routes,
    hierarchyTemplates: Array.isArray(markup.hierarchyTemplates)
      ? markup.hierarchyTemplates.map((tpl) => ({
          ...tpl,
          html: rewriteHtml(tpl.html),
          headHtml: rewriteHtml(tpl.headHtml),
        }))
      : markup.hierarchyTemplates,
  };
}

function copyPublicStaticFiles(themeRoot, outDir, assetFiles) {
  const publicDir = path.join(themeRoot, 'public');
  if (!existsSync(publicDir)) return;

  const walk = (dir, relBase = '') => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      if (entry.name.startsWith('.') || entry.name === '_next') continue;
      const src = path.join(dir, entry.name);
      const rel = relBase ? `${relBase}/${entry.name}` : entry.name;
      if (entry.isDirectory()) {
        walk(src, rel);
      } else if (entry.isFile()) {
        const dest = path.join(outDir, rel);
        if (!existsSync(dest)) {
          mkdirSync(path.dirname(dest), { recursive: true });
          copyFileSync(src, dest);
        }
        if (!assetFiles[rel]) {
          assetFiles[rel] = rel;
        }
      }
    }
  };

  walk(publicDir);
}

/**
 * Package verified CSS, `next/font` `.woff2` files, `next/image` static media, and
 * non-JS metadata assets from a Next.js static export (`out/`) into a WordPress theme
 * output directory.
 *
 * Preserves exact Next.js `<head>` cascade order for shared stylesheets and packages
 * route-specific stylesheets individually into `assets/css/` so routes never leak
 * styles across one another.
 *
 * Explicitly skips Next client runtime chunks (`_next/static/chunks/*.js`) so raw Next
 * bundles are never enqueued as a fake native WordPress runtime.
 *
 * @param {string} themeRoot
 * @param {string} outDir
 * @param {{ routes?: import('./index.js').ForgeWPStaticRoute[], markup?: import('./index.js').ForgeWPStaticMarkup, extraEntries?: any[], outExportDir?: string }} [options]
 */
export function packageNextAssets(themeRoot, outDir, options = {}) {
  const resolvedRoot = path.resolve(themeRoot);
  const outExportDir = options.outExportDir
    ? path.resolve(options.outExportDir)
    : path.join(resolvedRoot, 'out');
  const fallbackMarkup =
    !Array.isArray(options.routes) && !options.markup
      ? extractNextStaticMarkup(resolvedRoot, { outDir: outExportDir })
      : null;
  const routes = Array.isArray(options.routes)
    ? options.routes
    : options.markup?.routes || fallbackMarkup?.routes || [];
  const extraEntries = Array.isArray(options.extraEntries)
    ? options.extraEntries
    : getExtraStylesheetEntriesFromMarkup(options.markup || fallbackMarkup);

  const { sharedStylesheets, routeAssetMap } = partitionNextStylesheets(
    routes,
    extraEntries,
  );
  const otherAssetSet = new Set();
  const skippedClientScriptSet = new Set();

  for (const route of [...routes, ...extraEntries]) {
    for (const other of route.assets?.otherAssets || []) otherAssetSet.add(other);
    for (const script of route.assets?.clientScripts || []) skippedClientScriptSet.add(script);
  }

  const assetsOut = path.join(outDir, 'assets');
  mkdirSync(assetsOut, { recursive: true });

  const assetFiles = {};
  const fontFiles = new Set();
  const mediaFiles = new Set();
  const cssFile = resolvePackagedCssPath(sharedStylesheets);

  if (sharedStylesheets.length === 0) {
    writeFileSync(path.join(outDir, cssFile), '/* No shared CSS emitted by Next.js build */\n', 'utf8');
  } else if (sharedStylesheets.length === 1) {
    const srcCss = path.join(outExportDir, sharedStylesheets[0]);
    const rawCss = readFileSync(srcCss, 'utf8');
    const rewrittenCss = rewriteNextMediaUrlsInCss(
      rawCss,
      outExportDir,
      outDir,
      cssFile,
      assetFiles,
      fontFiles,
      mediaFiles,
    );
    writeFileSync(path.join(outDir, cssFile), rewrittenCss, 'utf8');
    assetFiles[sharedStylesheets[0]] = cssFile;
  } else {
    const combined = sharedStylesheets
      .map((rel) => {
        const rawCss = readFileSync(path.join(outExportDir, rel), 'utf8');
        const rewrittenCss = rewriteNextMediaUrlsInCss(
          rawCss,
          outExportDir,
          outDir,
          cssFile,
          assetFiles,
          fontFiles,
          mediaFiles,
        );
        return `/* Source: ${rel} */\n${rewrittenCss}`;
      })
      .join('\n\n');
    writeFileSync(path.join(outDir, cssFile), combined, 'utf8');
    for (const rel of sharedStylesheets) {
      assetFiles[rel] = cssFile;
    }
  }

  // Copy route-specific stylesheets individually into assets/css/ (rewriting next/font & media URLs)
  if (routeAssetMap.size > 0) {
    mkdirSync(path.join(assetsOut, 'css'), { recursive: true });
    for (const [srcRel, destRel] of routeAssetMap.entries()) {
      const srcCss = path.join(outExportDir, srcRel);
      if (!existsSync(srcCss)) continue;
      const rawCss = readFileSync(srcCss, 'utf8');
      const rewrittenCss = rewriteNextMediaUrlsInCss(
        rawCss,
        outExportDir,
        outDir,
        destRel,
        assetFiles,
        fontFiles,
        mediaFiles,
      );
      writeFileSync(path.join(outDir, destRel), rewrittenCss, 'utf8');
      assetFiles[srcRel] = destRel;
    }
  }

  // Copy all Next.js emitted static media (next/font .woff2 subsets + static image imports)
  // into assets/fonts/ and assets/media/ so HTML preloads & <img> fallbacks never 404.
  const nextMediaDir = path.join(outExportDir, '_next', 'static', 'media');
  if (existsSync(nextMediaDir)) {
    for (const entry of readdirSync(nextMediaDir, { withFileTypes: true })) {
      if (!entry.isFile() || entry.name.endsWith('.js') || entry.name.endsWith('.map')) {
        continue;
      }
      const isFont = NEXT_FONT_EXT_RE.test(entry.name);
      const destRel = isFont ? `assets/fonts/${entry.name}` : `assets/media/${entry.name}`;
      const destPath = path.join(outDir, destRel);
      mkdirSync(path.dirname(destPath), { recursive: true });
      if (!existsSync(destPath)) {
        copyFileSync(path.join(nextMediaDir, entry.name), destPath);
      }
      assetFiles[`_next/static/media/${entry.name}`] = destRel;
      if (isFont) fontFiles.add(destRel);
      else mediaFiles.add(destRel);
    }
  }

  for (const rel of Array.from(otherAssetSet).sort()) {
    if (rel.startsWith('_next/') || rel.endsWith('.js') || rel.endsWith('.js.map')) continue;
    const src = path.join(outExportDir, rel);
    if (!existsSync(src)) continue;
    const dest = path.join(outDir, rel);
    mkdirSync(path.dirname(dest), { recursive: true });
    copyFileSync(src, dest);
    assetFiles[rel] = rel;
  }

  // Copy static files from public/ (e.g. /hero.jpg used by <Image src="/hero.jpg" />)
  copyPublicStaticFiles(resolvedRoot, outDir, assetFiles);

  return {
    cssFile,
    assetFiles,
    routeCssFiles: Object.fromEntries(routeAssetMap),
    fontFiles: Array.from(fontFiles).sort(),
    mediaFiles: Array.from(mediaFiles).sort(),
    clientEntries: {},
    runtimeEntry: undefined,
    skippedClientScripts: Array.from(skippedClientScriptSet).sort(),
  };
}

/**
 * Inspect compiled Gutenberg block definitions emitted under `<outDir>/blocks/`.
 * Useful for verifying block namespace, attribute schema, PHP render template, and editorStyle parity.
 * @param {string} outDir
 */
export function readCompiledBlockIdentities(outDir) {
  const blocksDir = path.join(outDir, 'blocks');
  if (!existsSync(blocksDir)) return [];

  const records = [];
  for (const slug of readdirSync(blocksDir).sort()) {
    const blockDir = path.join(blocksDir, slug);
    const blockJsonPath = path.join(blockDir, 'block.json');
    if (!existsSync(blockJsonPath)) continue;
    const metadata = JSON.parse(readFileSync(blockJsonPath, 'utf8'));
    const editorStyleRel =
      typeof metadata.editorStyle === 'string' && metadata.editorStyle.startsWith('file:')
        ? metadata.editorStyle.slice('file:'.length)
        : null;
    const renderRel =
      typeof metadata.render === 'string' && metadata.render.startsWith('file:')
        ? metadata.render.slice('file:'.length)
        : null;

    records.push({
      slug,
      name: metadata.name,
      title: metadata.title,
      category: metadata.category,
      attributes: metadata.attributes || {},
      editorStyle: metadata.editorStyle || null,
      editorStyleExists: editorStyleRel ? existsSync(path.resolve(blockDir, editorStyleRel)) : false,
      render: metadata.render || null,
      renderPhpExists: renderRel ? existsSync(path.resolve(blockDir, renderRel)) : false,
    });
  }
  return records;
}

/**
 * Experimental internal harness for native WordPress theme export from a built Next.js static export (`out/`).
 *
 * NOT a public supported adapter yet (`SUPPORTED_ADAPTERS` remains unchanged).
 * Combines fixed-route extraction, import-binding-aware `next/link` & `useWpPageLink` permalink rewriting,
 * CSS-only asset packaging, shared Gutenberg block compilation (`defineBlock` / `WpEditable`),
 * theme generation, export validation, and optional ZIP packaging.
 *
 * @param {{
 *   themeRoot: string,
 *   outDir: string,
 *   config: import('./index.js').ForgeWPThemeConfig,
 *   zipPath?: string | null,
 *   strict?: boolean,
 * }} options
 */
export async function exportNextExperimentalTheme({
  themeRoot,
  outDir,
  config,
  zipPath = null,
  strict = false,
}) {
  const resolvedRoot = path.resolve(themeRoot);
  const extracted = extractNextStaticMarkup(resolvedRoot);
  const rewritten = applyVerifiedNextLinksToMarkup(extracted, {
    themeRoot: resolvedRoot,
  });

  const stylesheets = Array.from(
    new Set(
      rewritten.markup.routes.flatMap((route) => route.assets?.stylesheets || []),
    ),
  ).sort();
  const cssFile = resolvePackagedCssPath(stylesheets);
  let packagedInfo = null;

  const experimentalAdapter = {
    scanForHydrationIslands: () => [],
    packageAssets: async (root, targetOutDir) => {
      packagedInfo = packageNextAssets(root, targetOutDir, {
        routes: rewritten.markup.routes,
      });
      return {
        assetFiles: packagedInfo.assetFiles,
        clientEntries: packagedInfo.clientEntries,
        runtimeEntry: packagedInfo.runtimeEntry,
      };
    },
  };

  await generateTheme({
    themeRoot: resolvedRoot,
    outDir,
    config,
    appHtml: rewritten.markup.appHtml,
    headerHtml: rewritten.markup.headerHtml,
    footerHtml: rewritten.markup.footerHtml,
    headHtml: rewritten.markup.headHtml,
    notFoundHtml: rewritten.markup.notFoundHtml,
    routes: rewritten.markup.routes,
    layout: rewritten.markup.layout,
    adapter: experimentalAdapter,
    assets: { cssFile },
    strict,
  });

  const validation = await validateExport({
    themeRoot: resolvedRoot,
    outDir,
    assets: { cssFile },
    config,
    strict,
    routes: rewritten.markup.routes,
    adapter: experimentalAdapter,
  });

  if (validation.missing.length > 0) {
    throw new Error(
      `Next.js experimental export validation failed — missing files:\n  - ${validation.missing.join('\n  - ')}`,
    );
  }

  let createdZip = null;
  if (zipPath) {
    await zipTheme(outDir, zipPath);
    assertZipCreated(zipPath);
    createdZip = zipPath;
  }

  return {
    outDir,
    zipPath: createdZip,
    assets: { cssFile },
    packaged: packagedInfo,
    markup: rewritten.markup,
    links: rewritten.links,
    diagnostics: rewritten.diagnostics,
    validation,
    blocks: readCompiledBlockIdentities(outDir),
  };
}
