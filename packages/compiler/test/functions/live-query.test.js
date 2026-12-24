import { afterEach, describe, expect, it, vi } from 'vitest';
import { fetchLiveQuery, mapLivePost } from '../../../react/src/live-query.ts';
import { buildFunctionsPhp } from '../../lib/functions/index.js';

const decode = (value) => value.replaceAll('&amp;', '&');
const context = { homeUrl: 'https://site.test/blog/', decode };

/** Answers each request in turn and records the REST route and parameters asked for. */
function mockFetch(...answers) {
  const requests = [];
  vi.stubGlobal('fetch', async (url) => {
    const { pathname, searchParams } = new URL(url);
    const { rest_route: route, ...params } = Object.fromEntries(searchParams);
    requests.push({ pathname, route, params });
    const { status = 200, body = [], total } = answers.shift();
    return new Response(JSON.stringify(body), {
      status,
      headers: total === undefined ? {} : { 'X-WP-Total': String(total) },
    });
  });
  return requests;
}

afterEach(() => vi.unstubAllGlobals());

describe('useWpQuery on a WordPress site', () => {
  it('asks the site for posts and keeps a missing featured image empty', async () => {
    const requests = mockFetch({
      total: 12,
      body: [{ id: 7, title: { rendered: 'A &amp; B' }, excerpt: { rendered: '<p>Hi</p>' }, link: '/a' }],
    });
    const result = await fetchLiveQuery({ postsPerPage: 500, s: 'x' }, 2, context);

    expect(requests[0]).toMatchObject({
      pathname: '/blog/',
      route: '/wp/v2/posts',
      params: { page: '2', per_page: '100', search: 'x', orderby: 'date', order: 'desc' },
    });
    expect(result.total).toBe(12);
    expect(result.items[0]).toMatchObject({ id: 7, title: 'A & B', excerpt: 'Hi', featuredImage: '', permalink: '/a' });
  });

  it('turns a category slug into the ID the endpoint filters by', async () => {
    const requests = mockFetch({ body: [{ id: 4 }] }, { body: [], total: 0 });
    await fetchLiveQuery({ categoryName: 'news' }, 1, context);
    expect(requests[1].params.categories).toBe('4');

    mockFetch({ body: [] });
    expect(await fetchLiveQuery({ categoryName: 'gone' }, 1, context)).toEqual({ items: [], total: 0 });
  });

  it('uses the generated endpoint for a queryId and sends the current filters', async () => {
    const requests = mockFetch({ body: { posts: [{ ID: 3, title: 'T', _terms: {} }], total: 1 } });
    const args = { queryId: 'My Events', categoryName: 'news', metaQuery: [{ key: 'city', value: 'berlin' }] };
    const result = await fetchLiveQuery(args, 1, context);
    expect(requests[0].route).toBe('/forgewp/v1/query-my-events');
    expect(requests[0].params).toMatchObject({ category_name: 'news', meta_0: '"berlin"' });
    expect(result.items[0].id).toBe(3);
  });

  it('reports errors, and needs a queryId for taxQuery and metaQuery', async () => {
    mockFetch({ status: 500 });
    await expect(fetchLiveQuery({}, 1, context)).rejects.toThrow('500');
    await expect(fetchLiveQuery({ metaQuery: [{ key: 'a', value: 1 }] }, 1, context)).rejects.toThrow('queryId');
  });

  it('reads the embedded image, author and terms', () => {
    const post = mapLivePost(
      {
        id: 1,
        meta: [],
        acf: { city: 'Lagos' },
        _embedded: {
          author: [{ name: 'Ada' }],
          'wp:featuredmedia': [{ source_url: '/i.jpg' }],
          'wp:term': [[{ id: 2, slug: 'news', name: 'News', taxonomy: 'category' }], []],
        },
      },
      'post',
      decode,
    );
    expect(post).toMatchObject({
      author: 'Ada',
      featuredImage: '/i.jpg',
      customFields: { city: 'Lagos' },
      _terms: { category: [{ id: 2, slug: 'news', name: 'News' }] },
    });
  });

  it('exports no sample photo to the generated endpoint', () => {
    const php = buildFunctionsPhp(
      { textDomain: 'demo', version: '1.0.0' }, { cssFile: 'assets/main.css' }, [], process.cwd(), [], {}, null, [], {},
      [{ queryId: 'feed', postType: 'post' }],
    );
    expect(php).toContain("'/query-feed'");
    expect(php).toContain("get_param('category_name')");
    expect(php).not.toContain('picsum.photos');
  });
});
