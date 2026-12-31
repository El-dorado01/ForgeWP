import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { parseSource } from '../../lib/blocks/ast-parser.js';
import { loadMockData } from '../../lib/functions/seed-mock-data.js';
import { movePostTypeTemplates } from '../../lib/move-cpts.js';
import { findUnmatchedPostTypeTemplates, postTypeTemplateWarnings } from '../../lib/post-types.js';
import { discoverReactTemplates } from '../../lib/template-discovery.js';
import { onSyncRoutes } from '../../lib/react-adapter.js';

const cliBin = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../bin/cli.js');

const ROUTES = `import { Route, Switch } from "@forgewp/react";
import * as HomePage from "./page";

function withLayout(component: any) {
  return component;
}

export default function AppRoutes() {
  return (
    <Switch>
      <Route path="/" component={withLayout(HomePage)} />

      {/* Fallback route */}
      <Route component={withLayout(() => <p>404</p>)} />
    </Switch>
  );
}
`;
const CONFIG = (extra = '') => `export default {
  configVersion: 1,
  name: 'Demo',
  slug: 'demo',
  version: '0.1.0',
  description: 'demo',
  textDomain: 'demo',
  ${extra}
};
`;
const MOCK = `export const mockData = {
  post: [],
  project: [{ id: 7, slug: 'alpha', title: 'Alpha', customFields: { client_name: 'Ada' } }],
};
export default mockData;
`;

let root;
const file = (rel) => path.join(root, rel);
const read = (rel) => readFileSync(file(rel), 'utf8');
function write(rel, content = 'export default function Page() { return null; }\n') {
  mkdirSync(path.dirname(file(rel)), { recursive: true });
  writeFileSync(file(rel), content);
}
function forgewp(...args) {
  const run = spawnSync(process.execPath, [cliBin, ...args], {
    cwd: root,
    encoding: 'utf8',
    env: { ...process.env, NO_COLOR: '1', FORGEWP_DEPLOYMENT_MODE: '' },
  });
  return { status: run.status, output: run.stdout + run.stderr };
}
function silently(fn) {
  const { log } = console;
  console.log = () => {};
  try {
    fn();
  } finally {
    console.log = log;
  }
}

