import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import seoPlugin from '../../../plugin-seo/index.js';
import { buildFaviconPhp, resolveFavicon } from '../../lib/favicon.js';
import { buildHeadTargetOutputPhp } from '../../lib/php-builders.js';

const hasPhp = spawnSync('php', ['-v']).status === 0;
const runPhp = (code) => execFileSync('php', ['-r', code], { encoding: 'utf8' });

let root;
let warn;
beforeEach(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), 'forgewp-favicon-'));
  fs.mkdirSync(path.join(root, 'public'));
  fs.writeFileSync(path.join(root, 'public', 'favicon.svg'), '<svg/>');
  warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => {
  warn.mockRestore();
  fs.rmSync(root, { recursive: true, force: true });
});

function resolve(favicon) {
  const config = { favicon };
  resolveFavicon(config, root);
  return config;
}

describe('resolveFavicon', () => {
  it.each(['/favicon.svg', 'favicon.svg', './favicon.svg', 'public/favicon.svg', '/public/favicon.svg'])(
    'finds public/favicon.svg from %s',
    (given) => {
      expect(resolve(given).favicon).toBe('/favicon.svg');
      expect(warn).not.toHaveBeenCalled();
    },
  );

  it('warns when the file is not in public/, even if the project root has it', () => {
    fs.writeFileSync(path.join(root, 'icon.png'), 'x');
    expect(resolve('/icon.png').favicon).toBe('/icon.png');
    expect(warn).toHaveBeenCalledTimes(1);
  });

  it('gives a changed file a new address', () => {
    const before = resolve('/favicon.svg')._faviconVersion;
    expect(resolve('/favicon.svg')._faviconVersion).toBe(before);
    fs.writeFileSync(path.join(root, 'public', 'favicon.svg'), '<svg id="new"/>');
    expect(resolve('/favicon.svg')._faviconVersion).not.toBe(before);
  });

  it('rejects a value that is not a string, and allows none', () => {
    expect(() => resolve(5)).toThrow('favicon must be a string');
    expect(buildFaviconPhp(resolve(undefined))).toBe('');
  });
});

describe('seoPlugin favicon', () => {
  it('sets config.favicon and prints no link of its own', () => {
    const plugin = seoPlugin({ favicon: '/favicon.svg' });
    const config = { favicon: '/other.svg' };
    plugin.validateConfig(config);
    expect(config.favicon).toBe('/favicon.svg');
    expect(plugin.transformFunctionsPhp('<?php', config, root, { fs, path })).not.toContain('rel="icon"');
  });
});

describe.skipIf(!hasPhp)('favicon output', () => {
  const favicon = (siteIcon) =>
    runPhp(`
      function has_site_icon() { return ${siteIcon}; }
      function get_template_directory_uri() { return 'https://x.test/theme'; }
      function esc_url($u) { return $u; }
      function add_action($h, $f) { $f(); }
      ${buildFaviconPhp(resolve('/favicon.svg'))}`);

  it("prints the theme's favicon only when WordPress has no Site Icon", () => {
    expect(favicon('false')).toMatch(
      /^<link rel="icon" type="image\/svg\+xml" href="https:\/\/x\.test\/theme\/favicon\.svg\?ver=[0-9a-f]{8}">$/m,
    );
    expect(favicon('true')).toBe('');
  });

  it('removes icon links from the exported head only when WordPress has a Site Icon', () => {
    const head = path.join(root, 'head.html');
    const icons = '<link rel="icon" href="/a.ico"/><link href="/b.png" rel="apple-touch-icon"/><link rel="shortcut icon" href="/c.ico">';
    const rest = '<link rel="canonical" href="/icon"/><link rel="stylesheet" href="/icon.css"/><link rel="mask-icon" href="/m.svg"/>';
    fs.writeFileSync(head, icons + rest);
    const render = (siteIcon) =>
      runPhp(`
        function has_site_icon() { return ${siteIcon}; }
        function forgewp_seo_plugin_active() { return false; }
        function forgewp_resolve_head_target() { return ${JSON.stringify(head)}; }
        ?>${buildHeadTargetOutputPhp('')}`).trim();
    expect(render('true')).toBe(rest);
    expect(render('false')).toBe(icons + rest);
  });
});
