import { execSync } from 'node:child_process';
import {
  readFileSync,
  writeFileSync,
  readdirSync,
  existsSync,
  mkdirSync,
} from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { createUi } from './terminal-ui.js';

const ui = createUi();
const { c } = ui;

/**
 * shadcn CLI version `forgewp add` runs. Pinned so a shadcn release cannot
 * change what `forgewp add` installs without a ForgeWP release; bump it
 * deliberately and re-test.
 */
export const SHADCN_VERSION = '4.23.1';

// ─────────────────────────────────────────────────────────────────────────────
// CONSTANTS
// ─────────────────────────────────────────────────────────────────────────────

/**
 * The canonical shadcn components.json file expected at the project root.
 * ForgeWP ensures this exists before delegating to the shadcn CLI.
 * It points to the standard ForgeWP project layout.
 */
const SHADCN_COMPONENTS_JSON = {
  $schema: 'https://ui.shadcn.com/schema.json',
  style: 'new-york',
  rsc: false,
  tsx: true,
  tailwind: {
    // Empty on Tailwind CSS 4, which has no config file. A name here makes shadcn
    // install its older Tailwind CSS 3 components.
    config: '',
    css: 'src/app/globals.css',
    baseColor: 'zinc',
    cssVariables: true,
    prefix: '',
  },
  aliases: {
    components: '@/components',
    utils: '@/lib/utils',
    ui: '@/components/ui',
    lib: '@/lib',
    hooks: '@/hooks',
  },
  iconLibrary: 'lucide',
};

// ─────────────────────────────────────────────────────────────────────────────
// MAIN EXPORT
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Adds a UI component to the ForgeWP project.
 *
 * Flow:
 *  1. Ensure shadcn's components.json is present (create if missing).
 *  2. Run `shadcn add <component>` — shadcn handles all npm deps, Tailwind
 *     plugins, CSS vars, and globals.css registration automatically via its
 *     own remote registry.json for every component it knows about.
 *  3. If ForgeWP has a local override (`@forgewp/ui/components/<name>/forgewp.tsx`),
 *     overwrite shadcn's freshly installed copy with the ForgeWP version.
 *     Read the component's registry.json for any additional plugin requirements
 *     not covered by shadcn (e.g. ForgeWP-native components that aren't in
 *     the shadcn remote registry).
 *  4. If style === "forgewp", apply the neo-brutalist sharpening transform.
 *
 * @param {string} component - The component name (e.g. "sheet", "navbar").
 * @param {{ style?: "shadcn" | "forgewp", overwrite?: boolean }} options
 */
