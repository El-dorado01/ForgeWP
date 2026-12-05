/**
 * GAP-008 (found by ForgeWP Cloud): a `make:page` page had only a named
 * export, and withLayout() rendered `module.default`, so a page imported the
 * way the routes file documents (`import * as AboutPage`) showed only the
 * layout. make:page now adds a default export, and withLayout() falls back to
 * the module's only component for pages scaffolded before the fix.
 */
import { mkdtempSync, readFileSync, rmSync, writeFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';
import * as reactAdapter from '../../lib/react-adapter.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(__dirname, '../../../..');

const copies = {
  starter: readFileSync(path.join(repo, 'packages/starter/src/app/routes.tsx'), 'utf8'),
  template: readFileSync(path.join(repo, 'packages/create-forgewp/template/src/app/routes.tsx'), 'utf8'),
  compiler: readFileSync(path.join(repo, 'packages/compiler/lib/react-adapter.js'), 'utf8'),
};

/** The pageComponent() helper's source in one copy of routes.tsx. */
const helperSource = (text) => {
  const m = /function pageComponent\(mod: any\)[^]*?\n}\n/.exec(text);
  return m ? m[0] : null;
};

const pageComponent = (() => {
  const js = ts.transpileModule(`${helperSource(copies.template)}\nmodule.exports = pageComponent;`, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  }).outputText;
  const module = { exports: null };
  new Function('module', js)(module);
  return module.exports;
})();

describe('GAP-008: a scaffolded page renders through withLayout()', () => {
  it('every copy of the routes file has the same pageComponent() and uses it', () => {
    for (const [name, text] of Object.entries(copies)) {
      expect(helperSource(text), name).toBe(helperSource(copies.template));
      expect(text, name).toContain(': pageComponent(componentOrModule) || (() => null)');
    }
  });

  it('picks the default export, else the only exported component', () => {
    const Default = () => null;
    const Named = () => null;
    expect(pageComponent({ default: Default, Named, pageConfig: {} })).toBe(Default);
    // A pre-0.6.4 make:page module: a named component and pageConfig.
    expect(pageComponent({ AboutPage: Named, pageConfig: { layout: 'default' } })).toBe(Named);
    // Two candidates: no guessing.
    expect(pageComponent({ A: Named, B: Default })).toBeUndefined();
    expect(pageComponent(undefined)).toBeUndefined();
  });

  it('make:page writes a default export as well as the named one', () => {
    const root = mkdtempSync(path.join(tmpdir(), 'forgewp-gap008-'));
    try {
      writeFileSync(path.join(root, 'tsconfig.json'), '{}');
      mkdirSync(path.join(root, 'src', 'app'), { recursive: true });
      const log = console.log;
      console.log = () => {};
      try {
        reactAdapter.onMakePage(root, { pascalCase: 'DonatePage', pc: {} });
      } finally {
        console.log = log;
      }
      const page = readFileSync(path.join(root, 'src/app/pages/DonatePage.tsx'), 'utf8');
      expect(page).toMatch(/^export function DonatePage\(\)/m);
      expect(page).toMatch(/^export default DonatePage;$/m);
      // It still parses.
      const sf = ts.createSourceFile('DonatePage.tsx', page, ts.ScriptTarget.Latest, false, ts.ScriptKind.TSX);
      expect(sf.parseDiagnostics).toHaveLength(0);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});
