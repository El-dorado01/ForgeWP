import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  PNPM_BUILT_DEPENDENCIES,
  PNPM_WORKSPACE_YAML,
  writePnpmBuildApprovals,
} from '../../../create-forgewp/lib/pnpm-builds.js';

let tmp;
afterEach(() => {
  if (tmp) fs.rmSync(tmp, { recursive: true, force: true });
  tmp = undefined;
});

function project() {
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'forgewp-pnpm-builds-'));
  const dir = path.join(tmp, 'my-theme');
  fs.mkdirSync(dir);
  return dir;
}

describe('create-forgewp pnpm build approvals (pnpm 11+ fails with ERR_PNPM_IGNORED_BUILDS)', () => {
  it('approves esbuild under both the pnpm 11+ and the pnpm 10 keys', () => {
    expect(PNPM_BUILT_DEPENDENCIES).toContain('esbuild');
    expect(PNPM_WORKSPACE_YAML).toMatch(/^allowBuilds:\n {2}esbuild: true$/m);
    expect(PNPM_WORKSPACE_YAML).toMatch(/^onlyBuiltDependencies:\n {2}- esbuild$/m);
    // pnpm 9 requires `packages`; a project-level file must not declare one.
    expect(PNPM_WORKSPACE_YAML).not.toMatch(/^packages:/m);
  });

  it('writes pnpm-workspace.yaml for pnpm 10 and later, and when the version is unknown', () => {
    for (const pnpmMajor of [10, 11, 12, null]) {
      const dir = project();
      expect(writePnpmBuildApprovals(dir, { pnpmMajor }), String(pnpmMajor)).toBe('written');
      expect(fs.readFileSync(path.join(dir, 'pnpm-workspace.yaml'), 'utf8')).toBe(PNPM_WORKSPACE_YAML);
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });

  it('writes nothing on pnpm 9, inside an existing workspace, or over an existing file', () => {
    let dir = project();
    expect(writePnpmBuildApprovals(dir, { pnpmMajor: 9 })).toBe('pnpm-9');
    expect(fs.existsSync(path.join(dir, 'pnpm-workspace.yaml'))).toBe(false);

    fs.writeFileSync(path.join(tmp, 'pnpm-workspace.yaml'), 'packages:\n  - "*"\n');
    expect(writePnpmBuildApprovals(dir, { pnpmMajor: 12 })).toBe('parent-workspace');
    expect(fs.existsSync(path.join(dir, 'pnpm-workspace.yaml'))).toBe(false);

    fs.rmSync(tmp, { recursive: true, force: true });
    dir = project();
    fs.writeFileSync(path.join(dir, 'pnpm-workspace.yaml'), 'allowBuilds: {}\n');
    expect(writePnpmBuildApprovals(dir, { pnpmMajor: 12 })).toBe('exists');
    expect(fs.readFileSync(path.join(dir, 'pnpm-workspace.yaml'), 'utf8')).toBe('allowBuilds: {}\n');
  });
});
