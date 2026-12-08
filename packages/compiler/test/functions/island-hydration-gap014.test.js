import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { splitInteractiveIslands } from '../../lib/hydration/island-split.js';
import { clearContentOverrides } from '../../lib/hydration/is-interactive.js';
import {
  scanForHydrationIslands,
  scanForHydrationIslandsWithProps,
  findComponentPath,
} from '../../lib/hydration/islands-scanner.js';
import { getHydrationRollupInputs } from '../../lib/hydration/rollup-inputs.js';
import { generateTheme } from '../../lib/generate-theme.js';

const tempDirs = [];

function createTempTheme() {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'forgewp-gap014-'));
  tempDirs.push(dir);
  mkdirSync(path.join(dir, 'src', 'app', 'pages'), { recursive: true });
  mkdirSync(path.join(dir, 'src', 'components'), { recursive: true });
  mkdirSync(path.join(dir, 'src', 'data'), { recursive: true });
  writeFileSync(path.join(dir, 'index.html'), '<div id="root"></div>', 'utf8');
  return dir;
}

afterEach(() => {
  clearContentOverrides();
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    rmSync(dir, { recursive: true, force: true });
  }
});

describe('GAP-014 island hydration chunk resolution & missing-chunk guard', () => {
  it('Repro A: keeps interactive page in src/app/pages/ShopPage.tsx as shop-page Rollup input even after auto-split', () => {
    const root = createTempTheme();
    writeFileSync(
      path.join(root, 'src', 'data', 'products.ts'),
      `export const PRODUCTS = [
  { id: 1, name: 'Monstera', category: 'indoor' },
  { id: 2, name: 'Olive Tree', category: 'outdoor' },
];\n`,
      'utf8',
    );
    const shopPagePath = path.join(root, 'src', 'app', 'pages', 'ShopPage.tsx');
    writeFileSync(
      shopPagePath,
      `import { useState } from 'react';
import { PRODUCTS } from '../../data/products';

export default function ShopPage() {
  const [category, setCategory] = useState('all');
  const visible = category === 'all' ? PRODUCTS : PRODUCTS.filter((p) => p.category === category);
  return (
    <main>
      <header className="hero">
        <h1>Botanical Shop</h1>
        <p>Handpicked indoor and outdoor botanical specimens for bright rooms, shaded corners, and sunny patios.</p>
        <p>Every plant ships in recyclable nursery pots with care cards written by our growers.</p>
        <p>Free seasonal soil top-up on all orders over fifty dollars across local delivery zones.</p>
      </header>
      <section>
        <button onClick={() => setCategory('all')}>All</button>
        <button onClick={() => setCategory('indoor')}>Indoor</button>
        <ul>
          {visible.map((p) => (
            <li key={p.id}>{p.name}</li>
          ))}
        </ul>
      </section>
    </main>
  );
}
`,
      'utf8',
    );

    const inputs = getHydrationRollupInputs(root);
    const islands = scanForHydrationIslands(root);
    const detailed = scanForHydrationIslandsWithProps(root);

    expect(findComponentPath(root, 'shop-page')).toBe(shopPagePath);
    expect(islands).toContain('shop-page');
    expect(detailed.some((item) => item.name === 'shop-page')).toBe(true);
    expect(inputs['shop-page']).toBe(shopPagePath);
  });

  it('Repro B: keeps auto-split src/components/PlantFilter.tsx default export as plant-filter Rollup input', () => {
    const root = createTempTheme();
    const plantFilterPath = path.join(root, 'src', 'components', 'PlantFilter.tsx');
    writeFileSync(
      plantFilterPath,
      `import { useState } from 'react';

export default function PlantFilter() {
  const [filter, setFilter] = useState('all');
  return (
    <section>
      <header>
        <h2>Filter Plants</h2>
        <p>Browse our botanical collection.</p>
      </header>
      <div>
        <button onClick={() => setFilter('all')}>All</button>
        <button onClick={() => setFilter('shade')}>Shade</button>
        <span data-active={filter}>{filter}</span>
      </div>
    </section>
  );
}
`,
      'utf8',
    );
    writeFileSync(
      path.join(root, 'src', 'app', 'pages', 'HomePage.tsx'),
      `import PlantFilter from '../../components/PlantFilter';

export default function HomePage() {
  return (
    <main>
      <h1>Home</h1>
      <PlantFilter />
    </main>
  );
}
`,
      'utf8',
    );

    splitInteractiveIslands(root);
    const inputs = getHydrationRollupInputs(root);
    const islands = scanForHydrationIslands(root);
    const detailed = scanForHydrationIslandsWithProps(root);

    expect(findComponentPath(root, 'plant-filter')).toBe(plantFilterPath);
    expect(islands).toContain('plant-filter');
    expect(detailed.some((item) => item.name === 'plant-filter')).toBe(true);
    expect(inputs['plant-filter']).toBe(plantFilterPath);
  });

  it('fails export loudly when rendered HTML emits an island marker without a compiled chunk in manifest', async () => {
    const root = createTempTheme();
    const out = path.join(root, 'out');
    const stubAdapter = {
      scanForHydrationIslands: () => [],
      packageAssets: async (_themeRoot, outDir) => {
        mkdirSync(path.join(outDir, 'assets'), { recursive: true });
        return {
          assetFiles: {},
          clientEntries: {},
          runtimeEntry: 'assets/index.js',
        };
      },
    };

    await expect(
      generateTheme({
        themeRoot: root,
        outDir: out,
        adapter: stubAdapter,
        config: {
          name: 'Gap014 Fixture',
          slug: 'gap014-fixture',
          textDomain: 'gap014-fixture',
          version: '1.0.0',
        },
        appHtml:
          '<main><div data-forgewp-auto-island="ghost-island" data-forgewp-auto-island-props="{}" style="display:contents"><div>Static</div></div></main>',
        assets: { cssFile: 'assets/style.css', jsFile: 'assets/index.js' },
      }),
    ).rejects.toThrow(/missing compiled chunk for island\(s\): ghost-island/i);
  });
});
