import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  compileBlocks,
  resolveBlockTextDomain,
} from '../../lib/blocks/index.js';
import { generatePhpMarkupFromJsx } from '../../lib/blocks/php-transpiler.js';

let tempRoot;

afterEach(() => {
  if (tempRoot) fs.rmSync(tempRoot, { recursive: true, force: true });
  tempRoot = undefined;
});

const libDir = path.resolve(import.meta.dirname, '../../lib');

function makeTheme(textDomain) {
  tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'forgewp-text-domain-'));
  const themeRoot = path.join(tempRoot, 'theme');
  const outDir = path.join(tempRoot, 'out');
  const blocksDir = path.join(themeRoot, 'src', 'blocks');
  fs.mkdirSync(blocksDir, { recursive: true });
  fs.mkdirSync(outDir, { recursive: true });
  if (textDomain) {
    fs.writeFileSync(
      path.join(themeRoot, 'wp.config.ts'),
      `export default { name: 'Acme', slug: 'acme', textDomain: '${textDomain}' };\n`,
      'utf8',
    );
  }
  fs.writeFileSync(
    path.join(blocksDir, 'Greeting.tsx'),
    `import { defineBlock, __ } from '@forgewp/react';

export default defineBlock({
  name: 'greeting',
  title: 'Greeting',
  category: 'theme',
  attributes: {},
  edit: () => null,
  save: () => (
    <section>
      <h2>{__('Hello there')}</h2>
      <input placeholder={__('Search the site')} />
    </section>
  ),
});
`,
    'utf8',
  );
  return { themeRoot, outDir };
}

describe('block text domain', () => {
  it("no compiler source hard-codes another project's text domain", () => {
    const offenders = [];
    const walk = (dir) => {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) walk(full);
        else if (/\.(m?js|mts|ts)$/.test(entry.name)) {
          const src = fs.readFileSync(full, 'utf8');
          if (/__\([^)]*['"]hotelchecker24['"]/.test(src) || /\|\|\s*['"]hotelchecker24['"]/.test(src)) {
            offenders.push(path.relative(libDir, full));
          }
        }
      }
    };
    walk(libDir);
    expect(offenders).toEqual([]);
  });

  it('render.php uses the textDomain passed by the export', () => {
    const { themeRoot, outDir } = makeTheme(null);
    compileBlocks(themeRoot, outDir, { textDomain: 'acme-theme' });
    const renderPhp = fs.readFileSync(
      path.join(outDir, 'blocks', 'greeting', 'render.php'),
      'utf8',
    );
    expect(renderPhp).toContain("'acme-theme'");
    expect(renderPhp).toContain("__('Hello there', 'acme-theme')");
    expect(renderPhp).toContain("__('Search the site', 'acme-theme')");
    expect(renderPhp).not.toContain('hotelchecker24');
  });

  it("falls back to wp.config.ts's textDomain when none is passed", () => {
    const { themeRoot, outDir } = makeTheme('from-config');
    compileBlocks(themeRoot, outDir, {});
    const renderPhp = fs.readFileSync(
      path.join(outDir, 'blocks', 'greeting', 'render.php'),
      'utf8',
    );
    expect(renderPhp).toContain("__('Hello there', 'from-config')");
    expect(renderPhp).not.toContain('hotelchecker24');
  });

  it('resolveBlockTextDomain prefers the passed value, then wp.config.ts, then forgewp', () => {
    const { themeRoot } = makeTheme('from-config');
    expect(resolveBlockTextDomain(themeRoot, 'passed')).toBe('passed');
    expect(resolveBlockTextDomain(themeRoot, undefined)).toBe('from-config');
    expect(resolveBlockTextDomain(path.join(tempRoot, 'missing'), '')).toBe('forgewp');
  });

  it('generatePhpMarkupFromJsx defaults to forgewp, not a leftover domain', () => {
    const php = generatePhpMarkupFromJsx(`<p>{__('Hi')}</p>`, { attributes: {} }, {});
    expect(php).not.toBeNull();
    expect(php).toContain("'forgewp'");
    expect(php).not.toContain('hotelchecker24');
    const custom = generatePhpMarkupFromJsx(`<p>{__('Hi')}</p>`, { attributes: {} }, { textDomain: 'acme' });
    expect(custom).toContain("__('Hi', 'acme')");
  });
});
