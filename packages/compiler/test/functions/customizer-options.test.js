import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  buildCustomizerOptionsPhp,
  collectCustomizerOptions,
} from '../../lib/functions/customizer-options.js';
import { buildFunctionsPhp } from '../../lib/functions/index.js';

describe('contact and social options in the Customizer', () => {
  let root;
  const source = (code) => writeFileSync(path.join(root, 'src/components/footer.tsx'), code);

  beforeEach(() => {
    root = mkdtempSync(path.join(tmpdir(), 'forgewp-customizer-'));
    mkdirSync(path.join(root, 'src/components'), { recursive: true });
  });
  afterEach(() => rmSync(root, { recursive: true, force: true }));

  it('leaves out options that are already on the Theme Options page', () => {
    source("useWpOption('contact_email'); useWpOption('social_facebook');");
    const listed = ['contact_email', 'social_facebook'];
    const config = { contact_email: {}, social_facebook: {} };
    expect(collectCustomizerOptions(root, config, listed)).toEqual([]);
    expect(buildCustomizerOptionsPhp([], 'test')).toBe('');
  });

  it('adds nothing for options the theme does not use', () => {
    source('export const Footer = () => null;');
    expect(collectCustomizerOptions(root, {}, [])).toEqual([]);
  });

  it('keeps a control for an option the theme uses but does not list', () => {
    source("useWpOption('contact_address'); useWpOption(\"social_youtube\"); useWpOption('contact_email')");
    const names = collectCustomizerOptions(root, {}, ['contact_email']);
    expect(names).toEqual(['contact_address', 'social_youtube']);
    const php = buildCustomizerOptionsPhp(names, 'test');
    expect(php).toContain("'forgewp_contact_section'");
    expect(php).toContain("'contact_address'");
    expect(php).toContain("__('Youtube URL', 'test')");
    expect(php).not.toContain('contact_phone');
  });

  it('keeps every unlisted social control when the name is built at runtime', () => {
    source('useWpOption(`social_${network}`)');
    const names = collectCustomizerOptions(root, {}, ['social_facebook']);
    expect(names).toContain('social_linkedin');
    expect(names).not.toContain('social_facebook');
  });

  it('exports Footer Text as the only control of a theme that lists its options', () => {
    source("useWpOption('contact_email')");
    const php = buildFunctionsPhp(
      { version: '1.0.0', textDomain: 'test', options: { contact_email: {} } },
      { cssFile: 'assets/index.css' }, [], root, [], {}, null, [], {}, [],
      [{ name: 'contact_email', label: 'Contact Email', defaultValue: '' }],
    );
    const controls = [...php.matchAll(/add_control\(\s*'(\w+)'/g)].map((m) => m[1]);
    expect(controls).toEqual(['footer_text']);
    expect(php).toContain('_render_field_contact_email');
  });
});
