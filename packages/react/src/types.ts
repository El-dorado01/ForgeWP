/**
 * @forgewp/react — WordPress Data Types
 *
 * Minimal TypeScript interfaces for WordPress data shapes.
 * These are used by hooks and components in both dev (mock) and
 * production (compiled PHP) contexts.
 */

export interface WpAttachment {
  id: number;
  url: string;
  alt: string;
  title?: string;
  caption?: string;
  width?: number;
  height?: number;
  sizes?: Record<string, { url: string; width: number; height: number }>;
}

export interface StaticImageData {
  src: string;
  height?: number;
  width?: number;
  blurDataURL?: string;
}

export interface WpPost {
  id: number;
  slug?: string;
  title: string;
  excerpt: string;
  content: string;
  date: string;
  modified?: string;
  author: string;
  featuredImage: string | WpAttachment;
  permalink?: string;
  customFields?: Record<string, any>;
  __postType?: string;
}

export interface WpMenuItem {
  id?: number | string;
  title: string;
  url: string;
  target?: string;
  classes?: string[];
  description?: string;
  attrTitle?: string;
  badge?: string;
  image?: string;
  icon?: string;
  customFields?: Record<string, any>;
  children?: WpMenuItem[];
}

export type WpMenuLocation = 'primary' | 'footer' | 'sidebar' | string;

export type WpMenuData = Record<WpMenuLocation, WpMenuItem[]>;

export interface WpTaxQuery {
  /** Taxonomy slug, e.g. "category", "post_tag", or a custom taxonomy */
  taxonomy: string;
  /** The field used to look up terms. "slug" (default) or "id" or "name" */
  field?: 'slug' | 'id' | 'name';
  /** One or more term slugs / IDs / names to filter by */
  terms: string | number | (string | number)[];
}

export interface WpMetaQuery {
  /** The meta_key / custom field name */
  key: string;
  /** The value to compare against */
  value?: string | number | boolean;
  /** Comparison operator: '=' | '!=' | '>' | '>=' | '<' | '<=' | 'LIKE' | 'EXISTS' | 'NOT EXISTS' */
  compare?:
    | '='
    | '!='
    | '>'
    | '>='
    | '<'
    | '<='
    | 'LIKE'
    | 'EXISTS'
    | 'NOT EXISTS';
  /** WordPress comparison type. Numeric values default to `NUMERIC`. */
  type?:
    | 'CHAR'
    | 'NUMERIC'
    | 'DECIMAL'
    | 'DATE'
    | 'DATETIME'
    | 'TIME'
    | 'BINARY'
    | 'SIGNED'
    | 'UNSIGNED'
    | 'BOOLEAN';
}

export interface WpQueryArgs {
  /**
   * Stable ID for a compiler-generated REST query endpoint. Required in production
   * when using `metaQuery` or `taxQuery`.
   */
  queryId?: string;
  postType?: string;
  postsPerPage?: number;
  categoryName?: string;
  s?: string; // Full-text search query
  paged?: number; // Page number (1-based)
  orderby?: string;
  order?: 'ASC' | 'DESC';
  /** Fetch a single post by ID — mirrors WP_Query's own `p` argument. When set, all other filter/pagination args are ignored and `posts` resolves to that one post (or empty if not found). */
  p?: number | string;
  /** Relational taxonomy/term filter — mirrors WP_Query tax_query */
  taxQuery?: WpTaxQuery[];
  /** Relational meta/custom-field filter — mirrors WP_Query meta_query */
  metaQuery?: WpMetaQuery[];
  /** Meta-query relation between multiple meta conditions */
  metaRelation?: 'AND' | 'OR';
}

export interface WpQueryResults {
  posts: WpPost[];
  loading: boolean;
  error: string | null;
  /** Whether there are more pages beyond the currently loaded data (for load-more/infinite scroll) */
  hasMore: boolean;
  /** Total number of pages for the current query (from X-WP-TotalPages header) */
  totalPages: number;
  /** The currently active page number (1-based) */
  currentPage: number;
  /** Append the next page of results to the existing list (load-more / infinite scroll) */
  loadMore: () => Promise<void>;
  /**
   * Jump directly to a specific page, replacing the current post list.
   * Works for numbered pagination (click "Page 3") or Prev/Next buttons.
   * @param page - 1-based page number to navigate to
   */
  goToPage: (page: number) => void;
  refetch: (newArgs?: WpQueryArgs) => Promise<void>;
}

declare global {
  interface ForgeWpHydration {
    post?: any;
    currentFeaturedImage?: string;
    themeUri?: string;
    restUrl?: string;
    restNonce?: string;
    pageLinks?: Record<string, string>;
    menus?: Record<string, any[]>;
    siteSettings?: any;
    forms?: Record<string, any>;
    /** Canonical Phase A resource cache keyed by ForgeWpResourceName (mirrors GET /wp-json/forgewp/v1/*). */
    resources?: Record<string, any>;
    _compileTime?: boolean;
  }

  interface Window {
    _forgeWpMockPosts?: Record<string, any[]>;
    _forgeWpMockSiteSettings?: any;
    _forgeWpMockMenus?: Record<string, any[]>;
    _forgeWpMockForms?: Record<string, any>;
    _forgeWpMockTranslations?: Record<string, any>;
    _forgeWpCompileTime?: boolean;
    _forgeWpThemeStyle?: string;
    forgeWpHydration?: ForgeWpHydration;
    forgeWpLocale?: string;
    forgeWpTranslations?: {
      currentLanguage?: string;
      translations?: Record<string, any>;
      urls?: Record<string, string>;
      homeUrls?: Record<string, string>;
    };
    React?: any;
    ReactDOM?: any;
  }
}
