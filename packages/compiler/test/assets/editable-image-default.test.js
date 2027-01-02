import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { createImportedAssetReplacer, resolveHeadAssets, resolveImportedAssetDefaults } from '../../lib/assets/imported-assets.js';
import { buildFunctionsPhp } from '../../lib/functions/index.js';
import { scanForEditableSchemas } from '../../lib/hydration/editable-schemas.js';
import { processMarkup } from '../../lib/markup-processor.js';

const temps = [];
afterEach(() => {
  while (temps.length) rmSync(temps.pop(), { recursive: true, force: true });
});

const IMPORTED = '__FORGEWP_ASSET__src/assets/desk.jpg';
// What useWpMeta(key, value) returns during export.
const meta = (key, value, post = '') =>
  `__FORGEWP_META_${key}${post}_DEFAULT_${encodeURIComponent(value).replace(/_/g, '%5F')}__`;
const image = (src, attrs = '') => `<forgewp-image data-src="${src}" ${attrs}></forgewp-image>`;
const replaceImported = createImportedAssetReplacer({
  themeRoot: '/nowhere',
  outDir: '/nowhere',
  assetFiles: { 'src/assets/desk.jpg': 'assets/desk-abc123.jpg' },
});
const compile = (html) => replaceImported(processMarkup(html, 'td'));

/** Runs a compiled template with small stand-ins for WordPress. */
function render(php, { value = '' } = {}) {
  const script = `<?php
error_reporting(E_ALL);
function esc_url($v) { return $v; }
function esc_html($v) { return htmlspecialchars($v, ENT_QUOTES, 'UTF-8', false); }
function esc_attr($v) { return esc_html($v); }
function get_the_ID() { return 1; }
function get_the_title() { return 'Say "hi"'; }
function get_post_meta($id, $key) { return $GLOBALS['value']; }
function get_option($key, $default = false) { return $GLOBALS['value'] ?: $default; }
function forgewp_resolve_front_page_id() { return 5; }
function forgewp_get_image_value($key, $post = null) { return $GLOBALS['value']; }
function forgewp_get_meta_value($key, $default) { return $default; }
function forgewp_resolve_image_source($v) { return $v === '' || $v === false ? '' : (is_numeric($v) ? "/uploads/$v.jpg" : (strpos($v, '://') ? $v : '/theme/' . ltrim($v, '/'))); }
function get_theme_file_uri($v) { return '/theme/' . $v; }
function wp_get_attachment_image($id, $size, $icon, $attrs) { return "<img data-attachment=\\"$id\\" alt=\\"" . esc_attr($attrs['alt'] ?? '') . '">'; }
$row = array('pic' => $value = ${JSON.stringify(value)}, 'cap' => 'Row');
?>${php}`;
  const run = spawnSync('php', { input: script, encoding: 'utf8' });
  expect(run.status, run.stdout + run.stderr).toBe(0);
  expect(run.stdout).not.toMatch(/Warning|Deprecated|<\?php|__FORGEWP_/);
  return run.stdout;
}

