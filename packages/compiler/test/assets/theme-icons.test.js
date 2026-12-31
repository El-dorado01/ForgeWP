import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { buildEditorIconRegistry, buildPhpIconSvgMapLiteral } from '../../lib/icon-registry.js';
import { collectThemeIcons, createIconRenderer } from '../../lib/theme-icons.js';
import { processMarkup } from '../../lib/markup-processor.js';

const require = createRequire(import.meta.url);
const temps = [];
afterEach(() => {
  while (temps.length) rmSync(temps.pop(), { recursive: true, force: true });
  vi.restoreAllMocks();
});

function project(source, files = {}) {
  const root = mkdtempSync(path.join(tmpdir(), 'forgewp-icons-'));
  temps.push(root);
  const write = (file, text) => {
    mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
    writeFileSync(path.join(root, file), text);
  };
  write('package.json', '{"name":"theme"}');
  write('src/app/page.tsx', source);
  for (const [file, text] of Object.entries(files)) write(file, text);
  // Shaped like lucide-react 0.475: marked as ESM, with a CommonJS file Node can't require().
  const pkg = 'node_modules/lucide-react/';
  write(`${pkg}package.json`, JSON.stringify({
    name: 'lucide-react', type: 'module', main: 'cjs/index.js', module: 'esm/index.js',
  }));
  write(`${pkg}cjs/index.js`, "var react = require('react');");
  write(`${pkg}esm/index.js`, `
    import { createElement } from 'react';
    export const Grid2x2 = (props) => createElement('svg', props, createElement('path', { d: 'M1 1' }));
    const named = (d) => (props) => createElement('svg', props, createElement('path', { d }));
    export const Lightbulb = named('M2 2');
    export const TriangleAlert = named('M3 3');
    export const Megaphone = named('M4 4');
    export const Rocket = named('M5 5');
    export const Star = named('M6 6');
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

describe('icons that WordPress looks up by name (blocks and icon fields)', () => {
  const collect = async (files, page = '<WpIcon name="star" />') => {
    const root = project(page, files);
    return collectThemeIcons(root, await createIconRenderer(root));
  };

  it('collects fixed names, the options of an icon control, and rows of data', async () => {
    const icons = await collect({
      'src/blocks/Note.tsx': `export default defineBlock({
        name: 'note', icon: 'megaphone',
        attributes: {
          mark: { type: 'string', control: 'icon', default: 'lightbulb', options: ['lightbulb', { label: 'Careful', value: 'triangle-alert' }] },
        },
        edit: ({ attributes }) => <WpIcon name={attributes.mark} />,
        save: ({ attributes }) => <WpIcon name={attributes.big ? 'grid-2x2' : attributes.mark} />,
      });`,
      'cms/editables/front-page.ts': `export const editable = defineEditable({
        rows: repeater({ fields: { symbol: icon({ label: 'Symbol' }) }, default: [{ symbol: 'rocket' }] }),
      });`,
    });
    // Not the block's own icon, which is a Dashicon, and not the built-in "star".
    expect(Object.keys(icons).sort()).toEqual(['grid-2x2', 'lightbulb', 'rocket', 'triangle-alert']);
    expect(icons.lightbulb).toBe('<svg><path d="M2 2"></path></svg>');
  });

  it('warns about a wrong name in a block, and stays quiet about other text', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const icons = await collect({
      'src/blocks/A.tsx': `const iconPosition = 'left';
        export const A = () => <><WpIcon name="ligthbulb" /><WpIcon provider="dashicons" name="admin-site" /></>;`,
    });
    expect(icons).toEqual({});
    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn.mock.calls[0][0]).toContain('ligthbulb');
  });

  it('adds them to the list in functions.php and in the editor', () => {
    const icons = { lightbulb: "<svg data-x='1'></svg>" };
    expect(buildPhpIconSvgMapLiteral(icons)).toContain("'lightbulb'  => '<svg data-x=\\'1\\'></svg>',");
    expect(Object.keys(buildEditorIconRegistry(icons))).toEqual(expect.arrayContaining(['lightbulb', 'star']));
  });
});
