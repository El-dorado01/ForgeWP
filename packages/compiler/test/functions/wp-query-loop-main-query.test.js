import { afterEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { WpQueryLoop } from '../../../react/src/components/WpQueryLoop.tsx';
import { isComponentInteractive } from '../../lib/hydration/is-interactive.js';
import { useWpArchiveTitle } from '../../../react/src/hooks.ts';
import { processMarkup } from '../../lib/markup-processor.js';

const hadWindow = 'window' in globalThis;

afterEach(() => {
  if (!hadWindow) delete globalThis.window;
  else delete globalThis.window._forgeWpCompileTime;
});

function compileTimeMarkup(props) {
  if (!hadWindow) globalThis.window = {};
  globalThis.window._forgeWpCompileTime = true;
  return renderToStaticMarkup(
    React.createElement(WpQueryLoop, props, React.createElement('p', null, 'x')),
  );
}

describe('Vite WpQueryLoop useMainQuery marker', () => {
  it('omits mainquery when useMainQuery is unset, so the template decides', () => {
    expect(compileTimeMarkup({ postType: 'post' })).not.toContain('mainquery');
  });

  it('passes useMainQuery through to the export marker', () => {
    expect(compileTimeMarkup({ postType: 'post', useMainQuery: true })).toContain(
      'mainquery="true"',
    );
    expect(compileTimeMarkup({ postType: 'post', useMainQuery: false })).toContain(
      'mainquery="false"',
    );
  });
});

describe('post-context hooks that export as PHP do not force hydration', () => {
  let dir;
  afterEach(() => {
    if (dir) fs.rmSync(dir, { recursive: true, force: true });
    dir = undefined;
  });

  it('a post card using permalink, date, field and taxonomy hooks stays static', () => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'forgewp-static-card-'));
    const file = path.join(dir, 'PostCard.tsx');
    fs.writeFileSync(
      file,
      `import { WpQueryLoop, useWpArchiveTitle, useWpTitle, useWpPermalink, useWpDate, useWpField, useWpTaxonomyList, useWpPagePath } from '@forgewp/react';
function Card() {
  const heading = useWpArchiveTitle();
  const title = useWpTitle();
  const link = useWpPermalink();
  const date = useWpDate();
  const readTime = useWpField('read_time');
  const cats = useWpTaxonomyList('category');
  const about = useWpPagePath('about', '/about');
  return <article><h1>{heading}</h1><a href={link}>{title}</a><time>{date}</time><span>{readTime}{cats}</span><a href={about}>About</a></article>;
}
export default function Archive() {
  return <WpQueryLoop postType="post"><Card /></WpQueryLoop>;
}
`,
      'utf8',
    );
    expect(isComponentInteractive(file)).toBe(false);
  });
});

describe('useWpArchiveTitle', () => {
  it('is public, shows the fallback in dev and exports as the_archive_title(), or the page title on the Posts page', () => {
    const indexSrc = fs.readFileSync(
      path.resolve(import.meta.dirname, '../../../react/src/index.ts'),
      'utf8',
    );
    expect(indexSrc).toMatch(/\buseWpArchiveTitle,/);
    expect(useWpArchiveTitle('Category: News')).toBe('Category: News');
    if (!hadWindow) globalThis.window = {};
    globalThis.window._forgeWpCompileTime = true;
    const token = useWpArchiveTitle();
    expect(processMarkup(`<h1>${token}</h1>`, 'acme')).toBe(
      '<h1><?php if ( is_home() && ! is_front_page() ) { single_post_title(); } else { the_archive_title(); } ?></h1>',
    );
  });
});
