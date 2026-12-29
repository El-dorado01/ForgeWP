import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { processMarkup } from '../../lib/markup-processor.js';
import { WpMenu } from '../../../react/src/components/WpMenu.tsx';

const mockItems = [{ title: 'Build-time item', url: '/build-time' }];

function render(props) {
  return processMarkup(renderToStaticMarkup(React.createElement(WpMenu, props)), 'demo');
}

function runPhp(markup, items) {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'forgewp-wp-menu-'));
  try {
    writeFileSync(path.join(dir, 'header.php'), markup);
    writeFileSync(
      path.join(dir, 'run.php'),
      `<?php
function esc_html($s) { return htmlspecialchars((string) $s, ENT_QUOTES, 'UTF-8'); }
function esc_attr($s) { return esc_html($s); }
function esc_url($s) { return esc_html($s); }
function forgewp_resource_lang($r) { return 'en'; }
function forgewp_menu_items($location, $lang) {
  return $location === 'primary' && $lang === 'en' ? json_decode(base64_decode('${Buffer.from(JSON.stringify(items)).toString('base64')}'), true) : array();
}
include __DIR__ . '/header.php';
`,
    );
    const result = spawnSync('php', [path.join(dir, 'run.php')], { encoding: 'utf8' });
    expect(result.status, result.stdout + result.stderr).toBe(0);
    return result.stdout;
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

describe('<WpMenu> in an exported theme', () => {
  let previousWindow;
  beforeEach(() => {
    previousWindow = globalThis.window;
    globalThis.window = {
      _forgeWpCompileTime: true,
      _forgeWpMockMenus: { primary: mockItems },
    };
  });
  afterEach(() => {
    globalThis.window = previousWindow;
  });

  it('prints the menu assigned in WordPress with the same markup as the component', () => {
    const props = {
      location: 'primary',
      ariaLabel: 'Main menu',
      className: 'flex gap-6',
      linkClassName: 'hover:text-brand [&>svg]:h-4',
      submenuClassName: 'absolute',
    };
    const items = [
      { id: 1, title: 'Home', url: 'https://example.com/', target: '', classes: [], children: [] },
      {
        id: 2,
        title: 'Q & A',
        url: 'https://example.com/qa/',
        target: '_blank',
        classes: ['is-new'],
        children: [
          { id: 3, title: 'Docs', url: 'https://example.com/docs/', target: '', classes: [], children: [] },
        ],
      },
    ];
    const php = render(props);
    expect(php).not.toContain('Build-time item');
    expect(php).not.toContain('data-forgewp-menu');

    globalThis.window = { _forgeWpMockMenus: { primary: items } };
    expect(runPhp(php, items)).toBe(renderToStaticMarkup(React.createElement(WpMenu, props)));
  });

  it('prints an empty nav when the menu has no items', () => {
    expect(runPhp(render({ location: 'primary', className: 'flex' }), [])).toBe('<nav class="flex"></nav>');
  });

  it('keeps build-time items for `items` and `renderItem`', () => {
    expect(render({ items: mockItems })).toContain('Build-time item');
    const custom = render({ renderItem: (item) => React.createElement('b', null, item.title) });
    expect(custom).toContain('<b>Build-time item</b>');
    expect(custom).not.toContain('<?php');
  });
});
