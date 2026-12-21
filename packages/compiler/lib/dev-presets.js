/**
 * Dev-server WordPress presets.
 *
 * In WordPress, `theme.json` presets become `--wp--preset--*` custom properties that
 * core prints on every page, and the export enqueues the configured Google Fonts.
 * The Vite dev server has no WordPress, so without this the Tailwind tokens in
 * `globals.css` (`--color-brand: var(--wp--preset--color--brand, <fallback>)`) would
 * always show their fallbacks in `pnpm dev` and differ from the exported theme.
 *
 * The virtual runtime calls this with the loaded `wp.config.ts` so dev matches export.
 */

const toCssSlug = (slug) => String(slug ?? '').trim();

/**
 * @param {any} config Loaded wp.config.ts
 * @returns {{ css: string, fontsHref: string }}
 */
export function buildDevPresets(config = {}) {
  const settings = config?.settings || {};
  const lines = [];

  for (const c of settings.color?.palette || []) {
    if (c?.slug && c?.color) lines.push(`--wp--preset--color--${toCssSlug(c.slug)}: ${c.color};`);
  }
  for (const f of settings.typography?.fontSizes || []) {
    if (f?.slug && f?.size) lines.push(`--wp--preset--font-size--${toCssSlug(f.slug)}: ${f.size};`);
  }
  for (const f of settings.typography?.fontFamilies || []) {
    if (f?.slug && f?.fontFamily) lines.push(`--wp--preset--font-family--${toCssSlug(f.slug)}: ${f.fontFamily};`);
  }
  if (settings.layout?.contentSize) lines.push(`--wp--style--global--content-size: ${settings.layout.contentSize};`);
  if (settings.layout?.wideSize) lines.push(`--wp--style--global--wide-size: ${settings.layout.wideSize};`);

  const css = lines.length ? `:root {\n  ${lines.join('\n  ')}\n}\n` : '';

  const googleFonts = (settings.typography?.googleFonts || []).filter(
    (f) => typeof f === 'string' && f.trim(),
  );
  const fontsHref = googleFonts.length
    ? `https://fonts.googleapis.com/css2?family=${googleFonts
        .map((f) => encodeURIComponent(f.trim()))
        .join('&family=')}&display=swap`
    : '';

  return { css, fontsHref };
}

/**
 * Browser code for the virtual runtime: writes (or replaces) one <style> and one
 * font <link> in <head>. Runs before the app renders, so there is no flash.
 */
export function devPresetsScript(presets) {
  const { css, fontsHref } = presets;
  if (!css && !fontsHref) return '';
  return `(function (d, p) {
  if (!d || !d.head) return;
  var s = d.getElementById('forgewp-dev-presets');
  if (p.css) {
    if (!s) { s = d.createElement('style'); s.id = 'forgewp-dev-presets'; d.head.prepend(s); }
    s.textContent = p.css;
  }
  var l = d.getElementById('forgewp-dev-fonts');
  if (p.fontsHref) {
    if (!l) { l = d.createElement('link'); l.id = 'forgewp-dev-fonts'; l.rel = 'stylesheet'; d.head.appendChild(l); }
    if (l.href !== p.fontsHref) l.href = p.fontsHref;
  }
})(typeof document !== 'undefined' ? document : null, ${JSON.stringify({ css, fontsHref })});`;
}
