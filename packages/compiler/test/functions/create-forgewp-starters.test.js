import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';
import { ADD_ONS, STARTERS } from '../../../create-forgewp/lib/starters.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const cli = path.resolve(__dirname, '../../../create-forgewp/index.js');

let tmp;
afterEach(() => {
  if (tmp) fs.rmSync(tmp, { recursive: true, force: true });
  tmp = undefined;
});

function scaffold(name, ...flags) {
  const run = spawnSync(process.execPath, [cli, name, '--yes', '--no-install', ...flags], {
    cwd: tmp,
    encoding: 'utf8',
    env: { ...process.env, NO_COLOR: '1' },
  });
  return { ...run, dir: path.join(tmp, name) };
}

const readJson = (file) => JSON.parse(fs.readFileSync(file, 'utf8'));

describe('create-forgewp starters and add-ons', () => {
  it('names and describes every starter and add-on in --help', () => {
    const run = spawnSync(process.execPath, [cli, '--help'], {
      encoding: 'utf8',
      env: { ...process.env, NO_COLOR: '1' },
    });
    expect(run.status).toBe(0);
    for (const starter of Object.values(STARTERS)) {
      expect(run.stdout).toContain(starter.label);
      for (const text of Object.values(starter.describe)) expect(run.stdout).toContain(text);
    }
    for (const addOn of Object.values(ADD_ONS)) {
      expect(run.stdout).toContain(addOn.flag);
      expect(run.stdout).toContain(addOn.hint);
    }
  });

  it('scaffolds the Auth add-on with its pages, components, routes and packages', () => {
    tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'forgewp-starter-auth-'));
    const run = scaffold('with-auth', '--auth', '--no-woocommerce');
    expect(run.status, `${run.stderr}\n${run.stdout}`).toBe(0);
    expect(run.stdout).toContain('Blank starter + Auth');

    const pkg = readJson(path.join(run.dir, 'package.json'));
    expect(pkg.dependencies['@forgewp/auth']).toBeTruthy();
    expect(pkg.dependencies['@radix-ui/react-label']).toBeTruthy();
    expect(pkg.dependencies['@radix-ui/react-separator']).toBeTruthy();
    expect(pkg.dependencies['@forgewp/woocommerce']).toBeUndefined();

    for (const file of [
      'src/components/ui/field.tsx',
      'src/components/ui/label.tsx',
      'src/components/login-form-wrapper.tsx',
      'src/components/dashboard-view-wrapper.tsx',
      'src/app/pages/LoginPage.tsx',
      'src/app/pages/DashboardPage.tsx',
      'cms/users.ts',
      'cms/roles.ts',
    ]) {
      expect(fs.existsSync(path.join(run.dir, file)), file).toBe(true);
    }
    expect(fs.existsSync(path.join(run.dir, 'resources'))).toBe(false);
    expect(fs.existsSync(path.join(run.dir, 'cms', 'products.ts'))).toBe(false);

    // Every component a page or form imports from @/components exists in the scaffold.
    const srcFiles = [
      ...fs.readdirSync(path.join(run.dir, 'src', 'app', 'pages')).map((f) => path.join('src', 'app', 'pages', f)),
      ...fs.readdirSync(path.join(run.dir, 'src', 'components')).filter((f) => f.endsWith('.tsx')).map((f) => path.join('src', 'components', f)),
      ...fs.readdirSync(path.join(run.dir, 'src', 'components', 'ui')).map((f) => path.join('src', 'components', 'ui', f)),
    ];
    for (const rel of srcFiles) {
      const code = fs.readFileSync(path.join(run.dir, rel), 'utf8');
      for (const [, imported] of code.matchAll(/from ['"]@\/components\/([^'"]+)['"]/g)) {
        expect(fs.existsSync(path.join(run.dir, 'src', 'components', `${imported}.tsx`)), `${rel} -> ${imported}`).toBe(true);
      }
    }

    const routes = fs.readFileSync(path.join(run.dir, 'src', 'app', 'routes.tsx'), 'utf8');
    expect(routes.startsWith('import type { ComponentType, ReactNode } from "react";')).toBe(true);
    for (const route of ['/login', '/signup', '/verify-email', '/forgot-password', '/reset-password', '/account']) {
      expect(routes).toContain(`<Route path="${route}"`);
    }

    const wpConfig = fs.readFileSync(path.join(run.dir, 'wp.config.ts'), 'utf8');
    expect(wpConfig).toContain('auth: {');
    expect(wpConfig).toContain("address:\\n\\n{verification_url}'");
  }, 60_000);

  it('adds @forgewp/woocommerce with the WooCommerce add-on (the --yes default)', () => {
    tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'forgewp-starter-woo-'));
    const run = scaffold('with-woo');
    expect(run.status, `${run.stderr}\n${run.stdout}`).toBe(0);
    expect(run.stdout).toContain('Blank starter + WooCommerce');
    const pkg = readJson(path.join(run.dir, 'package.json'));
    expect(pkg.dependencies['@forgewp/woocommerce']).toBeTruthy();
    expect(fs.readFileSync(path.join(run.dir, 'cms', 'products.ts'), 'utf8')).toContain("from '@forgewp/woocommerce'");
  }, 60_000);

  it('rejects unknown starters and add-ons on adapters without them', () => {
    tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'forgewp-starter-bad-'));
    const blog = scaffold('bad-starter', '--starter', 'nope');
    expect(blog.status).toBe(1);
    expect(blog.stderr).toContain('Unknown starter: nope');
    const next = scaffold('bad-addon', '--adapter', 'nextjs', '--auth');
    expect(next.status).toBe(1);
    expect(next.stderr).toContain('only available for the React adapter');
    expect(fs.existsSync(path.join(tmp, 'bad-addon'))).toBe(false);
  });
});
