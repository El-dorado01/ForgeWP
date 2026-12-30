import { spawnSync } from 'node:child_process';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { processMarkup } from '../../lib/markup-processor.js';
import { WpPagination } from '../../../react/src/components/WpPagination.tsx';
import { WpPagination as WpServerPagination } from '../../../react/src/server.ts';

const props = { className: 'flex [&>a]:p-2', linkClassName: 'underline', olderLabel: 'Older & wiser' };
const render = (component) => processMarkup(renderToStaticMarkup(React.createElement(component, props)), 'demo');

function runPhp(markup, page, pages) {
  const stubs = `<?php
function esc_url($s) { return htmlspecialchars($s); }
function get_query_var($k) { return ${page}; }
function get_pagenum_link($n, $escape) { return '/blog/page/' . $n . '/'; }
$GLOBALS['wp_query'] = (object) array('max_num_pages' => ${pages}); ?>`;
  const result = spawnSync('php', [], { input: stubs + markup, encoding: 'utf8' });
  expect(result.status, result.stdout + result.stderr).toBe(0);
  return result.stdout;
}

describe('<WpPagination>', () => {
  let previousWindow;
  beforeEach(() => {
    previousWindow = globalThis.window;
  });
  afterEach(() => {
    globalThis.window = previousWindow;
    delete process.env.FORGEWP_NATIVE_EXPORT;
  });

  it('prints only the links that lead to a page', () => {
    globalThis.window = { _forgeWpCompileTime: true };
    const php = render(WpPagination);
    expect(runPhp(php, 0, 1).trim()).toBe('');
    const first = runPhp(php, 0, 3);
    expect(first).toContain('<nav class="flex [&amp;&gt;a]:p-2" aria-label="Pages">');
    expect(first).toContain('<a href="/blog/page/2/" class="underline">Older &amp; wiser</a>');
    expect(first).not.toContain('Newer posts');
    const second = runPhp(php, 2, 3);
    expect(second).toContain('/blog/page/1/');
    expect(second).toContain('/blog/page/3/');
    expect(runPhp(php, 3, 3)).not.toContain('Older');
  });

  it('exports the same PHP from Next.js Server Components', () => {
    globalThis.window = { _forgeWpCompileTime: true };
    const client = render(WpPagination);
    process.env.FORGEWP_NATIVE_EXPORT = '1';
    expect(render(WpServerPagination)).toBe(client);
  });

  it('shows both links in the local preview', () => {
    const html = renderToStaticMarkup(React.createElement(WpPagination, props));
    expect(html).toContain('Newer posts');
    expect(html).toContain('Older &amp; wiser');
  });
});