describe('Editable photos with a default', () => {
  it.each([
    ['a public/ path', '/assets/hall.jpg', '/theme/assets/hall.jpg'],
    ['an imported image', IMPORTED, '/theme/assets/desk-abc123.jpg'],
    ['the wrapped marker of a real export', `__FORGEWP_URLENCODE_START__${IMPORTED}__FORGEWP_URLENCODE_END__`, '/theme/assets/desk-abc123.jpg'],
    ['a URL', 'https://x.test/a.jpg', 'https://x.test/a.jpg'],
    ['an image object', JSON.stringify({ url: '/assets/o.jpg', alt: 'x' }), '/theme/assets/o.jpg'],
  ])('shows %s until an editor picks a photo', (_name, value, url) => {
    const wpImage = compile(image(meta('photo', value), 'data-alt="Desk"'));
    expect(render(wpImage)).toContain(`<img src="${url}" alt="Desk"`);
    expect(render(wpImage, { value: '42' })).toBe('<img data-attachment="42" alt="Desk">');
    expect(render(wpImage, { value: 'https://x.test/b.jpg' })).toContain('src="https://x.test/b.jpg"');

    if (value.startsWith('{')) return;
    const plain = compile(`<img src="${meta('photo', value)}" alt="Desk"/>`);
    expect(render(plain)).toBe(`<img src="${url}" alt="Desk"/>`);
    expect(render(plain, { value: '42' })).toBe('<img src="/uploads/42.jpg" alt="Desk"/>');
  });

  it('keeps the style and other attributes of <WpImage>', () => {
    const php = compile(image(meta('photo', '/assets/a.jpg'), 'data-alt="Desk" style="opacity:0.5" title="Hi"'));
    expect(render(php)).toContain('style="opacity:0.5" title="Hi"');
    expect(php).toContain("'style' => 'opacity:0.5', 'title' => 'Hi'");
  });

  it('reads an imported image object as a real export writes it', () => {
    const value = JSON.stringify({ url: IMPORTED, alt: "Tom's desk" }).replace(/"/g, '&quot;').replace(/'/g, '&#x27;');
    const php = compile(image(`__FORGEWP_META_photo_DEFAULT___FORGEWP_URLENCODE_START__${value}__FORGEWP_URLENCODE_END____`));
    expect(render(php)).toContain('<img src="/theme/assets/desk-abc123.jpg" alt="Tom\'s desk"');
    expect(render(php, { value: '42' })).toContain('data-attachment="42"');
  });

  it('prints nothing when there is no photo and no default', () => {
    expect(render(compile(image(meta('photo', ''))))).toBe('');
  });

  it('reads a photo of the front page', () => {
    const php = compile(image(meta('photo', '/a.jpg', '_POST_front')));
    expect(php).toContain("forgewp_get_image_value( 'photo', forgewp_resolve_front_page_id() )");
  });

  it('keeps the image whole when the alt text comes from WordPress', () => {
    const alt = meta('photo_alt', 'A "red" desk > chair');
    const html = render(compile(image('/assets/a.jpg', `data-alt="${alt}"`)));
    expect(html).toContain('alt="A &quot;red&quot; desk &gt; chair"');
    const title = render(compile(image('/assets/a.jpg', 'data-alt="__FORGEWP_THE_TITLE__"')));
    expect(title).toContain('alt="Say &quot;hi&quot;"');
  });

  it('works for custom fields, repeater rows, options and the featured image', () => {
    for (const src of ['__FORGEWP_CUSTOM_FIELD__photo__', '__FORGEWP_REPEATER_FIELD_pic__', '__FORGEWP_OPTION_photo__']) {
      const php = compile(image(src));
      expect(render(php), src).toBe('');
      expect(render(php, { value: '7' }), src).toContain('data-attachment="7"');
      expect(render(php, { value: '/assets/r.jpg' }), src).toContain('src="/theme/assets/r.jpg"');
    }
    expect(compile(image('__FORGEWP_THE_POST_THUMBNAIL_URL__'))).toContain('get_post_thumbnail_id( get_the_ID() )');
  });
});

describe('Schemas with an imported default photo', () => {
  function project() {
    const root = mkdtempSync(path.join(tmpdir(), 'forgewp-photo-'));
    temps.push(root);
    mkdirSync(path.join(root, 'cms/editables'), { recursive: true });
    writeFileSync(
      path.join(root, 'cms/editables/about.ts'),
      `import { defineEditable, image, text } from '@forgewp/react';
import desk from '../../src/assets/desk.jpg';
import team from "@/assets/desk.jpg";
export const editable = defineEditable({
  title: text({ default: 'About' }),
  photo: image({ default: desk }),
  team: image({ default: team }),
});`,
    );
    return root;
  }

  it('keeps the fields and points the default at the packaged file', () => {
    const schemas = scanForEditableSchemas(project());
    expect(schemas.about.photo.default).toBe(IMPORTED);
    resolveImportedAssetDefaults(schemas, replaceImported.packagedPath);
    expect(schemas.about.photo.default).toBe('/assets/desk-abc123.jpg');
    expect(schemas.about.team.default).toBe('/assets/desk-abc123.jpg');
    expect(schemas.about.title.default).toBe('About');
  });

  it('does not save the default photo into new pages', () => {
    const schemas = { about: { title: { type: 'text', default: 'About' }, photo: { type: 'image', default: '/assets/desk-abc123.jpg' } } };
    const php = buildFunctionsPhp({ name: 'T', textDomain: 't', version: '1.0.0' }, { cssFile: 'a.css', jsFiles: [] }, [], '', [], {}, null, [], schemas);
    const seeded = php.slice(php.indexOf("'page-about.php' => array("), php.indexOf("'page-about.php' => array(") + 200);
    expect(seeded).toContain("'title' => 'About'");
    expect(seeded).not.toContain('desk-abc123');
    // ACF would save its default_value on the first "Save" too.
    expect(php).not.toContain("'default_value' => '/assets/desk-abc123.jpg'");
  });
});

describe('Links in the head', () => {
  it('points files of the theme at the theme, and drops photos that only WordPress knows', () => {
    const outDir = mkdtempSync(path.join(tmpdir(), 'forgewp-head-'));
    temps.push(outDir);
    writeFileSync(path.join(outDir, 'icon.svg'), '<svg/>');
    const html = resolveHeadAssets(
      `<link rel="preload" as="image" href="${meta('photo', '/a.jpg')}"/><link rel="icon" href="/icon.svg?v=1"/><link rel="canonical" href="/about"/>`,
      outDir,
    );
    expect(html).toBe(
      `<link rel="icon" href="<?php echo esc_url( get_theme_file_uri( 'icon.svg' ) ); ?>?v=1"/><link rel="canonical" href="/about"/>`,
    );
  });
});