beforeEach(() => {
  root = mkdtempSync(path.join(os.tmpdir(), 'forgewp-single-'));
  write('package.json', '{ "name": "demo", "type": "module" }');
  write('tsconfig.json', '{}');
  write('cms/mock-data.ts', MOCK);
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

describe('single pages in React/Vite projects', () => {
  beforeEach(() => {
    write('wp.config.ts', CONFIG());
    write('src/app/page.tsx');
    write('src/app/routes.tsx', ROUTES);
  });

  it('make:post-type creates the post type, its single page and a preview route', () => {
    const run = forgewp('make:post-type', 'case-study', '--customFields=budget');
    expect(run.status, run.output).toBe(0);
    expect(run.output).toContain('http://localhost:5173/case-study/1');

    // A dashed slug has to be a quoted key, or the whole mock-data file stops parsing.
    expect(loadMockData(root)['case-study']).toHaveLength(2);
    expect(read('src/app/cpts/single-case-study.tsx')).toContain('export default function SingleCaseStudy()');
    expect(read('src/app/cpts/single-case-study.tsx')).toContain('useWpCustomField("budget")');

    const routes = read('src/app/routes.tsx');
    expect(() => parseSource(routes)).not.toThrow();
    expect(routes).toContain('import { Route, Switch, WpQueryLoop } from "@forgewp/react";');
    expect(routes).toContain('import SingleCaseStudy from "./cpts/single-case-study";');
    expect(routes).toContain('<WpQueryLoop postType="case-study" postId={Number(params.id)}>');
    expect(routes.indexOf('path="/case-study/:id"')).toBeLessThan(routes.indexOf('Fallback route'));
  });

  it('make:post-type --no-single only adds the post type', () => {
    expect(forgewp('make:post-type', 'book', '--no-single').status).toBe(0);
    expect(loadMockData(root).book).toHaveLength(2);
    expect(existsSync(file('src/app/cpts/single-book.tsx'))).toBe(false);
    expect(read('src/app/routes.tsx')).toBe(ROUTES);
  });

  it('make:post-type is not confused by a field with the same name', () => {
    expect(forgewp('make:post-type', 'title').output).toContain('Created post type title');
  });

  it('make:post-type refuses a slug WordPress would reject', () => {
    const run = forgewp('make:post-type', 'a-very-long-post-type-name');
    expect(run.status).toBe(1);
    expect(run.output).toContain('20 characters');
  });

  it('make:single creates the page once and never overwrites it', () => {
    expect(forgewp('make:single', 'project').status).toBe(0);
    write('src/app/cpts/single-project.tsx', '// mine\n');
    const routes = read('src/app/routes.tsx');

    const again = forgewp('make:single', 'project');
    expect(again.status).toBe(0);
    expect(again.output).toContain('Kept existing single page');
    expect(read('src/app/cpts/single-project.tsx')).toBe('// mine\n');
    expect(read('src/app/routes.tsx')).toBe(routes);
  });

  it('make:archive creates the list once, with a preview route at the WordPress address', () => {
    write('wp.config.ts', CONFIG(`postTypes: { project: { labels: { plural: 'Our work' }, rewrite: { slug: 'projects' } } },`));
    const run = forgewp('make:archive', 'project');
    expect(run.status, run.output).toBe(0);
    expect(run.output).toContain('http://localhost:5173/projects');

    const page = read('src/app/cpts/archive-project.tsx');
    expect(() => parseSource(page)).not.toThrow();
    expect(page).toContain('export default function ArchiveProject()');
    expect(page).toContain('>Our work</h1>');
    expect(page).toContain('<WpQueryLoop postType="project">');

    const routes = read('src/app/routes.tsx');
    expect(() => parseSource(routes)).not.toThrow();
    expect(routes).toContain('import ArchiveProject from "./cpts/archive-project";');
    expect(routes).toContain('import { Route, Switch } from "@forgewp/react";');
    expect(routes).toContain('component={withLayout(ArchiveProject)}');
    expect(routes.indexOf('path="/projects"')).toBeLessThan(routes.indexOf('Fallback route'));

    write('src/app/cpts/archive-project.tsx', '// mine\n');
    expect(forgewp('make:archive', 'project').output).toContain('Kept existing archive page');
    expect(read('src/app/cpts/archive-project.tsx')).toBe('// mine\n');
    expect(read('src/app/routes.tsx')).toBe(routes);
  });

  it('make:archive keeps a preview route that is already there', () => {
    const routes = ROUTES.replace('{/* Fallback', '<Route path="/project" component={withLayout(HomePage)} />\n      {/* Fallback');
    write('src/app/routes.tsx', routes);
    expect(forgewp('make:archive', 'project').output).toContain('Kept existing list route');
    expect(read('src/app/routes.tsx')).toBe(routes);
  });

  it('make:archive works next to make:single, in either order', () => {
    expect(forgewp('make:archive', 'project').status).toBe(0);
    expect(forgewp('make:single', 'project').status).toBe(0);
    const routes = read('src/app/routes.tsx');
    expect(() => parseSource(routes)).not.toThrow();
    expect(routes).toContain('path="/project"');
    expect(routes).toContain('path="/project/:id"');
  });

  it('make:archive refuses a type WordPress gives no list address, and unknown or built-in types', () => {
    expect(forgewp('make:archive', 'projects').output).toContain('Did you mean pnpm forgewp make:archive project?');
    expect(forgewp('make:archive', 'post').status).toBe(1);
    write('wp.config.ts', CONFIG(`postTypes: { project: { hasArchive: false } },`));
    const run = forgewp('make:archive', 'project');
    expect(run.status).toBe(1);
    expect(run.output).toContain('hasArchive');
    expect(existsSync(file('src/app/cpts/archive-project.tsx'))).toBe(false);
  });

  it('make:single recognises a single template kept in src/app/pages', () => {
    write('src/app/pages/ProjectView.tsx', "export const pageConfig = { postType: 'project' };\nexport function ProjectView() { return null; }\n");
    expect(forgewp('make:single', 'project').output).toContain('Kept existing single page  src/app/pages/ProjectView.tsx');
    expect(existsSync(file('src/app/cpts/single-project.tsx'))).toBe(false);

    write('src/app/pages/SingleEvent.tsx');
    write('src/app/pages/AboutUs.tsx');
    expect(findUnmatchedPostTypeTemplates(root).map((t) => t.file)).toEqual(['src/app/pages/SingleEvent.tsx']);
  });

  it('make:single refuses unknown and built-in post types', () => {
    const typo = forgewp('make:single', 'projects');
    expect(typo.status).toBe(1);
    expect(typo.output).toContain('Did you mean pnpm forgewp make:single project?');
    expect(existsSync(file('src/app/single-projects.tsx'))).toBe(false);
    expect(forgewp('make:single', 'post').status).toBe(1);
  });

  it('says so when routes.tsx has no place for the preview route', () => {
    write('src/app/routes.tsx', 'export default function AppRoutes() { return null; }\n');
    const run = forgewp('make:single', 'project');
    expect(run.status).toBe(0);
    expect(run.output).toContain('Could not add a preview route');
  });

  it('sync:routes uses the same page, and --force leaves the older two-file version alone', () => {
    const sync = (isForce) =>
      silently(() => onSyncRoutes(root, { routesToScaffold: [], isForce, pc: {} }));
    sync(false);
    const generated = read('src/app/cpts/single-project.tsx');
    expect(generated).toContain('export default function SingleProject()');
    expect(existsSync(file('src/app/pages/SingleProjectPage.tsx'))).toBe(false);

    write('src/app/cpts/single-project.tsx', '// mine\n');
    sync(false);
    expect(read('src/app/cpts/single-project.tsx')).toBe('// mine\n');
    sync(true);
    expect(read('src/app/cpts/single-project.tsx')).toBe(generated);

    write('src/app/pages/SingleProjectPage.tsx');
    write('src/app/cpts/single-project.tsx', '// wrapper\n');
    sync(true);
    expect(read('src/app/cpts/single-project.tsx')).toBe('// wrapper\n');
  });

  it('finds templates without a post type', () => {
    for (const name of ['single-projects', 'archive-event', 'single-project', 'archive-project', 'single-project-alpha', 'single-post']) {
      write(`src/app/${name}.tsx`);
    }
    expect(findUnmatchedPostTypeTemplates(root)).toEqual([
      { file: 'src/app/archive-event.tsx', postType: 'event', suggestion: null },
      { file: 'src/app/single-projects.tsx', postType: 'projects', suggestion: 'project' },
    ]);

    // Declared in wp.config, registered in the project's own PHP: both count.
    write('src/server/plugin/types.php', "<?php register_post_type('projects', []);");
    expect(findUnmatchedPostTypeTemplates(root, { postTypes: { event: {} } })).toEqual([]);

    const doctor = forgewp('doctor', '--json');
    const check = JSON.parse(doctor.output).checks.find((c) => c.name === 'Post Type Templates');
    expect(check.status).toBe('warn');
  });

  it('accepts the WooCommerce product templates when the add-on is installed', () => {
    write('src/app/single-product.tsx');
    expect(findUnmatchedPostTypeTemplates(root)).toHaveLength(1);
    write('package.json', '{ "dependencies": { "@forgewp/woocommerce": "*" } }');
    expect(findUnmatchedPostTypeTemplates(root)).toEqual([]);
  });

  it('uses the copy in cpts/ and reports templates outside it', () => {
    write('src/app/single.tsx');
    write('src/app/single-project.tsx');
    write('src/app/archive-project.tsx');
    write('src/app/cpts/single-project.tsx');
    expect(discoverReactTemplates(root).roots).toEqual(['archive-project.tsx', 'single.tsx', 'cpts/single-project.tsx']);
    const warnings = postTypeTemplateWarnings(root);
    expect(warnings.map((w) => [w.code, w.details[0]])).toEqual([
      ['duplicate-post-type-template', 'src/app/single-project.tsx'],
      ['misplaced-post-type-template', 'src/app/archive-project.tsx'],
    ]);
  });

  it('reports taxonomy, category and tag files the export does not use', () => {
    write('src/app/archive.tsx');
    write('src/app/taxonomy.tsx');
    write('src/app/taxonomy-project_type.tsx');
    write('src/app/taxonomy-project_type-websites.tsx');
    expect(postTypeTemplateWarnings(root)).toEqual([]);

    write('src/app/cpts/taxonomy-technology.tsx');
    write('src/app/category.tsx');
    write('src/app/tag-news.jsx');
    write('src/app/taxonomy-post_tag.tsx');
    write('src/app/cpts/category-project.tsx');
    write('src/app/category-list.ts');
    const [taxonomies, postTerms, ...others] = postTypeTemplateWarnings(root);
    expect(others).toEqual([]);
    expect(taxonomies.code).toBe('misplaced-taxonomy-template');
    expect(taxonomies.details.slice(0, -1)).toEqual(['src/app/cpts/taxonomy-technology.tsx']);
    expect(postTerms.code).toBe('unused-post-term-template');
    expect(postTerms.details.slice(0, -2)).toEqual([
      'src/app/category.tsx',
      'src/app/tag-news.jsx',
      'src/app/taxonomy-post_tag.tsx',
      'src/app/cpts/category-project.tsx',
    ]);
    expect(postTerms.details).toContain('Post categories and tags use src/app/archive.tsx.');
    expect(discoverReactTemplates(root).roots).not.toContain('cpts/taxonomy-technology.tsx');
  });

  it('move:cpts moves templates and updates every import', () => {
    write('src/app/single.tsx');
    write('src/components/card.tsx');
    write(
      'src/app/single-project.tsx',
      `import Card from '../components/card';\nimport Page from "./page";\nimport Archive from './archive-project';\nimport { useWpTitle } from '@forgewp/react';\nconst icons = import.meta.glob('./icons/*.svg');\nconst label = './page';\nexport default Page;\n`,
    );
    write('src/app/archive-project.tsx');
    write(
      'src/app/routes.tsx',
      `import SingleProject from "./single-project";\nimport Archive from '@/app/archive-project.tsx';\nconst Lazy = () => import('./single-project');\nexport default SingleProject;\n`,
    );

    const run = forgewp('move:cpts');
    expect(run.status, run.output).toBe(0);
    expect(existsSync(file('src/app/single-project.tsx'))).toBe(false);
    expect(existsSync(file('src/app/single.tsx'))).toBe(true);
    expect(read('src/app/cpts/single-project.tsx')).toBe(
      `import Card from '../../components/card';\nimport Page from "../page";\nimport Archive from './archive-project';\nimport { useWpTitle } from '@forgewp/react';\nconst icons = import.meta.glob('../icons/*.svg');\nconst label = './page';\nexport default Page;\n`,
    );
    expect(read('src/app/routes.tsx')).toBe(
      `import SingleProject from "./cpts/single-project";\nimport Archive from '@/app/cpts/archive-project.tsx';\nconst Lazy = () => import('./cpts/single-project');\nexport default SingleProject;\n`,
    );
    expect(postTypeTemplateWarnings(root)).toEqual([]);
    expect(forgewp('move:cpts').output).toContain('Nothing to move');
  });

  it('move:cpts changes nothing when a file cannot be parsed', () => {
    write('src/app/single-project.tsx');
    write('src/app/routes.tsx', 'import S from "./single-project"; <<<<');
    expect(() => movePostTypeTemplates(root)).toThrow('Nothing was moved');
    expect(existsSync(file('src/app/single-project.tsx'))).toBe(true);
  });

  it('move:cpts never replaces a file in the folder', () => {
    write('src/app/single-project.tsx', '// old\n');
    write('src/app/cpts/single-project.tsx', '// new\n');
    expect(movePostTypeTemplates(root)).toEqual({ moved: [], skipped: ['src/app/single-project.tsx'], updated: [] });
    expect(read('src/app/cpts/single-project.tsx')).toBe('// new\n');
  });
});

describe('single pages in Next.js projects', () => {
  beforeEach(() => {
    write('wp.config.ts', CONFIG(`frameworkAdapter: 'nextjs', postTypes: { project: { rewrite: { slug: 'work/projects' } } },`));
    write('src/lib/content.ts', 'export const wpClient = {} as any;\n');
  });

  it('creates <base>/[slug]/page.tsx at the WordPress permalink base', () => {
    const run = forgewp('make:single', 'project');
    expect(run.status, run.output).toBe(0);
    const page = read('src/app/work/projects/[slug]/page.tsx');
    expect(() => parseSource(page)).not.toThrow();
    expect(page).toContain("wpClient.getStaticParams('project')");
    expect(run.output).toContain('http://localhost:3000/work/projects/alpha');
    expect(findUnmatchedPostTypeTemplates(root, { frameworkAdapter: 'nextjs', postTypes: { project: {} } })).toEqual([]);

    expect(forgewp('make:single', 'project').output).toContain('Kept existing single page');
  });

  it('make:archive creates <base>/page.tsx, next to the single page', () => {
    const run = forgewp('make:archive', 'project');
    expect(run.status, run.output).toBe(0);
    const page = read('src/app/work/projects/page.tsx');
    expect(() => parseSource(page)).not.toThrow();
    expect(page).toContain("forgewpTemplate = { kind: 'archive', postType: 'project' }");
    expect(page).toContain("wpClient.getPosts('project', { basePath: '/work/projects' })");
    expect(run.output).toContain('http://localhost:3000/work/projects');
    expect(forgewp('make:archive', 'project').output).toContain('Kept existing archive page');
    expect(findUnmatchedPostTypeTemplates(root, { frameworkAdapter: 'nextjs', postTypes: { project: {} } })).toEqual([]);
  });

  it('names the post type when the folder would resolve to another one', () => {
    // "news" is an alias for the blog, and "press" would be read as is.
    expect(forgewp('make:post-type', 'news').status).toBe(0);
    expect(read('src/app/news/[slug]/page.tsx')).toContain("forgewpTemplate = { kind: 'single', postType: 'news' }");
    expect(forgewp('make:post-type', 'press').status).toBe(0);
    expect(read('src/app/press/[slug]/page.tsx')).not.toContain('forgewpTemplate');
  });

  it('does not add a second dynamic folder next to an existing one', () => {
    write('src/app/book/[id]/page.tsx');
    expect(forgewp('make:post-type', 'book').output).toContain('Kept existing single page');
    expect(existsSync(file('src/app/book/[slug]'))).toBe(false);
  });

  it('finds routes without a post type', () => {
    write(
      'src/app/events/[slug]/page.tsx',
      'export async function generateStaticParams() { return []; }\nexport default function Page() { return null; }\n',
    );
    expect(findUnmatchedPostTypeTemplates(root, { frameworkAdapter: 'nextjs' })).toEqual([
      { file: 'src/app/events/[slug]/page.tsx', postType: 'event', suggestion: null },
    ]);
  });
});
