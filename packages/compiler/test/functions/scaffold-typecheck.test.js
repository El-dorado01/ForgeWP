/**
 * Fresh scaffolds must pass `tsc` and export without hand edits: the cloud
 * agent and new users run the generators and expect green output.
 * Regressions for framework gaps found by ForgeWP Cloud (GAP-001, GAP-002,
 * GAP-004 in forgewp-cloud/framework-gaps.md).
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { onMakeShell as onMakeNextShell } from '../../lib/next-adapter.js';
import { onMakeIsland } from '../../lib/react-adapter.js';
import { scanForEditableSchemas } from '../../lib/hydration/editable-schemas.js';
import { blankComments, scanForHydrationIslands } from '../../lib/hydration/islands-scanner.js';

const compiler = fileURLToPath(new URL('../../', import.meta.url));
const reactRoot = path.resolve(compiler, '../react');
let root;

beforeEach(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), 'forgewp-scaffold-tsc-'));
  fs.mkdirSync(path.join(root, 'src'), { recursive: true });
});
afterEach(() => {
  if (path.dirname(root) !== path.resolve(os.tmpdir()) || !path.basename(root).startsWith('forgewp-scaffold-tsc-')) {
    throw new Error('Unsafe cleanup');
  }
  fs.rmSync(root, { recursive: true, force: true });
});

const cli = (...args) =>
  spawnSync(process.execPath, [path.join(compiler, 'bin/cli.js'), ...args], { cwd: root, encoding: 'utf8', timeout: 30000 });

/** Type errors of `files`, resolving @forgewp/react to its source (strict, like the starters). */
function typeErrors(files) {
  const program = ts.createProgram(files.map((f) => path.join(root, f)), {
    noEmit: true,
    strict: true,
    skipLibCheck: true,
    module: ts.ModuleKind.ESNext,
    moduleResolution: ts.ModuleResolutionKind.Bundler,
    target: ts.ScriptTarget.ES2022,
    jsx: ts.JsxEmit.ReactJSX,
    esModuleInterop: true,
    types: [],
    baseUrl: root,
    paths: {
      '@/*': [path.join(root, 'src/*')],
      '@forgewp/react': [path.join(reactRoot, 'src/index.ts')],
      react: [path.join(reactRoot, 'node_modules/@types/react/index.d.ts')],
      'react/*': [path.join(reactRoot, 'node_modules/@types/react/*')],
    },
  });
  return ts
    .getPreEmitDiagnostics(program)
    .map((d) => `${d.file ? path.relative(root, d.file.fileName) : ''}: ${ts.flattenDiagnosticMessageText(d.messageText, '\n')}`);
}