export async function addComponent(component, options) {
  const { style = 'shadcn', overwrite = false } = options || {};
  const projectRoot = process.cwd();
  const localRegistry = resolveLocalRegistry(component);
  const hasLocalOverride =
    localRegistry !== null && existsSync(localRegistry.tsxPath);
  const targetFile = path.join(
    projectRoot,
    'src',
    'components',
    'ui',
    `${component}.tsx`,
  );

  if (hasLocalOverride && existsSync(targetFile) && !overwrite) {
    throw new Error(
      `ForgeWP component "${component}" already exists at src/components/ui/${component}.tsx. ` +
        `Your file was left unchanged. Use --overwrite to replace it with the registry version.`,
    );
  }

  console.log(ui.header('add', component));

  // ── Step 1: Guarantee components.json exists ───────────────────────────────
  ensureComponentsJson(projectRoot);

  // ── Step 2: Detect package manager ────────────────────────────────────────
  const { installCmd, shadcnCmd } = detectPackageManager(projectRoot);

  // ── Step 3: Run shadcn add (primary install source, except ForgeWP-native) ──
  // ForgeWP-native components ship whole in @forgewp/ui (registry.json
  // `source: "forgewp"`): they need neither shadcn nor the network.
  const forgewpNative = hasLocalOverride && localRegistry.meta?.source === 'forgewp';
  if (!forgewpNative) {
    console.log(ui.step(`Installing ${component} via shadcn`));
    try {
      execSync(`${shadcnCmd} add ${component} --yes`, {
        stdio: 'inherit',
        cwd: projectRoot,
        shell: process.platform === 'win32',
      });
    } catch (err) {
      // shadcn may fail for ForgeWP components not in the shadcn registry.
      // If we have a local override, that's fine — we'll install it ourselves below.
      if (!hasLocalOverride) {
        throw new Error(
          `Failed to install "${component}" via shadcn, and no ForgeWP local override exists.\n` +
            `shadcn components download from https://ui.shadcn.com and the npm registry; ` +
            `check the name and that both are reachable.\n` +
            `Details: ${err.message}`,
        );
      }
      console.log(ui.warn(`shadcn does not know "${component}" — using ForgeWP local registry instead.`));
    }
  }

  // ── Step 5: Install ForgeWP local override (if present) ───────────────────
  if (hasLocalOverride) {
    console.log(ui.step(`Applying ForgeWP override for ${component}`));

    const targetDir = path.join(projectRoot, 'src', 'components', 'ui');
    if (!existsSync(targetDir)) mkdirSync(targetDir, { recursive: true });

    const targetFile = path.join(targetDir, `${component}.tsx`);
    let content = readFileSync(localRegistry.tsxPath, 'utf8');
    // Next.js App Router renders pages as Server Components: a component that
    // uses hooks or event handlers must start with 'use client' or `next build`
    // fails when a page imports it (GAP-017). Vite React needs no directive.
    if (isNextProject(projectRoot) && needsUseClient(content)) {
      content = `'use client';\n\n${content}`;
    }
    writeFileSync(targetFile, content, 'utf8');

    // Install any extra Tailwind plugins declared in the ForgeWP registry.json
    // that shadcn's remote registry wouldn't know about (ForgeWP-native components).
    if (localRegistry.meta?.tailwindPlugins?.length > 0) {
      await ensureTailwindPlugins(
        localRegistry.meta.tailwindPlugins,
        installCmd,
        projectRoot,
      );
    }

    console.log(ui.detail(`Override written to src/components/ui/${component}.tsx`));
  }

  // ── Step 6: Apply ForgeWP sharpening (when style === "forgewp") ────────────
  if (style === 'forgewp') {
    const uiDir = path.join(projectRoot, 'src', 'components', 'ui');
    if (existsSync(uiDir)) {
      const files = readdirSync(uiDir).filter(
        (f) =>
          f.toLowerCase().includes(component.toLowerCase().replace(/-/g, '')) ||
          f.toLowerCase().includes(component.toLowerCase()),
      );
      const targets = files.length > 0 ? files : readdirSync(uiDir);
      targets.forEach((f) => {
        if (f.endsWith('.tsx')) sharpenFile(path.join(uiDir, f));
      });
    }
  }

  console.log(ui.done(`${component} ready in src/components/ui/`));
}

// ─────────────────────────────────────────────────────────────────────────────
// HELPERS
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Ensures shadcn's components.json exists at the project root.
 * If missing, writes the standard ForgeWP default so `shadcn add` works
 * without requiring the developer to run `shadcn init` manually.
 */
function ensureComponentsJson(projectRoot) {
  const targetPath = path.join(projectRoot, 'components.json');
  if (existsSync(targetPath)) {
    clearMissingTailwindConfig(projectRoot, targetPath);
    return;
  }

  // `rsc: true` makes shadcn add 'use client' to its interactive components,
  // which Next.js App Router needs (GAP-017).
  const config = isNextProject(projectRoot)
    ? { ...SHADCN_COMPONENTS_JSON, rsc: true }
    : SHADCN_COMPONENTS_JSON;

  try {
    writeFileSync(
      targetPath,
      JSON.stringify(config, null, 2),
      'utf8',
    );
    console.log(ui.done(`Created components.json (shadcn configuration)`));
  } catch (err) {
    console.log(ui.warn(`Could not create components.json: ${err.message}`));
    console.log(ui.detail(`Run "pnpm dlx shadcn@${SHADCN_VERSION} init" to initialize shadcn manually.`));
  }
}

/**
 * Projects created before create-forgewp 0.6.21 name a `tailwind.config.js` that
 * doesn't exist, and shadcn then installs its Tailwind CSS 3 components. Empties
 * the entry when the file is missing; a project that has the file keeps it.
 */
