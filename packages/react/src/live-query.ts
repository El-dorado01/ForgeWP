import type { WpPost, WpQueryArgs } from './types.js';

/** WordPress' REST API rejects a larger per_page. */
const MAX_PER_PAGE = 100;

type Decode = (value: string) => string;

function restUrl(homeUrl: string, route: string, params: Record<string, string>): string {
  // `?rest_route=` works with every permalink setting; `/wp-json/` needs pretty permalinks.
  const url = new URL(homeUrl);
  url.searchParams.set('rest_route', route);
  for (const [key, value] of Object.entries(params)) url.searchParams.set(key, value);
  return url.toString();
}

async function getJson(url: string): Promise<{ data: any; headers: Headers }> {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`WordPress API returned ${response.status}: ${response.statusText}`);
  }
  return { data: await response.json(), headers: response.headers };
}

function rendered(value: any): string {
  return String((value && typeof value === 'object' ? value.rendered : value) ?? '');
}

function formatDate(value: unknown): string {
  if (!value) return '';
  const date = new Date(String(value));
  if (Number.isNaN(date.getTime())) return String(value);
  const lang = (typeof document !== 'undefined' && document.documentElement.lang) || 'en-US';
  return date.toLocaleDateString(lang, { year: 'numeric', month: 'long', day: 'numeric' });
}

/** Maps a `wp/v2` item (with `_embed`) or a generated query endpoint item to a WpPost. */
export function mapLivePost(raw: any, postType: string, decode: Decode): WpPost {
  const plain = (html: string) => decode(html.replace(/<[^>]*>/g, '')).trim();
  const embedded = raw._embedded || {};

  const terms: Record<string, any[]> = raw._terms ? { ...raw._terms } : {};
  for (const group of embedded['wp:term'] || []) {
    if (!Array.isArray(group) || !group[0]?.taxonomy) continue;
    terms[group[0].taxonomy] = group.map((term: any) => ({
      id: term.id,
      slug: term.slug,
      name: decode(String(term.name ?? '')),
    }));
  }

  // PHP encodes an empty field list as `[]`.
  const fields = (value: any) =>
    value && typeof value === 'object' && !Array.isArray(value) ? value : {};

  return {
    id: raw.id ?? raw.ID,
    slug: raw.slug,
    title: decode(rendered(raw.title)),
    excerpt: plain(rendered(raw.excerpt)),
    content: rendered(raw.content),
    date: raw.ID !== undefined ? String(raw.date ?? '') : formatDate(raw.date),
    ...(raw.modified ? { modified: formatDate(raw.modified) } : {}),
    author: embedded.author?.[0]?.name ?? (typeof raw.author === 'string' ? raw.author : ''),
    // Empty when the post has no featured image, like get_the_post_thumbnail_url() in PHP.
    featuredImage: embedded['wp:featuredmedia']?.[0]?.source_url || raw.featuredImage || '',
    permalink: raw.link ?? raw.permalink,
    customFields: { ...fields(raw.meta), ...fields(raw.acf), ...fields(raw.customFields) },
    _terms: terms,
    __postType: raw.type || raw.post_type || postType,
  } as WpPost;
}

/** Runs a useWpQuery() query against the WordPress site the theme is installed on. */
export async function fetchLiveQuery(
  args: WpQueryArgs,
  page: number,
  context: { homeUrl: string; lang?: string; decode: Decode },
): Promise<{ items: WpPost[]; total: number }> {
  const { homeUrl, lang, decode } = context;
  const {
    queryId,
    postType = 'post',
    postsPerPage = 10,
    categoryName,
    s,
    orderby = 'date',
    order = 'DESC',
    taxQuery = [],
    metaQuery = [],
    p,
  } = args;
  const language: Record<string, string> = lang ? { lang } : {};
  const map = (item: any) => mapLivePost(item, postType, decode);
  const collection =
    postType === 'post' ? '/wp/v2/posts' : postType === 'page' ? '/wp/v2/pages' : `/wp/v2/${postType}`;

  if (p !== undefined && p !== null && p !== '') {
    const response = await fetch(restUrl(homeUrl, `${collection}/${encodeURIComponent(String(p))}`, { _embed: '1' }));
    // Deleted, unpublished or private: an empty result, as in the local preview.
    if (!response.ok) return { items: [], total: 0 };
    return { items: [map(await response.json())], total: 1 };
  }

  if (queryId) {
    const id = queryId.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
    const params: Record<string, string> = { ...language, page: String(page) };
    if (s) params.search = s;
    if (categoryName) params.category_name = categoryName;
    taxQuery.forEach((query, index) => {
      params[`tax_${index}`] = JSON.stringify(query.terms);
    });
    metaQuery.forEach((query, index) => {
      if (query.value !== undefined) params[`meta_${index}`] = JSON.stringify(query.value);
    });
    const { data } = await getJson(restUrl(homeUrl, `/forgewp/v1/query-${id}`, params));
    return { items: (data.posts || []).map(map), total: Number(data.total) || 0 };
  }

  if (taxQuery.length > 0 || metaQuery.length > 0) {
    throw new Error('useWpQuery with taxQuery or metaQuery needs a queryId on a WordPress site.');
  }

  const params: Record<string, string> = {
    ...language,
    _embed: '1',
    page: String(page),
    per_page: String(postsPerPage === -1 ? MAX_PER_PAGE : Math.min(postsPerPage, MAX_PER_PAGE)),
    orderby,
    order: order.toLowerCase(),
  };
  if (s) params.search = s;
  if (categoryName) {
    // The posts endpoint filters by category ID only.
    const { data } = await getJson(
      restUrl(homeUrl, '/wp/v2/categories', { ...language, slug: categoryName, _fields: 'id' }),
    );
    if (!data[0]) return { items: [], total: 0 };
    params.categories = String(data[0].id);
  }
  const { data, headers } = await getJson(restUrl(homeUrl, collection, params));
  return { items: data.map(map), total: Number(headers.get('X-WP-Total')) || data.length };
}
