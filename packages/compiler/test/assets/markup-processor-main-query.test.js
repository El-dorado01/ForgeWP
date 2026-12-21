import { describe, expect, it } from 'vitest';
import { processMarkup } from '../../lib/markup-processor.js';

const loop = (attrs) =>
  `<forgewp-query-loop-start ${attrs} /><h2>__FORGEWP_THE_TITLE__</h2><forgewp-query-loop-end />`;

describe('Markup Processor — WpQueryLoop and the main query', () => {
  it('uses the main query for the first unfiltered loop in an archive template', () => {
    const output = processMarkup(
      loop('postType="post" postsPerPage="6" order="DESC"'),
      'acme',
      null,
      null,
      { mainQueryTemplate: true },
    );
    expect(output).toContain('if (have_posts()) : while (have_posts()) : the_post();');
    expect(output).not.toContain('new WP_Query');
  });

  it('keeps later loops in the same archive template as their own WP_Query', () => {
    const output = processMarkup(
      loop('postType="post" postsPerPage="6"') + loop('postType="post" postsPerPage="2"'),
      'acme',
      null,
      null,
      { mainQueryTemplate: true },
    );
    expect(output.match(/if \(have_posts\(\)\)/g)).toHaveLength(1);
    expect(output.match(/new WP_Query/g)).toHaveLength(1);
    expect(output).toContain("'posts_per_page' => 2");
  });

  it('keeps filtered loops as their own WP_Query in an archive template', () => {
    for (const attrs of [
      'postType="post" categoryName="news"',
      'postType="post" postId="3"',
      'postType="project" metaKey="featured" metaValue="yes"',
      'postType="project" taxTaxonomy="project_category" taxTerms="web"',
    ]) {
      const output = processMarkup(loop(attrs), 'acme', null, null, {
        mainQueryTemplate: true,
      });
      expect(output, attrs).toContain('new WP_Query');
    }
  });

  it('honours an explicit useMainQuery={false} in an archive template', () => {
    const output = processMarkup(
      loop('postType="post" postsPerPage="6" mainquery="false"'),
      'acme',
      null,
      null,
      { mainQueryTemplate: true },
    );
    expect(output).toContain('new WP_Query');
  });

  it('honours an explicit useMainQuery outside archive templates', () => {
    const output = processMarkup(loop('postType="post" mainquery="true"'), 'acme');
    expect(output).toContain('if (have_posts()) : while (have_posts()) : the_post();');
    expect(output).not.toContain('new WP_Query');
  });

  it('keeps a custom WP_Query on pages and the front page', () => {
    const output = processMarkup(loop('postType="post" postsPerPage="6"'), 'acme');
    expect(output).toContain('new WP_Query');
    expect(output).toContain("'posts_per_page' => 6");
  });
});
