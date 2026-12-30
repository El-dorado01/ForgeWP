import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { forgewpVirtualPlugin } from '../../lib/virtual-plugin.js';

describe('forgewpVirtualPlugin (Zero-Clutter Virtual Runtime)', () => {
  let tmpDir;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'forgewp-virtual-test-'));
    fs.writeFileSync(
      path.join(tmpDir, 'package.json'),
      JSON.stringify({
        name: 'test-theme',
        dependencies: {
          '@forgewp/react': 'workspace:*',
          '@forgewp/woocommerce': 'workspace:*',
        },
      }),
    );
    fs.mkdirSync(path.join(tmpDir, 'cms'), { recursive: true });
  });

  afterEach(() => {
    try {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    } catch (e) {}
  });

  it('resolves the virtual runtime and rejects private legacy aliases', () => {
    const plugin = forgewpVirtualPlugin({ projectRoot: tmpDir });

    expect(plugin.resolveId('virtual:forgewp-runtime')).toBe(
      '\0virtual:forgewp-runtime',
    );
    expect(plugin.resolveId('@/wordpress')).toBe(null);
    expect(plugin.resolveId('src/.forgewp/wordpress')).toBe(null);
    expect(plugin.resolveId('../.forgewp/wordpress')).toBe(null);
    expect(plugin.resolveId('other-package')).toBe(null);
  });

  it("adds the classes of the generated PHP pages to the project's Tailwind CSS", () => {
    const css = path.join(tmpDir, 'app.css');
    fs.writeFileSync(css, "@import 'tailwindcss';\n");
    const code = forgewpVirtualPlugin({ projectRoot: tmpDir }).load(css);
    expect(code).toMatch(/@import 'tailwindcss';[\s\S]*@source "[^"]*php-builders\.js"/);
  });

  it('generates virtual runtime code referencing local cms/*.ts files', () => {
    fs.writeFileSync(
      path.join(tmpDir, 'cms', 'mock-data.ts'),
      'export const mockData = { post: [{ id: 1, title: "Hello" }] };',
    );
    fs.writeFileSync(
      path.join(tmpDir, 'cms', 'products.ts'),
      'export const products = [{ id: 101, name: "Chair" }];',
    );
    fs.writeFileSync(
      path.join(tmpDir, 'cms', 'menus.ts'),
      'export const menus = { primary: [] };',
    );

    const plugin = forgewpVirtualPlugin({ projectRoot: tmpDir });
    const code = plugin.load('\0virtual:forgewp-runtime');

    expect(code).toContain("import * as rawMockData from '/cms/mock-data.ts';");
    expect(code).toContain(
      "import * as rawProductsData from '/cms/products.ts';",
    );
    expect(code).toContain("import * as rawMenusData from '/cms/menus.ts';");
    expect(code).toContain('window._forgeWpMockPosts');
    expect(code).toContain('window._forgeWpMockMenus');
  });

  it('automatically injects virtual runtime into application entry file via transform hook', () => {
    const plugin = forgewpVirtualPlugin({ projectRoot: tmpDir });
    const rawCode = `import * as React from 'react';\nconsole.log('App started');`;
    const result = plugin.transform(rawCode, `${tmpDir}/src/main.tsx`);

    expect(result).not.toBeNull();
    expect(result.code).toBe(`import 'virtual:forgewp-runtime';\n` + rawCode);
  });
});

