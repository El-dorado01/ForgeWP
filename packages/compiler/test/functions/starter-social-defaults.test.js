import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..', '..');

// Every place a new project's cms/site-options.ts comes from.
const SOURCES = [
  'packages/starter/cms/site-options.ts',
  'packages/create-forgewp/template/cms/site-options.ts',
  'packages/compiler/lib/react-adapter.js',
];

function urlDefaults(source) {
  const out = [];
  const re = /(\w+):\s*optionUrl\(\{[^}]*?default:\s*'([^']*)'/g;
  let m;
  while ((m = re.exec(source))) out.push({ key: m[1], value: m[2] });
  return out;
}

describe('GAP-018: starter social link defaults', () => {
  for (const rel of SOURCES) {
    it(`${rel}: every URL option defaults to a working address or to empty`, () => {
      const defaults = urlDefaults(readFileSync(path.join(repoRoot, rel), 'utf8'));
      expect(defaults.length, 'no optionUrl defaults found').toBeGreaterThan(0);
      for (const { key, value } of defaults) {
        if (value === '') continue;
        const url = new URL(value);
        expect(url.protocol, key).toBe('https:');
        // A bare word such as "https://twitter" is not a real host.
        expect(url.hostname, key).toMatch(/\.[a-z]{2,}$/);
      }
      expect(defaults.find((d) => d.key === 'social_twitter')?.value).toBe('https://x.com');
    });
  }
});
