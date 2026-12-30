import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import sharp from 'sharp';
import { matchImageShape, useWpMeta } from '../../../react/src/hooks.ts';
import { WpImage as ClientImage } from '../../../react/src/components/WpImage.tsx';
import { createWpServerClient, defineEditable, image, repeater, text, WpImage, WpRepeater } from '../../../react/src/server.ts';
import { bundleNextIslands } from '../../lib/next-islands.js';
import { rewriteNextMediaUrlsInMarkup } from '../../lib/next-export-experimental.js';
import { processMarkup } from '../../lib/markup-processor.js';

// What `import desk from './desk.jpg'` gives in Next.js.
const desk = { src: '/_next/static/media/desk.36e5fbhtjad09.jpg', width: 1600, height: 1000, blurDataURL: 'data:x' };
const schema = defineEditable({
  photo: image({ default: desk }),
  path: image({ default: '/hall.jpg' }),
  rows: repeater({ fields: { name: text(), pic: image() }, default: [{ name: 'One', pic: desk }] }),
});
const h = React.createElement;
const html = (node) => renderToStaticMarkup(node);

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

async function page() {
  const fields = await createWpServerClient({ fixtures: {} }).getEditable(schema, { path: '/' });
  return html(
    h('main', null,
      h(WpImage, { src: fields.photo, alt: 'Desk', style: { opacity: 0.5 } }),
      h('img', { src: fields.photo.src, alt: 'Plain' }),
      h(WpImage, { src: fields.path, alt: 'Path' }),
      h(WpRepeater, { name: 'rows', defaultValue: fields.rows }, (row) => h(WpImage, { key: row.name, src: row.pic, alt: row.name })),
    ),
  );
}

describe('Photo fields in Next.js Server Components', () => {
  it('shows the default photos in development', async () => {
    const markup = await page();
    expect(markup).toContain(`<img src="${desk.src}" alt="Desk" width="1600" height="1000"`);
    expect(markup).toContain('<img src="/hall.jpg" alt="Path"');
    expect(markup).toContain(`<img src="${desk.src}" alt="One"`);
    expect(markup).not.toMatch(/forgewp-|__FORGEWP_/);
  });

  it('exports live fields, with the packaged photo as their default', async () => {
    vi.stubEnv('FORGEWP_NATIVE_EXPORT', '1');
    const { appHtml } = rewriteNextMediaUrlsInMarkup({ appHtml: await page() });
    const php = processMarkup(appHtml, 'td');
    expect(php).not.toMatch(/__FORGEWP_|_next|object Object/);
    expect(php).toContain("forgewp_get_image_value( 'photo' )");
    expect(php).toContain("get_theme_file_uri( 'assets/media/desk.36e5fbhtjad09.jpg' )");
    expect(php).toContain("forgewp_get_repeater_field($repeater_key, $sub_fields)");
    expect(php).toContain("isset( $row['pic'] )");
  });

  it('gives photos from WordPress a src for next/image', async () => {
    const photo = { id: 7, url: 'https://cms.test/a.jpg', alt: 'A', width: 10, height: 5 };
    const client = createWpServerClient({ editables: { '/': { fields: { photo, rows: [{ name: 'X', pic: photo }] } } } });
    const fields = await client.getEditable(schema, { path: '/' });
    expect(fields.photo).toEqual({ ...photo, src: photo.url });
    expect(fields.rows[0].pic.src).toBe(photo.url);
  });
});

describe('Photo fields in client components', () => {
  function Photo() {
    const photo = useWpMeta('photo', desk);
    return h('div', null, h(ClientImage, { src: photo, alt: 'A' }), h('img', { src: photo.src, alt: 'B' }));
  }

  it('is live in the native export, and a plain image on a Next.js server', () => {
    expect(html(h(Photo))).toContain(`<img src="${desk.src}" alt="A"`);
    vi.stubEnv('FORGEWP_NATIVE_EXPORT', '1');
    expect(html(h(Photo)).match(/<(?:forgewp-image|img) [^>]*src="__FORGEWP_META_photo_DEFAULT_/g)).toHaveLength(2);
  });

  it("gives a hydrated photo the shape of the field's default", () => {
    const stored = { id: 7, url: 'https://x.test/a.jpg', alt: '' };
    expect(matchImageShape(stored, '/a.jpg')).toBe(stored.url);
    expect(matchImageShape(stored, desk).src).toBe(stored.url);
    expect(matchImageShape(stored, undefined)).toBe(stored);
    expect(matchImageShape([{ name: 'A', pic: stored }], [{ name: '', pic: '/a.jpg' }])).toEqual([{ name: 'A', pic: stored.url }]);
  });
});

describe('Photos in Next.js hydration islands', () => {
  it('bundles imported images and next/image', async () => {
    const root = mkdtempSync(path.join(process.cwd(), '.tmp-next-photo-'));
    try {
      mkdirSync(path.join(root, 'src/components'), { recursive: true });
      await sharp({ create: { width: 4, height: 2, channels: 3, background: 'red' } }).jpeg().toFile(path.join(root, 'src/components/desk.jpg'));
      writeFileSync(
        path.join(root, 'src/components/Gallery.tsx'),
        `'use client';
import Image from 'next/image';
import { useState } from 'react';
import desk from './desk.jpg';
export function Gallery() { const [n, setN] = useState(0); return <button onClick={() => setN(n + 1)}><Image src={desk} alt="Desk" /></button>; }`,
      );
      const outDir = path.join(root, 'out');
      await bundleNextIslands(root, outDir, ['gallery']);
      const code = readFileSync(path.join(outDir, 'assets/islands/gallery.js'), 'utf8');
      const [photo] = readdirSync(path.join(outDir, 'assets/islands/media'));
      expect(photo).toMatch(/^desk-[a-f0-9]{8}\.jpg$/);
      expect(code).toContain(`./media/${photo}`);
      expect(code).toMatch(/width:4,height:2/);
      expect(code).not.toContain('_next/image');
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});
