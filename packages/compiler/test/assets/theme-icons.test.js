import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createIconRenderer } from '../../lib/theme-icons.js';
import { processMarkup } from '../../lib/markup-processor.js';

const require = createRequire(import.meta.url);
const temps = [];
afterEach(() => {
  while (temps.length) rmSync(temps.pop(), { recursive: true, force: true });
  vi.restoreAllMocks();
});

function project(source) {
  const root = mkdtempSync(path.join(tmpdir(), 'forgewp-icons-'));
  temps.push(root);
  const write = (file, text) => {
    mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
    writeFileSync(path.join(root, file), text);
  };
  write('package.json', '{"name":"theme"}');
  write('src/app/page.tsx', source);
  // Shaped like lucide-react 0.475: marked as ESM, with a CommonJS file Node can't require().
  const pkg = 'node_modules/lucide-react/';
  write(`${pkg}package.json`, JSON.stringify({
    name: 'lucide-react', type: 'module', main: 'cjs/index.js', module: 'esm/index.js',
  }));
  write(`${pkg}cjs/index.js`, "var react = require('react');");
  write(`${pkg}esm/index.js`, `
    import { createElement } from 'react';
    export const Grid2x2 = (props) => createElement('svg', props, createElement('path', { d: 'M1 1' }));
  `);
  for (const name of ['react', 'react-dom']) {
    symlinkSync(path.dirname(require.resolve(`${name}/package.json`)), path.join(root, 'node_modules', name), 'junction');
  }
  return root;
}

const icon = (name, extra = '') =>
  `<forgewp-icon-placeholder name="${name}" provider="lucide" class="size-8"${extra}></forgewp-icon-placeholder>`;

describe('<WpIcon> with a name known during export', () => {
  it('writes any icon of the installed package into the template', async () => {
    const renderIcon = await createIconRenderer(project('<WpIcon name="grid-2x2" />'));
    const html = processMarkup(icon('grid-2x2', ' aria-hidden="true"'), 'theme', null, null, { renderIcon });
    expect(html).toBe('<svg aria-hidden="true" class="size-8"><path d="M1 1"></path></svg>');
  });

  it('warns once about a name the package does not have, and keeps the PHP lookup', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const renderIcon = await createIconRenderer(project('<WpIcon name="nope" />'));
    const html = processMarkup(icon('nope') + icon('nope'), 'theme', null, null, { renderIcon });
    expect(html).toContain("forgewp_render_theme_icon('nope', 'size-8', 'lucide')");
    expect(warn).toHaveBeenCalledTimes(1);
  });

  it('leaves names that only WordPress knows to PHP', async () => {
    const renderIcon = await createIconRenderer(project('<WpIcon name="grid-2x2" />'));
    const html = processMarkup(icon('__FORGEWP_REPEATER_FIELD_icon__'), 'theme', null, null, { renderIcon });
    expect(html).toContain("forgewp_render_theme_icon($row['icon']");
  });

  it('gives nothing when the theme has no icon package', async () => {
    const root = project('<p />');
    const renderIcon = await createIconRenderer(root);
    expect(renderIcon({ name: 'grid-2x2' })).toBeNull();
  });
});
