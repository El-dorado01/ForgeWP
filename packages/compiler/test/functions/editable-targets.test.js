import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { editableTargetWarnings, findUnconnectedEditables, resolveEditableTarget } from '../../lib/editable-targets.js';

const cliBin = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../bin/cli.js');
const SCHEMA = `import { defineEditable, text } from '@forgewp/react';
export const editable = defineEditable({ hero_title: text({ label: 'Title', default: 'Hi' }) });
`;
const PAGE = 'export default function Page() { return null; }\n';

let root;
const file = (rel) => path.join(root, rel);
function write(rel, content = PAGE) {
  mkdirSync(path.dirname(file(rel)), { recursive: true });
  writeFileSync(file(rel), content);
}
function makeEditable(...args) {
  const run = spawnSync(process.execPath, [cliBin, 'make:editable', ...args], {
    cwd: root,
    encoding: 'utf8',
    env: { ...process.env, NO_COLOR: '1' },
  });
  return { status: run.status, output: run.stdout + run.stderr };
}
const slugFor = (name, config) => resolveEditableTarget(root, name, config).slug;
const unconnected = (config) => findUnconnectedEditables(root, config).map(({ slug }) => slug);

beforeEach(() => {
  root = mkdtempSync(path.join(os.tmpdir(), 'forgewp-editable-targets-'));
  write('package.json', '{"name":"demo","type":"module"}');
  write('tsconfig.json', '{}');
  write('wp.config.ts', `export default { configVersion: 1, name: 'Demo', slug: 'demo', version: '0.1.0', description: 'd', textDomain: 'demo' };\n`);
  write('cms/mock-data.ts', `export const mockData = { post: [], case_study: [{ id: 1, slug: 'a', title: 'A' }] };\nexport default mockData;\n`);
  write('src/app/page.tsx');
  write('src/app/pages/About.tsx');
  write('src/app/pages/ContactPage.tsx');
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

describe('names in make:editable', () => {
  it.each(['FrontPage', 'HomePage', 'Homepage', 'Home', 'home-page', 'index', 'Page'])('%s is the homepage', (name) => {
    expect(slugFor(name)).toBe('front-page');
  });

  it('uses the page file name, with or without "Page"', () => {
    expect(slugFor('About')).toBe('about');
    expect(slugFor('AboutPage')).toBe('about');
    expect(slugFor('about_page')).toBe('about');
    expect(slugFor('Contact')).toBe('contact-page');
    expect(slugFor('ContactPage')).toBe('contact-page');
  });

  it('keeps a real Home page apart from the homepage', () => {
    write('src/app/pages/HomePage.tsx');
    expect(slugFor('HomePage')).toBe('home-page');
    expect(slugFor('FrontPage')).toBe('front-page');
  });

  it('prefers the exact name when both spellings exist', () => {
    write('src/app/pages/AboutPage.tsx');
    expect(slugFor('About')).toBe('about');
    expect(slugFor('AboutPage')).toBe('about-page');
  });

  it('connects single schemas to post types, also with an underscore', () => {
    expect(slugFor('SinglePost')).toBe('single-post');
    expect(slugFor('SingleCaseStudy')).toBe('single-case_study');
    expect(resolveEditableTarget(root, 'SingleBanana').target).toBeNull();
  });

  it('does not guess for an unknown name, but suggests a close one', () => {
    expect(resolveEditableTarget(root, 'LandingPage')).toMatchObject({ slug: 'landing-page', target: null, suggestion: null });
    expect(resolveEditableTarget(root, 'Abuot')).toMatchObject({ slug: 'abuot', target: null, suggestion: { name: 'About' } });
  });

  it('reads Next.js routes', () => {
    write('src/app/(site)/pricing/page.tsx');
    write('src/app/docs/install/page.tsx');
    const config = { frameworkAdapter: 'nextjs' };
    expect(slugFor('PricingPage', config)).toBe('pricing');
    expect(slugFor('DocsInstall', config)).toBe('docs-install');
    expect(slugFor('HomePage', config)).toBe('front-page');
  });
});

describe('forgewp make:editable', () => {
  it('says which page gets the fields, with an import path that works there', () => {
    const home = makeEditable('HomePage', '--fields=hero_title:text');
    expect(home.status, home.output).toBe(0);
    expect(existsSync(file('cms/editables/front-page.ts'))).toBe(true);
    expect(home.output).toContain('"HomePage" became front-page');
    expect(home.output).toContain('src/app/page.tsx');
    expect(home.output).toContain("from '../../cms/editables/front-page'");

    const about = makeEditable('AboutPage');
    expect(about.output).toContain('"AboutPage" became about');
    expect(about.output).toContain("from '../../../cms/editables/about'");
    expect(readFileSync(file('cms/editables/about.ts'), 'utf8')).toContain('src/app/pages/About.tsx');
  });

  it('creates the file for a page that does not exist yet, and says so', () => {
    const { status, output } = makeEditable('LandingPage');
    expect(status, output).toBe(0);
    expect(existsSync(file('cms/editables/landing-page.ts'))).toBe(true);
    expect(output).toContain('You have no page called LandingPage yet');
    expect(output).toContain('make:page LandingPage');
    expect(output).toContain('make:editable FrontPage');
  });

  it('lists the pages when the name is missing', () => {
    const { status, output } = makeEditable();
    expect(status).toBe(1);
    expect(output).toContain('FrontPage, About, ContactPage');
  });

  it('does not overwrite the homepage fields under another name', () => {
    write('cms/editables/front-page.ts', SCHEMA);
    const { status, output } = makeEditable('HomePage');
    expect(status).toBe(1);
    expect(output).toContain('Already exists: cms/editables/front-page.ts');
    expect(readFileSync(file('cms/editables/front-page.ts'), 'utf8')).toBe(SCHEMA);
  });
});

describe('field files that match no page', () => {
  it('reports them with the right name', () => {
    for (const name of ['front-page', 'about', 'single-post', 'single-post-page', 'sections/hero', 'home', 'about-page', 'banana']) {
      write(`cms/editables/${name}.ts`, SCHEMA);
    }
    expect(unconnected().sort()).toEqual(['about-page', 'banana', 'home']);
    const [{ message, details }] = editableTargetWarnings(root);
    expect(message).toContain('3 field files do not match a page');
    expect(details).toContain('cms/editables/home.ts: rename it to front-page.ts if it is for src/app/page.tsx, and update its imports.');
    expect(details).toContain('cms/editables/about-page.ts: rename it to about.ts if it is for src/app/pages/About.tsx, and update its imports.');
    expect(details).toContain('cms/editables/banana.ts: there is no page called "banana".');
  });

  it('leaves out files that only blocks use, and files without fields', () => {
    write('cms/editables/hero.ts', SCHEMA);
    write('cms/editables/promo.ts', SCHEMA);
    write('cms/editables/helpers.ts', 'export const size = 1;\n');
    write('src/blocks/Hero.tsx', `import { editable } from '../../cms/editables/hero';\nexport { editable };\n`);
    write('src/components/Promo.tsx', `/**\n * @forgewp-block Promo\n * from: promo\n * pick: hero_title\n */\nexport function Promo() { return null; }\n`);
    expect(unconnected()).toEqual([]);
    expect(editableTargetWarnings(root)).toEqual([]);
  });
});
