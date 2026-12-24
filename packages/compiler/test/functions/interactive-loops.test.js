import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { getLoopKey } from '../../../react/src/loop-data.ts';
import { markInteractiveLoops } from '../../lib/interactive-loops.js';
import { processMarkup } from '../../lib/markup-processor.js';

const loop = (body = '__FORGEWP_THE_TITLE__', key = 'abc') =>
  `<forgewp-query-loop-start postType="post" postsPerPage="3" loopkey="${key}"></forgewp-query-loop-start>${body}<forgewp-query-loop-end></forgewp-query-loop-end>`;

describe('<WpQueryLoop> in interactive components', () => {
  it.each(['data-forgewp-hydrate', 'data-forgewp-auto-island'])('prints the posts for a loop in %s', (attribute) => {
    const php = processMarkup(
      `<div ${attribute}="feed"><img src="/a.png"><ul>${loop('__FORGEWP_CUSTOM_FIELD__client_name__<forgewp-image data-field="photo"></forgewp-image><forgewp-image data-field="featuredImage"></forgewp-image>')}</ul></div>`,
    );
    expect(php).toContain("forgewp_loop_start('abc');");
    expect(php).toContain("forgewp_loop_post('abc', array('client_name', 'photo'), false);");
    expect(php.indexOf('forgewp_loop_start(')).toBeLessThan(php.indexOf('new WP_Query'));
  });

  it('leaves loops outside interactive components alone', () => {
    const html = `<div data-forgewp-hydrate="menu"><p>Menu</p></div>${loop()}`;
    expect(markInteractiveLoops(html)).toBe(html);
    expect(processMarkup(html)).not.toContain('forgewp_loop_');
  });

  it('sends the content only when the loop shows it', () => {
    const php = processMarkup(`<div data-forgewp-hydrate="feed">${loop('__FORGEWP_THE_CONTENT__')}</div>`);
    expect(php).toContain("forgewp_loop_post('abc', array(), true);");
  });

  it('gives each query its own key, with defaults filled in', () => {
    expect(getLoopKey({})).toBe(getLoopKey({ postType: 'post', postsPerPage: 3, order: 'DESC' }));
    expect(getLoopKey({ categoryName: 'news' })).not.toBe(getLoopKey({}));
  });
});

describe('make:post-type sample images', () => {
  it('uses images in the project for Next.js', () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'forgewp-post-type-'));
    try {
      fs.mkdirSync(path.join(root, 'cms'));
      fs.writeFileSync(path.join(root, 'package.json'), '{"type":"module"}');
      fs.writeFileSync(
        path.join(root, 'wp.config.js'),
        "export default { name: 'T', slug: 't', version: '1.0.0', description: 'T', textDomain: 't', frameworkAdapter: 'nextjs' };",
      );
      const cli = fileURLToPath(new URL('../../bin/make-post-type.js', import.meta.url));
      execFileSync(process.execPath, [cli, 'portfolio', '--no-single'], { cwd: root });
      const mock = fs.readFileSync(path.join(root, 'cms', fs.readdirSync(path.join(root, 'cms'))[0]), 'utf8');
      expect(mock).toContain('/images/sample-portfolio-1.jpg');
      expect(mock).not.toContain('picsum.photos');
      expect(fs.existsSync(path.join(root, 'public/images/sample-portfolio-2.jpg'))).toBe(true);
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });
});
