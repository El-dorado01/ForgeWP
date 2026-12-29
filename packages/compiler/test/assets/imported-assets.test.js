import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { AssetGraph } from '../../lib/assets/asset-graph.js';
import { createImportedAssetReplacer } from '../../lib/assets/imported-assets.js';
import { processMarkup } from '../../lib/markup-processor.js';

const temps = [];
afterEach(() => {
  while (temps.length) rmSync(temps.pop(), { recursive: true, force: true });
});

function setup(assetFiles = {}) {
  const themeRoot = mkdtempSync(path.join(tmpdir(), 'forgewp-imported-'));
  temps.push(themeRoot);
  const outDir = path.join(themeRoot, 'out');
  mkdirSync(path.join(themeRoot, 'src/assets'), { recursive: true });
  mkdirSync(outDir);
  return { themeRoot, outDir, replace: createImportedAssetReplacer({ themeRoot, outDir, assetFiles }) };
}

const HERO = '__FORGEWP_ASSET__src/assets/hero.jpg';

describe('Images imported from src/assets', () => {
  it('points <WpImage> and <img> at the packaged file, without PHP inside PHP', () => {
    const { replace } = setup({ 'src/assets/hero.jpg': 'assets/hero-abc123.jpg' });
    for (const tag of [
      `<forgewp-image data-src="${HERO}" data-alt="Hero"></forgewp-image>`,
      `<img src="${HERO}" alt="Hero"/>`,
    ]) {
      const html = replace(processMarkup(tag));
      expect(html).toContain("get_theme_file_uri( 'assets/hero-abc123.jpg' )");
      expect(html).not.toContain('get_template_directory_uri');
    }
  });

  it('still gives a full URL outside get_theme_file_uri', () => {
    const { replace } = setup({ 'src/assets/hero.jpg': 'assets/hero-abc123.jpg' });
    expect(replace(`<div style="background-image:url(${HERO})">`)).toBe(
      '<div style="background-image:url(<?php echo esc_url( get_template_directory_uri() ); ?>/assets/hero-abc123.jpg)">',
    );
  });

  it('copies a small file that Vite inlined, so the template has something to show', () => {
    const { themeRoot, outDir, replace } = setup();
    writeFileSync(path.join(themeRoot, 'src/assets/mark.svg'), '<svg/>');
    const html = replace("get_theme_file_uri( '__FORGEWP_ASSET__src/assets/mark.svg' )");
    const file = html.match(/'(assets\/mark-[0-9a-f]{8}\.svg)'/)[1];
    expect(existsSync(path.join(outDir, file))).toBe(true);
  });

  it('uses the WebP variants and the real size of the image', () => {
    const { themeRoot, replace } = setup({ 'src/assets/hero.jpg': 'assets/hero-abc123.jpg' });
    const graph = new AssetGraph(themeRoot);
    graph.addAsset({
      id: '../assets/hero.jpg',
      source: '../assets/hero.jpg',
      resolvedPath: path.join(themeRoot, 'src/assets/hero.jpg'),
      width: 90,
      variants: [
        { width: 480, height: 320, publicUrl: 'assets/images/hero-480w.webp' },
        { width: 1200, height: 800, publicUrl: 'assets/images/hero-1200w.webp' },
      ],
    });
    const html = replace(processMarkup(`<forgewp-image data-src="${HERO}"></forgewp-image>`, 'theme', null, graph));
    expect(html).toContain("src=\"<?php echo esc_url( get_theme_file_uri( 'assets/images/hero-1200w.webp' ) ); ?>\"");
    expect(html).toContain('width="1200" height="800"');
    const small = processMarkup(`<img src="${HERO}" width="90">`, 'theme', null, graph);
    expect(small).toContain('height="60"');
  });
});
