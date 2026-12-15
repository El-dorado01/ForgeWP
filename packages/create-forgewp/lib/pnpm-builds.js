import { spawnSync } from 'node:child_process';
import { existsSync, writeFileSync } from 'node:fs';
import path from 'node:path';

/**
 * Dependencies that must run their install script for a ForgeWP project to work.
 * esbuild (used by Vite and by tsx in @forgewp/compiler) downloads its native binary
 * in a postinstall script.
 */
export const PNPM_BUILT_DEPENDENCIES = ['esbuild'];

/**
 * pnpm 10 stopped running dependency install scripts unless they are approved, and
 * pnpm 11 turned that into an install error (ERR_PNPM_IGNORED_BUILDS). Approvals live
 * in pnpm-workspace.yaml: pnpm 11+ reads `allowBuilds` (and no longer reads the
 * "pnpm" field of package.json), pnpm 10 reads `onlyBuiltDependencies`.
 * pnpm 9 runs every install script, and refuses a pnpm-workspace.yaml without a
 * `packages` field, so it gets no file.
 */
export const PNPM_WORKSPACE_YAML = `# Lets these dependencies run their install scripts, which pnpm 10+ blocks by default.
# esbuild (used by Vite and the ForgeWP compiler) needs its script to install its binary.
# pnpm 11+ reads allowBuilds; pnpm 10 reads onlyBuiltDependencies.
allowBuilds:
${PNPM_BUILT_DEPENDENCIES.map((name) => `  ${name}: true`).join('\n')}
onlyBuiltDependencies:
${PNPM_BUILT_DEPENDENCIES.map((name) => `  - ${name}`).join('\n')}
`;

/**
 * Major version of the pnpm on PATH (the one the CLI installs with), falling back to
 * the pnpm that launched the CLI. Returns null when neither can be read.
 * @returns {number | null}
 */
export function detectPnpmMajor() {
  try {
    const run = spawnSync('pnpm', ['--version'], {
      encoding: 'utf8',
      shell: process.platform === 'win32',
      timeout: 15_000,
    });
    const match = run.status === 0 && /^(\d+)\./.exec(run.stdout.trim());
    if (match) return Number(match[1]);
  } catch {
    // fall through to the user agent
  }
  const ua = /^pnpm\/(\d+)\./.exec(process.env.npm_config_user_agent ?? '');
  return ua ? Number(ua[1]) : null;
}

/** Nearest pnpm-workspace.yaml above `dir` (not in it), or null. */
function findParentWorkspace(dir) {
  let current = path.dirname(path.resolve(dir));
  while (true) {
    const file = path.join(current, 'pnpm-workspace.yaml');
    if (existsSync(file)) return file;
    const parent = path.dirname(current);
    if (parent === current) return null;
    current = parent;
  }
}

/**
 * Write a pnpm-workspace.yaml that pre-approves the build scripts ForgeWP needs, so a
 * fresh `pnpm install` works on pnpm 10, 11 and 12 without `pnpm approve-builds`.
 * Skipped inside an existing pnpm workspace (its own file is the one pnpm reads, and a
 * nested file would split the project out of it), on pnpm 9, and when the project
 * already has the file.
 * @param {string} targetDir
 * @param {{ pnpmMajor?: number | null }} [options]
 * @returns {'written' | 'parent-workspace' | 'pnpm-9' | 'exists'}
 */
export function writePnpmBuildApprovals(targetDir, { pnpmMajor = detectPnpmMajor() } = {}) {
  const file = path.join(targetDir, 'pnpm-workspace.yaml');
  if (existsSync(file)) return 'exists';
  if (findParentWorkspace(targetDir)) return 'parent-workspace';
  if (pnpmMajor !== null && pnpmMajor < 10) return 'pnpm-9';
  writeFileSync(file, PNPM_WORKSPACE_YAML, 'utf8');
  return 'written';
}
