import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import os from 'node:os';
import path from 'node:path';

vi.mock('node:child_process', () => ({
  execSync: vi.fn(),
}));

import { execSync } from 'node:child_process';
import ts from 'typescript';
import { addComponent, needsUseClient, SHADCN_VERSION } from '../../lib/add-component.js';

describe('addComponent', () => {
  let projectRoot;
  let cwdSpy;
  let logSpy;

  beforeEach(() => {
    projectRoot = mkdtempSync(path.join(os.tmpdir(), 'forgewp-add-component-'));
    cwdSpy = vi.spyOn(process, 'cwd').mockReturnValue(projectRoot);
    logSpy = vi.spyOn(console, 'log').mockImplementation(() => {});
    vi.mocked(execSync).mockReset();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    rmSync(projectRoot, { recursive: true, force: true });
  });

  it('preserves an existing local component unless overwrite is explicit', async () => {
    const uiDir = path.join(projectRoot, 'src', 'components', 'ui');
    const targetFile = path.join(uiDir, 'navbar.tsx');
    const userSource =
      'export const Navbar = () => <nav>My customized navbar</nav>;';
    mkdirSync(uiDir, { recursive: true });
    writeFileSync(targetFile, userSource, 'utf8');

    await expect(addComponent('navbar', { style: 'shadcn' })).rejects.toThrow(
      /already exists.*--overwrite/,
    );

    expect(readFileSync(targetFile, 'utf8')).toBe(userSource);
    expect(existsSync(path.join(projectRoot, 'components.json'))).toBe(false);
    expect(execSync).not.toHaveBeenCalled();
  });

  it('replaces an existing local component when overwrite is explicit', async () => {
    const uiDir = path.join(projectRoot, 'src', 'components', 'ui');
    const targetFile = path.join(uiDir, 'navbar.tsx');
    mkdirSync(uiDir, { recursive: true });
    writeFileSync(targetFile, 'export const Navbar = () => null;', 'utf8');

    await addComponent('navbar', { style: 'shadcn', overwrite: true });

    // navbar is ForgeWP-native (@forgewp/ui): no shadcn, no network.
    expect(execSync).not.toHaveBeenCalled();
    expect(readFileSync(targetFile, 'utf8')).not.toBe(
      'export const Navbar = () => null;',
    );
    expect(existsSync(path.join(projectRoot, 'components.json'))).toBe(true);
  });

  it('installs every ForgeWP-native component without shadcn or the network', async () => {
    for (const name of ['404', 'fade-reveal', 'hero-section', 'navbar', 'premium-gallery', 'pricing-table']) {
      await addComponent(name, { style: 'shadcn' });
      expect(existsSync(path.join(projectRoot, 'src', 'components', 'ui', `${name}.tsx`)), name).toBe(true);
    }
    expect(execSync).not.toHaveBeenCalled();
  });

  it('leaves the Tailwind config empty so shadcn installs its Tailwind CSS 4 components', async () => {
    const file = path.join(projectRoot, 'components.json');
    const config = () => JSON.parse(readFileSync(file, 'utf8')).tailwind.config;
    await addComponent('navbar', { style: 'shadcn' });
    expect(config()).toBe('');

    // A project from an older create-forgewp names a file that doesn't exist.
    const older = '{\n  "tailwind": {\n    "config": "tailwind.config.js",\n    "css": "src/app/globals.css"\n  }\n}\n';
    writeFileSync(file, older, 'utf8');
    await addComponent('404', { style: 'shadcn' });
    expect(readFileSync(file, 'utf8')).toBe(older.replace('tailwind.config.js', ''));

    // A project that has the file keeps it.
    writeFileSync(file, older, 'utf8');
    writeFileSync(path.join(projectRoot, 'tailwind.config.js'), 'export default {};', 'utf8');
    await addComponent('hero-section', { style: 'shadcn' });
    expect(readFileSync(file, 'utf8')).toBe(older);
  });

  it('runs a pinned shadcn version for shadcn components and explains a failure', async () => {
    vi.mocked(execSync).mockImplementation(() => {
      throw new Error('Request was cancelled');
    });
    await expect(addComponent('button', { style: 'shadcn' })).rejects.toThrow(/ui\.shadcn\.com[\s\S]*Request was cancelled/);
    const command = String(vi.mocked(execSync).mock.calls[0]?.[0]);
    expect(command).toMatch(new RegExp(`shadcn@${SHADCN_VERSION.replace(/\./g, '\\.')} add button --yes$`));
    expect(command).not.toContain('@latest');
  });

  it('GAP-010: installs fade-reveal offline without framer-motion and passes TypeScript checking', async () => {
    await addComponent('fade-reveal', { style: 'shadcn' });
    const fadeRevealPath = path.join(projectRoot, 'src', 'components', 'ui', 'fade-reveal.tsx');
    const source = readFileSync(fadeRevealPath, 'utf8');
    expect(source).not.toMatch(/from\s+['"]framer-motion['"]/);

    const parsed = ts.createSourceFile(fadeRevealPath, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
    const imports = [];
    parsed.forEachChild((node) => {
      if (ts.isImportDeclaration(node) && ts.isStringLiteral(node.moduleSpecifier)) {
        imports.push(node.moduleSpecifier.text);
      }
    });
    expect(imports).not.toContain('framer-motion');

    // Typecheck against packages/react's node_modules (react, @types/react; no framer-motion)
    const repoRoot = path.resolve(import.meta.dirname, '..', '..', '..', '..');
    symlinkSync(path.join(repoRoot, 'packages', 'react', 'node_modules'), path.join(projectRoot, 'node_modules'), 'junction');
    const tsOptions = {
      jsx: ts.JsxEmit.ReactJSX,
      target: ts.ScriptTarget.ES2022,
      module: ts.ModuleKind.ESNext,
      moduleResolution: ts.ModuleResolutionKind.Bundler,
      strict: true,
      skipLibCheck: true,
      noEmit: true,
      baseUrl: projectRoot,
      paths: {
        '@forgewp/react': [path.join(repoRoot, 'packages', 'react', 'src', 'index.ts')],
      },
    };
    const compilerHost = ts.createCompilerHost(tsOptions);
    const program = ts.createProgram([fadeRevealPath], tsOptions, compilerHost);
    const diags = ts
      .getPreEmitDiagnostics(program, program.getSourceFile(fadeRevealPath))
      .filter((d) => d.file?.fileName === fadeRevealPath.replace(/\\/g, '/'));
    expect(diags.map((d) => ts.flattenDiagnosticMessageText(d.messageText, '\n'))).toEqual([]);
  });
  describe('GAP-017: interactive components on Next.js App Router', () => {
    const uiFile = (name) => path.join(projectRoot, 'src', 'components', 'ui', `${name}.tsx`);

    it("adds 'use client' to interactive components in a Next.js project", async () => {
      writeFileSync(path.join(projectRoot, 'next.config.ts'), 'export default {};\n', 'utf8');
      for (const name of ['fade-reveal', 'premium-gallery', 'navbar']) {
        await addComponent(name, { style: 'shadcn' });
        expect(readFileSync(uiFile(name), 'utf8'), name).toMatch(/^'use client';\n/);
      }
      for (const name of ['404', 'hero-section', 'pricing-table']) {
        await addComponent(name, { style: 'shadcn' });
        expect(readFileSync(uiFile(name), 'utf8'), name).not.toContain('use client');
      }
      // shadcn adds the directive itself for its own components when rsc is on.
      expect(JSON.parse(readFileSync(path.join(projectRoot, 'components.json'), 'utf8')).rsc).toBe(true);
    });

    it('detects Next.js from package.json too', async () => {
      writeFileSync(path.join(projectRoot, 'package.json'), JSON.stringify({ dependencies: { next: '16.0.0' } }), 'utf8');
      await addComponent('fade-reveal', { style: 'shadcn' });
      expect(readFileSync(uiFile('fade-reveal'), 'utf8')).toMatch(/^'use client';/);
    });

    it('leaves Vite React projects unchanged', async () => {
      writeFileSync(path.join(projectRoot, 'package.json'), JSON.stringify({ devDependencies: { vite: '^6.4.2' } }), 'utf8');
      await addComponent('fade-reveal', { style: 'shadcn' });
      expect(readFileSync(uiFile('fade-reveal'), 'utf8')).not.toContain('use client');
      expect(JSON.parse(readFileSync(path.join(projectRoot, 'components.json'), 'utf8')).rsc).toBe(false);
    });

    it('never adds the directive twice', () => {
      expect(needsUseClient("'use client';\nconst [a] = useState(0);")).toBe(false);
      expect(needsUseClient('/* header */\n"use client";\nuseEffect(() => {});')).toBe(false);
      expect(needsUseClient('export const A = () => <button onClick={() => {}} />;')).toBe(true);
      expect(needsUseClient('export const A = () => <p>static</p>;')).toBe(false);
    });

    it('premium-gallery no longer imports framer-motion', async () => {
      await addComponent('premium-gallery', { style: 'shadcn' });
      expect(readFileSync(uiFile('premium-gallery'), 'utf8')).not.toMatch(/framer-motion/);
    });
  });
});