function clearMissingTailwindConfig(projectRoot, componentsJsonPath) {
  const source = readFileSync(componentsJsonPath, 'utf8');
  let configFile;
  try {
    configFile = JSON.parse(source).tailwind?.config;
  } catch {
    return; // shadcn reports the invalid file itself.
  }
  if (!configFile || existsSync(path.join(projectRoot, configFile))) return;

  const updated = source.replace(
    /("tailwind"\s*:\s*\{[^}]*?"config"\s*:\s*)"[^"]*"/,
    '$1""',
  );
  if (updated === source) return;
  writeFileSync(componentsJsonPath, updated, 'utf8');
  console.log(ui.detail(`components.json: removed ${configFile}, which doesn't exist (Tailwind CSS 4)`));
}

const NEXT_CONFIG_FILES = ['next.config.ts', 'next.config.mjs', 'next.config.js', 'next.config.cjs'];

/**
 * True for a Next.js project: a next.config.* file, or `next` in package.json.
 */
export function isNextProject(projectRoot) {
  if (NEXT_CONFIG_FILES.some((f) => existsSync(path.join(projectRoot, f)))) return true;
  const pkgPath = path.join(projectRoot, 'package.json');
  if (!existsSync(pkgPath)) return false;
  try {
    const pkg = JSON.parse(readFileSync(pkgPath, 'utf8'));
    return Boolean(pkg.dependencies?.next || pkg.devDependencies?.next);
  } catch {
    return false;
  }
}

/**
 * True when a component needs the client: it calls a React hook (`useX(`) or
 * sets an event handler (`onClick=`), and has no 'use client' directive yet.
 */
