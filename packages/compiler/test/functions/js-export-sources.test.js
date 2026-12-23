import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { loadTranslationsData, writeTranslationsData } from '../../lib/functions/load-translations.js';
import { loadProductsData } from '../../lib/functions/seed-products.js';
import { collectCandidateFiles } from '../../lib/hydration/island-split.js';
import { findComponentPath, scanForHydrationIslands } from '../../lib/hydration/islands-scanner.js';
import { isIslandSource } from '../../lib/hydration/resolve-island-chunk.js';
import { transformThemeFile } from '../../lib/hydration/transform.js';
import { resolveComponentFile } from '../../lib/project-language.js';
import { extractSeoPropsFromSource } from '../../lib/seo-schema.js';
import { discoverReactTemplates, resolvePageTemplateIntent } from '../../lib/template-discovery.js';

const COUNTER = `import { useState } from 'react';
export function Counter() {
  const [n, setN] = useState(0);
  return <button onClick={() => setN(n + 1)}>{n}</button>;
}
`;
const PAGE = `import { Counter } from '@/components/counter';
export default function Page() {
  return <main><h1>Hi</h1><Counter /></main>;
}
`;

// The export used to look for .ts/.tsx files only, so a project created with
// `--js` failed on "Cannot find module src/app/page.tsx".
describe.each([
  ['TypeScript', 'tsx', 'ts'],
  ['JavaScript', 'jsx', 'js'],
])('export sources in a %s project', (_label, jsx, js) => {
  let root;
  const write = (rel, content) => {
    const file = path.join(root, rel);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, content);
    return file;
  };

  beforeEach(() => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), 'forgewp-sources-'));
    write(js === 'ts' ? 'wp.config.ts' : 'wp.config.js', 'export default {};\n');
  });
  afterEach(() => fs.rmSync(root, { recursive: true, force: true }));

  it('finds the page, WordPress templates and page templates', () => {
    const page = write(`src/app/page.${jsx}`, PAGE);
    for (const name of ['single', 'archive', '404', 'taxonomy-genre', 'cpts/single-book', 'pages/About', 'pages/placeholder']) {
      write(`src/app/${name}.${jsx}`, PAGE);
    }
    expect(resolveComponentFile(path.join(root, 'src/app/page'))).toBe(page);
    const { roots, pages } = discoverReactTemplates(root);
    expect(roots).toEqual([`404.${jsx}`, `archive.${jsx}`, `single.${jsx}`, `taxonomy-genre.${jsx}`, `cpts/single-book.${jsx}`]);
    expect(pages).toEqual([`About.${jsx}`]);
    expect(resolvePageTemplateIntent(`AboutUs.${jsx}`)).toMatchObject({ kind: 'page', wordpressFile: 'page-about-us.php' });
  });

  it('hydrates interactive components and pages', () => {
    const counter = write(`src/components/counter.${jsx}`, COUNTER);
    const page = write(`src/app/page.${jsx}`, PAGE);
    write(`src/app/cpts/archive-book.${jsx}`, COUNTER.replace('function Counter', 'default function Books'));
    expect(scanForHydrationIslands(root).sort()).toEqual(['archive-book', 'counter']);
    expect(findComponentPath(root, 'counter')).toBe(counter);
    expect(transformThemeFile(PAGE, page, root)).toContain('<Hydrate id="counter">');
    expect(collectCandidateFiles(root)).toContain(counter);
    expect(isIslandSource(`src/components/counter.${jsx}`, 'Counter', 'counter')).toBe(true);
    expect(isIslandSource(`src/components/counter-card.${jsx}`, 'Counter', 'counter')).toBe(false);
  });

  it('reads products, translations and page metadata', () => {
    write(`cms/products.${js}`, `export const products = [{ id: 1, slug: 'chair' }];\n`);
    const translations = write(`cms/translations.${js}`, `export const translations = { de: { Hi: 'Hallo' } };\n`);
    expect(loadProductsData(root)).toEqual([{ id: 1, slug: 'chair' }]);
    expect(loadTranslationsData(root)).toEqual({ de: { Hi: 'Hallo' } });
    expect(writeTranslationsData(root, { fr: { Hi: 'Salut' } })).toBe(translations);
    expect(loadTranslationsData(root)).toEqual({ fr: { Hi: 'Salut' } });
    write(`src/app/About.${jsx}`, `export default () => <WpHead title="About us" />;\n`);
    const page = write(`src/app/page.${jsx}`, `import About from './About';\nexport default About;\n`);
    expect(extractSeoPropsFromSource(page)).toEqual({ title: 'About us' });
  });
});