describe('dev presets from wp.config.ts', () => {
  it('builds --wp--preset--* variables and a Google Fonts URL', async () => {
    const { buildDevPresets, devPresetsScript } = await import('../../lib/dev-presets.js');
    const presets = buildDevPresets({
      settings: {
        layout: { contentSize: '720px', wideSize: '1200px' },
        color: { palette: [{ name: 'Brand', slug: 'brand', color: '#ff000c' }] },
        typography: {
          fontSizes: [{ name: 'Small', slug: 'sm', size: '0.875rem' }],
          fontFamilies: [{ name: 'Sans', slug: 'sans', fontFamily: 'Outfit, system-ui, sans-serif' }],
          googleFonts: ['Outfit:wght@400;700', 'Space Grotesk:wght@700'],
        },
      },
    });

    expect(presets.css).toContain('--wp--preset--color--brand: #ff000c;');
    expect(presets.css).toContain('--wp--preset--font-size--sm: 0.875rem;');
    expect(presets.css).toContain('--wp--preset--font-family--sans: Outfit, system-ui, sans-serif;');
    expect(presets.css).toContain('--wp--style--global--content-size: 720px;');
    expect(presets.fontsHref).toBe(
      'https://fonts.googleapis.com/css2?family=Outfit%3Awght%40400%3B700&family=Space%20Grotesk%3Awght%40700&display=swap',
    );
    expect(devPresetsScript(presets)).toContain('forgewp-dev-presets');
    expect(devPresetsScript(buildDevPresets({}))).toBe('');
  });

  it('injects the presets into the dev runtime only', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'forgewp-presets-test-'));
    try {
      fs.writeFileSync(path.join(dir, 'package.json'), JSON.stringify({ name: 'presets-theme', type: 'module' }));
      fs.writeFileSync(
        path.join(dir, 'wp.config.ts'),
        `export default { name: 'T', slug: 't', version: '0.1.0', settings: { color: { palette: [{ name: 'Brand', slug: 'brand', color: '#123456' }] } } };`,
      );

      const dev = forgewpVirtualPlugin({ projectRoot: dir });
      dev.configResolved({ command: 'serve' });
      await dev.buildStart.call({});
      const devCode = dev.load('\0virtual:forgewp-runtime');
      expect(devCode).toContain('forgewp-dev-presets');
      expect(devCode).toContain('--wp--preset--color--brand: #123456;');

      const build = forgewpVirtualPlugin({ projectRoot: dir });
      build.configResolved({ command: 'build' });
      await build.buildStart.call({});
      expect(build.load('\0virtual:forgewp-runtime')).not.toContain('forgewp-dev-presets');
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe('style from wp.config.ts', () => {
  it.each(['serve', 'build'])('reaches <PresetsStyle /> in `vite %s`', async (command) => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'forgewp-style-test-'));
    try {
      fs.writeFileSync(path.join(dir, 'package.json'), JSON.stringify({ name: 'style-theme', type: 'module' }));
      fs.writeFileSync(
        path.join(dir, 'wp.config.ts'),
        `export default { name: 'T', slug: 't', version: '0.1.0', style: 'shadcn' };`,
      );
      const plugin = forgewpVirtualPlugin({ projectRoot: dir });
      plugin.configResolved({ command });
      await plugin.buildStart.call({});
      expect(plugin.load('\0virtual:forgewp-runtime')).toContain('window._forgeWpThemeStyle = "shadcn";');
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it('sets the corners, and a `style` prop wins', async () => {
    const { PresetsStyle } = await import('../../../react/src/components/PresetsStyle.tsx');
    const css = (props) => JSON.stringify(PresetsStyle(props));
    const had = 'window' in globalThis;
    const previous = globalThis.window;
    try {
      globalThis.window = {};
      expect(css({})).toContain('--radius: 0px;');
      globalThis.window = { _forgeWpThemeStyle: 'shadcn' };
      expect(css({})).toContain('--radius: 0.5rem;');
      expect(css({ style: 'forgewp' })).toContain('--radius: 0px;');
    } finally {
      if (had) globalThis.window = previous;
      else delete globalThis.window;
    }
  });
});

describe('palette slugs that clash with WordPress classes', () => {
  it('warns for text, link and border slugs only', async () => {
    const { findClashingPaletteSlugs, paletteSlugWarning } = await import('../../lib/palette-slugs.js');
    const config = (slugs) => ({ settings: { color: { palette: slugs.map((slug) => ({ name: slug, slug, color: '#000' })) } } });
    expect(findClashingPaletteSlugs(config(['brand', 'background', 'foreground']))).toEqual([]);
    expect(paletteSlugWarning(config(['brand', 'foreground']))).toBeNull();
    expect(findClashingPaletteSlugs(config(['brand', 'text', 'link', 'border']))).toEqual(['text', 'link', 'border']);
    const w = paletteSlugWarning(config(['text']));
    expect(w.code).toBe('palette-slug-clash');
    expect(w.message).toContain('has-text-color');
  });
});
