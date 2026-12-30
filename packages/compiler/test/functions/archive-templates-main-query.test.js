import { afterEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { generateTheme } from '../../lib/generate-theme.js';
import { loadConfig } from '../../lib/load-config.js';

let root;
afterEach(() => {
  if (root) fs.rmSync(root, { recursive: true, force: true });
  root = undefined;
});

const loopHtml = (title) =>
  `<main><h1>${title}</h1><forgewp-query-loop-start postType="post" postsPerPage="6" /><h2>__FORGEWP_THE_TITLE__</h2><forgewp-query-loop-end /></main>`;

describe('archive and taxonomy templates (Vite)', () => {
  it('list the main query once instead of a fresh WP_Query, and are not repeated per post', async () => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), 'forgewp-archive-main-'));
    fs.mkdirSync(path.join(root, 'dist/assets'), { recursive: true });
    fs.writeFileSync(path.join(root, 'dist/assets/main.js'), '');
    fs.writeFileSync(path.join(root, 'dist/assets/app.css'), '');
    fs.writeFileSync(path.join(root, 'package.json'), '{"type":"module"}');
    fs.writeFileSync(
      path.join(root, 'wp.config.ts'),
      `export default {configVersion:1,name:'Archive Fixture',slug:'archive-fixture',version:'1.0.0',description:'fixture',textDomain:'archive-fixture'};`,
    );
    const renderDir = path.join(root, '.forgewp', 'render');
    fs.mkdirSync(renderDir, { recursive: true });
    fs.writeFileSync(path.join(renderDir, 'archive-project.html'), loopHtml('Projects'));
    fs.writeFileSync(path.join(renderDir, 'taxonomy-genre.html'), loopHtml('Genre'));

    const config = await loadConfig(root);
    const outDir = path.join(root, 'output');
    await generateTheme({
      themeRoot: root,
      outDir,
      config,
      appHtml: '<main><h1>Home</h1></main>',
      archiveHtml: loopHtml('Archive'),
      assets: { cssFile: 'assets/app.css', jsFile: 'assets/main.js' },
    });

    for (const file of ['archive.html', 'archive-project.html', 'taxonomy-genre.html']) {
      const html = fs.readFileSync(path.join(outDir, 'forgewp-static', file), 'utf8');
      expect(html, file).toContain('if (have_posts()) : while (have_posts()) : the_post();');
      expect(html, file).not.toContain('new WP_Query');
    }
    for (const file of ['archive-project.php', 'taxonomy-genre.php']) {
      const php = fs.readFileSync(path.join(outDir, file), 'utf8');
      expect(php, file).toContain('include $markup_file;');
      expect(php, file).not.toContain('while (have_posts())');
    }
    // The Posts page (Settings → Reading) uses the archive design, not index.php.
    expect(fs.readFileSync(path.join(outDir, 'home.php'), 'utf8')).toContain("require __DIR__ . '/archive.php'");
    // The front page keeps its own query.
    expect(fs.readFileSync(path.join(outDir, 'forgewp-static', 'content.html'), 'utf8')).not.toContain('have_posts');
  });
});

describe('project list at its archive path', () => {
  it('does not also become a "Coming next" page', async () => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), 'forgewp-archive-path-'));
    fs.mkdirSync(path.join(root, 'dist/assets'), { recursive: true });
    fs.mkdirSync(path.join(root, 'src/app'), { recursive: true });
    fs.mkdirSync(path.join(root, 'cms'));
    fs.writeFileSync(path.join(root, 'dist/assets/main.js'), '');
    fs.writeFileSync(path.join(root, 'dist/assets/app.css'), '');
    fs.writeFileSync(path.join(root, 'package.json'), '{"type":"module"}');
    fs.writeFileSync(path.join(root, 'src/app/routes.tsx'), '<Switch><Route path="/projects" component={A} /><Route path="/team" component={B} /></Switch>');
    fs.writeFileSync(path.join(root, 'cms/mock-data.json'), JSON.stringify({ project: [{ id: 1, slug: 'a', title: 'A' }], event: [] }));
    fs.writeFileSync(path.join(root, 'cms/menus.json'), JSON.stringify({ primary: [{ title: 'Projects', url: '/projects' }, { title: 'Events', url: '/event' }] }));
    fs.writeFileSync(
      path.join(root, 'wp.config.ts'),
      `export default {configVersion:1,name:'P',slug:'p',version:'1.0.0',description:'',textDomain:'p',postTypes:{project:{rewrite:{slug:'projects'}},event:{hasArchive:false}}};`,
    );
    const outDir = path.join(root, 'output');
    await generateTheme({
      themeRoot: root,
      outDir,
      config: await loadConfig(root),
      appHtml: '<main><h1>Home</h1></main>',
      assets: { cssFile: 'assets/app.css', jsFile: 'assets/main.js' },
    });
    const php = fs.readFileSync(path.join(outDir, 'functions.php'), 'utf8');
    const pages = [...php.matchAll(/'slug'\s*=>\s*'([^']+)',\s*'template'/g)].map((m) => m[1]);
    expect(pages).toEqual(expect.arrayContaining(['team', 'event']));
    expect(pages).not.toContain('projects');
    expect(fs.existsSync(path.join(outDir, 'home.php'))).toBe(false);
  });
});
