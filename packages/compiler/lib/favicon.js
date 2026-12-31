import { createHash } from 'node:crypto';
import { existsSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';

const MIME_TYPES = {
  svg: 'image/svg+xml',
  png: 'image/png',
  gif: 'image/gif',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
};

const isFile = (file) => existsSync(file) && statSync(file).isFile();

/**
 * Point `config.favicon` at a file the exported theme really has. Files in
 * `public/` land in the theme root, so `public/favicon.svg` and `/favicon.svg`
 * both mean `public/favicon.svg`. `_faviconVersion` is a hash of the file:
 * browsers cache favicons for a long time, and a new URL makes them fetch a
 * changed one.
 *
 * @param {any} config
 * @param {string} themeRoot
 */
export function resolveFavicon(config, themeRoot) {
  if (config.favicon === undefined) return;
  if (typeof config.favicon !== 'string') {
    throw new Error(
      'favicon must be a string pointing to a file in public/ (e.g. "/favicon.svg")'
    );
  }
  const given = config.favicon.replace(/^(\.?\/)+/, '');
  if (!given) return;

  const publicDir = path.join(themeRoot, 'public');
  const inTheme = [given, given.replace(/^public\//, '')].find((file) =>
    isFile(path.join(publicDir, file))
  );
  if (!inTheme) {
    console.warn(
      `⚠️  [ForgeWP Warning]: Favicon "${config.favicon}" was not found in public/, so the site will have no favicon. Put the file in public/ and leave "public" out of the path: public/favicon.svg is favicon: '/favicon.svg'.`
    );
    return;
  }
  config.favicon = `/${inTheme}`;
  config._faviconVersion = createHash('md5')
    .update(readFileSync(path.join(publicDir, inTheme)))
    .digest('hex')
    .slice(0, 8);
}

/** PHP that prints the theme's favicon, unless the site owner set a Site Icon in WordPress. */
export function buildFaviconPhp(config) {
  if (!config.favicon) return '';
  const file = config.favicon.replace(/^\/+/, '').replace(/\\/g, '\\\\').replace(/'/g, "\\'");
  const type = MIME_TYPES[file.split('.').pop().toLowerCase()] || 'image/x-icon';
  const version = config._faviconVersion ? `?ver=${config._faviconVersion}` : '';
  return `
/**
 * Print the theme's favicon (generated from wp.config.ts).
 * A Site Icon set in WordPress (Settings → General) replaces it.
 */
function forgewp_add_favicon() {
    if (has_site_icon()) {
        return;
    }
    $uri = get_template_directory_uri() . '/${file}${version}';
    echo '<link rel="icon" type="${type}" href="' . esc_url($uri) . '">' . "\\n";
}
add_action('wp_head', 'forgewp_add_favicon');
`;
}
