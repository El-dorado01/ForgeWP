import {
  existsSync,
  readFileSync,
  mkdtempSync,
  mkdirSync,
  writeFileSync,
  rmSync,
  symlinkSync,
  realpathSync,
} from 'node:fs';
import { execFileSync, spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { processMarkup } from '../../lib/markup-processor.js';

const require = createRequire(import.meta.url);
const compilerRoot = fileURLToPath(new URL('../../', import.meta.url));
const RENDER_SCRIPT = path.resolve(compilerRoot, 'lib/render-theme.mts');
const REACT_URL = pathToFileURL(path.resolve(compilerRoot, '../react/src/index.ts')).href;
const PHP_BIN = existsSync('C:\\xampp\\php\\php.exe') ? 'C:\\xampp\\php\\php.exe' : 'php';

const tempDirs = [];

afterEach(() => {
  while (tempDirs.length > 0) {
    rmSync(tempDirs.pop(), { recursive: true, force: true });
  }
});

describe('GAP-013 useWpI18n() compile-time PHP gettext emission', () => {
  it('renders useWpI18n().__() calls as PHP gettext calls instead of baked fallback strings', () => {
    const root = mkdtempSync(path.join(os.tmpdir(), 'forgewp-gap013-'));
    tempDirs.push(root);
    symlinkSync(path.join(compilerRoot, 'node_modules'), path.join(root, 'node_modules'), 'junction');
    mkdirSync(path.join(root, 'src', 'app'), { recursive: true });
    writeFileSync(path.join(root, 'package.json'), '{"type":"module"}', 'utf8');
    writeFileSync(
      path.join(root, 'tsconfig.json'),
      '{"compilerOptions":{"jsx":"react-jsx","module":"ESNext","moduleResolution":"Bundler"}}',
      'utf8',
    );
    writeFileSync(
      path.join(root, 'src', 'app', 'layout.tsx'),
      `export default function RootLayout({ children }: { children: any }) {
  return <div className="shell">{children}</div>;
}
`,
      'utf8',
    );
    writeFileSync(
      path.join(root, 'src', 'app', 'page.tsx'),
      `import { useWpI18n } from ${JSON.stringify(REACT_URL)};

export default function HomePage() {
  const { __ } = useWpI18n();
  return (
    <main>
      <h1>{__('Fresh bread every morning')}</h1>
      <button aria-label={__("baker's special")}>{__('Order now')}</button>
    </main>
  );
}
`,
      'utf8',
    );

    const viteRequire = createRequire(realpathSync(require.resolve('vite/package.json')));
    const tsx = viteRequire.resolve('tsx/cli');
    const res = spawnSync(
      process.execPath,
      [tsx, '--tsconfig', path.join(root, 'tsconfig.json'), RENDER_SCRIPT, root],
      { cwd: root, encoding: 'utf8', timeout: 30000 },
    );
    expect(res.status, res.stderr).toBe(0);

    const rawAppHtml = readFileSync(path.join(root, '.forgewp', 'render', 'app.html'), 'utf8');
    const phpHtml = processMarkup(rawAppHtml, 'i18n-test');

    expect(phpHtml).toContain("<?php echo esc_html__('Fresh bread every morning', 'i18n-test'); ?>");
    expect(phpHtml).toContain("<?php echo esc_html__('baker\\'s special', 'i18n-test'); ?>");
    expect(phpHtml).toContain("<?php echo esc_html__('Order now', 'i18n-test'); ?>");
    expect(phpHtml).not.toContain('<h1>Fresh bread every morning</h1>');

    const checkPhpPath = path.join(root, 'content.php');
    writeFileSync(checkPhpPath, phpHtml, 'utf8');
    const lintOut = execFileSync(PHP_BIN, ['-l', checkPhpPath], { encoding: 'utf8' });
    expect(lintOut).toContain('No syntax errors detected');
  });
});

describe('translated WpImage alt text (GAP-013)', () => {
  it('keeps the image whole and translates alt in HTML and in PHP image calls', () => {
    const html =
      '<forgewp-image data-src="https://x.test/a.jpg" data-alt="__FORGEWP_I18N_Baker&#x27;s chalet__" data-width="800" data-class-name="w-full"></forgewp-image>' +
      '<forgewp-image data-id="12" data-alt="__FORGEWP_I18N_Room view__"></forgewp-image>' +
      '<forgewp-image data-field="hero_img" data-alt="__FORGEWP_I18N_Hero__"></forgewp-image>';
    const out = processMarkup(html, 'td');
    expect(out).toContain(`<img src="https://x.test/a.jpg" class="w-full" alt="<?php echo esc_html__('Baker\\'s chalet', 'td'); ?>" width="800"`);
    expect(out).toContain(`array( 'alt' => __('Room view', 'td'),`);
    expect(out).toContain(`array( 'alt' => __('Hero', 'td'),`);
    expect(out).toContain(`alt="<?php echo esc_html__('Hero', 'td'); ?>"`);
    expect(out).not.toContain('__FORGEWP_I18N_');
    const lint = spawnSync('php', ['-l'], { input: out, encoding: 'utf8' });
    expect(lint.status, lint.stdout + lint.stderr).toBe(0);
  });
});
