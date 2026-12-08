import { describe, expect, it } from 'vitest';
import { mkdtempSync, mkdirSync, rmSync, symlinkSync, writeFileSync, readFileSync, realpathSync } from 'node:fs';
import { createRequire } from 'node:module';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import os from 'node:os';
import path from 'node:path';
import {
  buildHeadHtml,
  compileSchemaObject,
  extractSeoPropsFromSource,
} from '../../lib/seo-schema.js';

const compilerRoot = fileURLToPath(new URL('../../', import.meta.url));
const require = createRequire(import.meta.url);

describe('SEO head & JSON-LD schema compilation (GAP-011, GAP-012)', () => {
  it('GAP-012: compiles schema object with unquoted keys, single quotes, and trailing commas into valid JSON-LD', () => {
    const rawSchema = `{
      "@type": "Bakery",
      name: "Crumb & Co",
      url: 'https://crumb.example',
      address: {
        streetAddress: "1 Main St",
        postalCode: '12345',
      },
      sameAs: ['https://a.example', "https://b.example",],
    }`;

    const compiled = compileSchemaObject(rawSchema, '');
    const parsed = JSON.parse(compiled);
    expect(parsed).toEqual({
      '@type': 'Bakery',
      name: 'Crumb & Co',
      url: 'https://crumb.example',
      address: {
        streetAddress: '1 Main St',
        postalCode: '12345',
      },
      sameAs: ['https://a.example', 'https://b.example'],
    });
  });

  it('GAP-012: extracts schema from <WpHead schema={{ ... }} /> even with strings containing braces and dynamic PHP expressions', () => {
    const tmp = mkdtempSync(path.join(os.tmpdir(), 'forgewp-seo-schema-'));
    try {
      const pagePath = path.join(tmp, 'page.tsx');
      writeFileSync(
        pagePath,
        `import { WpHead, useWpSiteTitle } from '@forgewp/react';
export default function HomePage() {
  return (
    <>
      <WpHead
        title="Bakery"
        schema={{
          "@context": "https://schema.org",
          "@type": "Bakery",
          name: useWpSiteTitle(),
          description: "Fresh {warm} bread",
          priceRange: "$$",
        }}
      />
      <main>Hello</main>
    </>
  );
}
`,
        'utf8',
      );
      const translate = (expr) =>
        expr.includes('useWpSiteTitle') ? "<?php echo esc_attr(get_bloginfo('name')); ?>" : '';
      const props = extractSeoPropsFromSource(pagePath, translate);
      expect(props.schema).toBeTruthy();
      const jsonCheckable = props.schema.replace(/<\?php[\s\S]*?\?>/g, '__PHP__');
      const parsed = JSON.parse(jsonCheckable);
      expect(parsed).toEqual({
        '@context': 'https://schema.org',
        '@type': 'Bakery',
        name: '__PHP__',
        description: 'Fresh {warm} bread',
        priceRange: '$$',
      });
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  });

  it('GAP-011: merges front page <WpHead> over layout <WpHead> in .forgewp/render/head.html', () => {
    const tmp = mkdtempSync(path.join(os.tmpdir(), 'forgewp-front-seo-'));
    try {
      symlinkSync(path.join(compilerRoot, 'node_modules'), path.join(tmp, 'node_modules'), 'junction');
      mkdirSync(path.join(tmp, 'src', 'app'), { recursive: true });
      writeFileSync(path.join(tmp, 'package.json'), '{"type":"module"}');
      writeFileSync(
        path.join(tmp, 'tsconfig.json'),
        '{"compilerOptions":{"jsx":"react","module":"ESNext","moduleResolution":"Bundler"}}',
      );
      writeFileSync(
        path.join(tmp, 'src', 'app', 'layout.tsx'),
        `const WpHead = () => null;
export default function DefaultLayout({ children }) {
  return (
    <>
      <WpHead title="Layout Default Title" description="Layout fallback description" ogImage="/layout-og.png" />
      {children}
    </>
  );
}`,
      );
      writeFileSync(
        path.join(tmp, 'src', 'app', 'page.tsx'),
        `const WpHead = () => null;
export default function HomePage() {
  return (
    <>
      <WpHead
        title="Crumb & Co — Bakery"
        description="Fresh sourdough every morning"
        schema={{ "@type": "Bakery", name: "Crumb & Co" }}
      />
      <main>Bakery</main>
    </>
  );
}`,
      );
      const viteRequire = createRequire(realpathSync(require.resolve('vite/package.json')));
      const tsx = viteRequire.resolve('tsx/cli');
      const res = spawnSync(
        process.execPath,
        [tsx, '--tsconfig', path.join(tmp, 'tsconfig.json'), path.join(compilerRoot, 'lib/render-theme.mts'), tmp],
        { cwd: tmp, encoding: 'utf8', timeout: 30000 },
      );
      expect(res.status, res.stderr).toBe(0);
      const headHtml = readFileSync(path.join(tmp, '.forgewp', 'render', 'head.html'), 'utf8');
      expect(headHtml).toContain('<title>Crumb & Co — Bakery</title>');
      expect(headHtml).toContain('<meta name="description" content="Fresh sourdough every morning">');
      expect(headHtml).toContain('<meta property="og:image" content="/layout-og.png">');
      expect(headHtml).toContain('"name": "Crumb & Co"');
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  });
});
