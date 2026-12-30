import path from "node:path";
import { findComponentPath } from "./islands-scanner.js";
import { isSourceFile } from "../project-language.js";

/** True when a manifest key or source path is the island's own source file. */
export function isIslandSource(sourcePath, pascalName, island) {
  const name = sourcePath.slice(sourcePath.lastIndexOf('/') + 1).replace(/\.[jt]sx?$/, '');
  return sourcePath.includes('/') && isSourceFile(sourcePath) && (name === pascalName || name === island);
}

/**
 * Map a kebab-case hydration island id to its Vite-emitted JS file.
 *
 * Vite's manifest `name` is the Rollup input key (the island id). That is the
 * only reliable match for named exports that do not live in a same-named file
 * (a named export compiled from a differently-named source file).
 *
 * Filename fallbacks still exist for older manifests, but they must not treat
 * hyphens inside the island name as the start of the content hash —
 * `count-up-Dtfp7iNm.js`.replace(/-[A-Za-z0-9_-]+\.js$/, '') === "count".
 *
 * @param {Record<string, { file?: string, name?: string, src?: string }>} viteManifest
 * @param {string} island
 * @param {string} [themeRoot]
 * @returns {string|null} manifest `file` path (e.g. "assets/count-up-abc.js")
 */
export function resolveIslandChunk(viteManifest, island, themeRoot = process.cwd()) {
  if (!viteManifest || !island) return null;

  const pascalName = island
    .split("-")
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join("");

  const matches = [
    // The Rollup input name is exact.
    (value, key) => value.name === island || key === island,
    (value, key) => isIslandSource(String(value.src || key).replace(/\\/g, "/"), pascalName, island),
    // The name and its content hash. A longer island name, such as gallery-island1 for gallery
    // (a part split from it), is another island.
    (value) => {
      const file = path.basename(value.file);
      return file === `${island}.js` || (file.startsWith(`${island}-`) && /^[\w-]{8}\.js$/.test(file.slice(island.length + 1)));
    },
  ];
  // Entry chunks, which getHydrationRollupInputs() creates, come before shared ones.
  const chunks = Object.entries(viteManifest).filter(([, value]) => value?.file);
  for (const entries of [chunks.filter(([, value]) => value.isEntry), chunks]) {
    for (const isMatch of matches) {
      const found = entries.find(([key, value]) => isMatch(value, key));
      if (found) return found[1].file;
    }
  }

  // Pass 3: Resolve via findComponentPath if island is a named export from a multi-export source file
  try {
    const compPath = findComponentPath(themeRoot, island);
    if (compPath) {
      const compNorm = compPath.replace(/\\/g, "/");
      for (const [key, value] of Object.entries(viteManifest)) {
        if (!value || !value.file) continue;
        const src = value.src || key;
        const srcNorm = String(src).replace(/\\/g, "/");
        if (compNorm.endsWith(srcNorm) || srcNorm.endsWith(path.basename(compNorm))) {
          return value.file;
        }
      }
    }
  } catch {}

  return null;
}