describe('fresh scaffolds typecheck', () => {
  it('make:section (GAP-001): page defaults keep each field type', () => {
    const result = cli('make:section', 'Features');
    expect(result.status, result.stderr).toBe(0);
    expect(typeErrors(['src/components/Features.tsx'])).toEqual([]);
  });

  it('make:section with mixed field types', () => {
    const result = cli('make:section', 'Hero', '--fields=title:text,description:richText,showImage:boolean');
    expect(result.status, result.stderr).toBe(0);
    expect(typeErrors(['src/components/Hero.tsx'])).toEqual([]);
  });

  it('make:section with a multi-word name (GAP-006) and several sections on one page (GAP-007)', () => {
    const names = ['TranslatorHero', 'Languages', 'OpeningHours'];
    for (const name of names) {
      const result = cli('make:section', name);
      expect(result.status, result.stderr).toBe(0);
    }
    expect(typeErrors(names.map((n) => `src/components/${n}.tsx`))).toEqual([]);
    // The compiler's own scanner, which registers the fields in WordPress, sees them too.
    expect(Object.keys(scanForEditableSchemas(root)['front-page'])).toEqual([
      'translator_hero_title',
      'translator_hero_description',
      'languages_title',
      'languages_description',
      'opening_hours_title',
      'opening_hours_description',
    ]);
  });

  it('make:section leaves a hand-written page schema unchanged and says so', () => {
    const page = path.join(root, 'cms/editables/front-page.ts');
    const source = "import { defineEditable, text } from '@forgewp/react';\nexport const editable = defineEditable({ intro: text() });\n";
    fs.mkdirSync(path.dirname(page), { recursive: true });
    fs.writeFileSync(page, source);
    const result = cli('make:section', 'Hero');
    expect(result.status, result.stderr).toBe(0);
    expect(fs.readFileSync(page, 'utf8')).toBe(source);
    expect(result.stdout).toContain('add it by hand');
  });

  it('Next.js make:shell (GAP-002): save receives children', async () => {
    await onMakeNextShell(root, { pascalCase: 'Columns', readableTitle: 'Columns', innerBlocks: { template: [] } });
    expect(typeErrors(['src/blocks/Columns.tsx'])).toEqual([]);
  });

  it('editable helpers infer field types and reject unknown keys', () => {
    fs.writeFileSync(
      path.join(root, 'src/check.ts'),
      `import { buildPageEditable, getEditableDefaults, mergeEditable, number, pickEditable, text, boolean } from '@forgewp/react';
const hero = { title: text({ default: 'Hi' }), count: number({ default: 2 }) };
const page = buildPageEditable([
  { schema: hero, prefix: 'hero_', rename: { count: 'items' } },
  { schema: { on: boolean() } },
]);
const d = getEditableDefaults(page);
export const title: string = d.hero_title;
export const items: number = d.hero_items;
export const on: boolean = d.on;
// @ts-expect-error renamed away
export const gone = d.hero_count;
const picked = getEditableDefaults(pickEditable(page, { heading: 'hero_title' }));
export const heading: string = picked.heading;
// @ts-expect-error not a page key
pickEditable(page, { heading: 'hero_heading' });
const listed = getEditableDefaults(pickEditable(page, ['hero_items'] as const));
export const listedItems: number = listed.hero_items;
const merged = getEditableDefaults(mergeEditable(hero, { extra: text() }));
export const extra: string = merged.extra;
export const count: number = merged.count;
`,
    );
    expect(typeErrors(['src/check.ts'])).toEqual([]);
  });
});

describe('island scanner ignores comments (GAP-004)', () => {
  it('a fresh make:island is not read as an island named "hydrate"', () => {
    onMakeIsland(root, { pascalCase: 'Counter' });
    const source = fs.readFileSync(path.join(root, 'src/components/Counter.tsx'), 'utf8');
    expect(source).toContain('<Hydrate');
    expect(scanForHydrationIslands(root)).not.toContain('hydrate');
  });

  it('finds real boundaries and skips commented-out ones', () => {
    fs.mkdirSync(path.join(root, 'src/app'), { recursive: true });
    fs.writeFileSync(
      path.join(root, 'src/app/page.tsx'),
      `import { Hydrate } from '@forgewp/react';
// <Hydrate id="line-comment"><Ghost /></Hydrate>
/** Example: <Hydrate trigger="click"><Phantom /></Hydrate> */
export default function Page() {
  return (
    <main>
      <a href="https://example.com/x">link</a>
      {/* <Hydrate id="jsx-comment"><Ghost /></Hydrate> */}
      <Hydrate id="real-island" trigger="visible"><div /></Hydrate>
    </main>
  );
}
`,
    );
    const islands = scanForHydrationIslands(root);
    expect(islands).toContain('real-island');
    for (const ghost of ['line-comment', 'jsx-comment', 'phantom', 'ghost', 'hydrate']) expect(islands).not.toContain(ghost);
  });

  it('blankComments keeps offsets and leaves unparsable source alone', () => {
    const src = 'const a = 1; // <Hydrate>\nconst b = "// not a comment";\n';
    const out = blankComments(src);
    expect(out).toHaveLength(src.length);
    expect(out).not.toContain('<Hydrate>');
    expect(out).toContain('"// not a comment"');
    expect(blankComments('const = ;')).toBe('const = ;');
  });
});
