/**
 * An author's own <Hydrate> around an interactive component used to get a
 * second, automatic <Hydrate> inside it. The outer one then became an island
 * named "hydrate" with no chunk, which failed the export on the home page and
 * left the component inert elsewhere.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { transformThemeFile } from '../../lib/hydration/transform.js';

let root;
const write = (rel, content) => {
  const file = path.join(root, rel);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, content);
  return file;
};
const transformPage = (imports, jsx) => {
  const code = `${imports}
import { MobileMenu } from '../components/MobileMenu';
export default function Page() { return <main>${jsx}</main>; }
`;
  return transformThemeFile(code, write('src/app/page.tsx', code), root);
};

beforeEach(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), 'forgewp-explicit-hydrate-'));
  write(
    'src/components/MobileMenu.tsx',
    `import { useState } from 'react';
export function MobileMenu({ children }) {
  const [open, setOpen] = useState(false);
  return <button onClick={() => setOpen(!open)}>{children}</button>;
}
`,
  );
});
afterEach(() => fs.rmSync(root, { recursive: true, force: true }));

const IMPORT = `import { Hydrate } from '@forgewp/react';`;

it('keeps the author boundary and its trigger, and names its chunk', () => {
  const out = transformPage(
    IMPORT,
    '<Hydrate trigger="click" media="(max-width: 768px)"><MobileMenu /></Hydrate>',
  );
  expect(out).toContain(
    '<Hydrate id="mobile-menu" trigger="click" media="(max-width: 768px)"><MobileMenu /></Hydrate>',
  );
  expect(out.match(/<Hydrate\b/g)).toHaveLength(1);
});

it('does not replace an id the author wrote', () => {
  const out = transformPage(IMPORT, '<Hydrate id="menu"><MobileMenu /></Hydrate>');
  expect(out).toContain('<Hydrate id="menu"><MobileMenu /></Hydrate>');
});

it('marks children so the hydrator can hand them back', () => {
  const out = transformPage(IMPORT, '<Hydrate>\n<MobileMenu>Menu</MobileMenu>\n</Hydrate>');
  expect(out).toContain('<Hydrate id="mobile-menu" slotChildren>');
});

it('still wraps a bare component, next to an explicit one, without importing Hydrate twice', () => {
  const out = transformPage(
    `import { WpLink, Hydrate } from '@forgewp/react';`,
    '<Hydrate trigger="load"><MobileMenu /></Hydrate><MobileMenu />',
  );
  expect(out).toContain('<Hydrate id="mobile-menu" trigger="load"><MobileMenu /></Hydrate>');
  expect(out).toContain('<Hydrate id="mobile-menu"><MobileMenu /></Hydrate>');
  expect(out.match(/import \{[^}]*Hydrate/g)).toHaveLength(1);
});
