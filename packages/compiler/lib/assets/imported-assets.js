import { copyFileSync, existsSync, mkdirSync, readFileSync, statSync } from 'node:fs';
import { createHash } from 'node:crypto';
import path from 'node:path';

const isFile = (file) => existsSync(file) && statSync(file).isFile();

/**
 * During export an imported file (`import hero from '../assets/hero.jpg'`) is a
 * `__FORGEWP_ASSET__src/assets/hero.jpg` marker. This returns the function that turns
 * markers into the URL of the packaged file.
 *
 * @param {{ themeRoot: string, outDir: string, assetFiles: Record<string, string> }} options
 */
export function createImportedAssetReplacer({ themeRoot, outDir, assetFiles }) {
  const packagedPath = (srcPath) => {
    if (assetFiles[srcPath]) return assetFiles[srcPath];
    const source = path.join(themeRoot, srcPath);
    // public/ files keep their path. Vite inlines small imports into the JavaScript and
    // writes no file for them, but the PHP template still needs one.
    if (isFile(path.join(outDir, srcPath)) || !isFile(source)) return srcPath;
    const hash = createHash('sha256').update(readFileSync(source)).digest('hex').slice(0, 8);
    const { name, ext } = path.parse(srcPath);
    const output = `assets/${name}-${hash}${ext}`;
    mkdirSync(path.join(outDir, 'assets'), { recursive: true });
    copyFileSync(source, path.join(outDir, output));
    assetFiles[srcPath] = output;
    return output;
  };

  return (markup) => {
    if (!markup) return '';
    return markup
      // Already inside get_theme_file_uri( '…' ): only the path is needed.
      .replace(
        /get_theme_file_uri\( '__FORGEWP_ASSET__([^']+)' \)/g,
        (_match, srcPath) => `get_theme_file_uri( '${packagedPath(srcPath)}' )`,
      )
      .replace(
        /__FORGEWP_ASSET__([a-zA-Z0-9_\-./]+)/g,
        (_match, srcPath) =>
          `<?php echo esc_url( get_template_directory_uri() ); ?>/${packagedPath(srcPath)}`,
      );
  };
}