export function needsUseClient(source) {
  if (/^\s*(?:\/\/[^\n]*\n\s*|\/\*[\s\S]*?\*\/\s*)*['"]use client['"]/.test(source)) return false;
  return /\buse[A-Z]\w*\s*[(<]/.test(source) || /\bon[A-Z]\w*\s*=\s*\{/.test(source);
}

/**
 * Detects the project's package manager from lockfiles and returns
 * the appropriate install and shadcn CLI commands.
 */
function detectPackageManager(projectRoot) {
  let installCmd = 'npm install --save-dev';
  let shadcnCmd = `npx shadcn@${SHADCN_VERSION}`;

  let current = projectRoot;
  while (current) {
    if (existsSync(path.join(current, 'pnpm-lock.yaml'))) {
      installCmd = 'pnpm add -D';
      shadcnCmd = `pnpm dlx shadcn@${SHADCN_VERSION}`;
      break;
    }
    if (existsSync(path.join(current, 'yarn.lock'))) {
      installCmd = 'yarn add -D';
      shadcnCmd = `yarn dlx shadcn@${SHADCN_VERSION}`;
      break;
    }
    if (existsSync(path.join(current, 'bun.lockb'))) {
      installCmd = 'bun add -d';
      shadcnCmd = `bunx --bun shadcn@${SHADCN_VERSION}`;
      break;
    }
    const parent = path.dirname(current);
    if (parent === current) break;
    current = parent;
  }

  return { installCmd, shadcnCmd };
}

/**
 * Checks the `@forgewp/ui` local registry for a component override.
 * Returns an object with the tsx path and parsed registry.json metadata,
 * or null if no override exists for this component.
 *
 * @returns {{ tsxPath: string, meta: object } | null}
 */
function resolveLocalRegistry(component) {
  let registryBase;
  try {
    const req = createRequire(import.meta.url);
    registryBase = path.join(
      path.dirname(req.resolve('@forgewp/ui/package.json')),
      'components',
    );
  } catch {
    // Fallback for local monorepo development
    registryBase = path.resolve(
      path.dirname(fileURLToPath(import.meta.url)),
      '../../ui/components',
    );
  }

  const componentDir = path.join(registryBase, component);
  const tsxPath = path.join(componentDir, 'forgewp.tsx');
  const registryPath = path.join(componentDir, 'registry.json');

  if (!existsSync(tsxPath) && !existsSync(registryPath)) return null;

  let meta = {};
  if (existsSync(registryPath)) {
    try {
      meta = JSON.parse(readFileSync(registryPath, 'utf8'));
    } catch {
      // Malformed registry.json — proceed with empty meta
    }
  }

  return { tsxPath, meta };
}

/**
 * Ensures the given Tailwind CSS plugins are installed and registered
 * via `@plugin` in the project's globals.css file.
 *
 * This is used only for ForgeWP-native components whose Tailwind plugin
 * requirements are declared in their local registry.json — since shadcn's
 * remote registry handles this automatically for shadcn-sourced components.
 *
 * @param {string[]} plugins - Plugin package names (e.g. ["tailwindcss-animate"])
 * @param {string} installCmd - The detected package manager install command
 * @param {string} projectRoot
 */
async function ensureTailwindPlugins(plugins, installCmd, projectRoot) {
  const pkgJsonPath = path.join(projectRoot, 'package.json');
  if (!existsSync(pkgJsonPath)) return;

  const pkg = JSON.parse(readFileSync(pkgJsonPath, 'utf8'));
  const currentDeps = {
    ...(pkg.dependencies || {}),
    ...(pkg.devDependencies || {}),
  };

  for (const plugin of plugins) {
    // Install if missing
    if (!currentDeps[plugin]) {
      console.log(ui.info(`Requires Tailwind plugin: ${c.bold(plugin)}`));
      try {
        execSync(`${installCmd} ${plugin}`, {
          stdio: 'inherit',
          cwd: projectRoot,
          shell: process.platform === 'win32',
        });
        console.log(ui.done(`Installed ${plugin}`));
      } catch (err) {
        console.log(ui.error(`Failed to install ${plugin}: ${err.message}`));
        console.log(ui.detail(`Please manually run: ${installCmd} ${plugin}`));
        continue;
      }
    }

    // Register @plugin in globals.css if not already present
    const cssSearchPaths = [
      path.join(projectRoot, 'src', 'app', 'globals.css'),
      path.join(projectRoot, 'src', 'styles', 'globals.css'),
      path.join(projectRoot, 'src', 'index.css'),
      path.join(projectRoot, 'src', 'global.css'),
    ];

    const globalsPath = cssSearchPaths.find((p) => existsSync(p));
    if (!globalsPath) {
      console.log(ui.warn(`Could not find globals.css. Add manually: @plugin "${plugin}";`));
      continue;
    }

    let css = readFileSync(globalsPath, 'utf8');
    const directive = `@plugin "${plugin}";`;
    if (css.includes(directive)) {
      console.log(ui.detail(`${plugin} already registered in ${path.basename(globalsPath)}`));
      continue;
    }

    // Insert after the last @import line
    const lines = css.split('\n');
    let lastImportIdx = -1;
    lines.forEach((line, i) => {
      if (line.trimStart().startsWith('@import')) lastImportIdx = i;
    });

    if (lastImportIdx !== -1) {
      lines.splice(lastImportIdx + 1, 0, directive);
    } else {
      lines.unshift(directive);
    }

    writeFileSync(globalsPath, lines.join('\n'), 'utf8');
    console.log(ui.done(`Registered @plugin "${plugin}" in ${path.basename(globalsPath)}`));
  }
}

/**
 * Applies the ForgeWP "sharp" neo-brutalist aesthetic transform to a component file.
 * Replaces all Tailwind rounding utilities with `rounded-none`.
 * Used only when the project's wp.config.ts sets style: "forgewp".
 */
function sharpenFile(filePath) {
  let content = readFileSync(filePath, 'utf8');

  const sharpened = content.replace(
    /(?:\b|['"\s])([a-z0-9-:]+)?rounded(-[a-z0-9\[\]]+)?(?=["'\s])/g,
    (match) => {
      if (match.includes('rounded')) {
        const cleanPrefix = match.split('rounded')[0];
        return `${cleanPrefix}rounded-none`;
      }
      return match;
    },
  );

  if (content !== sharpened) {
    writeFileSync(filePath, sharpened, 'utf8');
    console.log(ui.detail(`Sharpened ${path.basename(filePath)}`));
  }
}
