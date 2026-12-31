export interface ColorPreset {
  name: string;
  slug: string;
  color: string;
}

export interface FontSizePreset {
  name: string;
  slug: string;
  size: string;
}

export interface FontFamilyPreset {
  name: string;
  slug: string;
  fontFamily: string;
}

export interface CustomPostTypeConfig {
  translatable?: boolean;
  icon?: string;
  labels?: {
    singular?: string;
    plural?: string;
  };
  /** Replaces the default features; [] disables all features (emitted as PHP false). */
  supports?: string[];
  public?: boolean;
  hasArchive?: boolean;
  showInRest?: boolean;
  rewrite?: false | { slug?: string; withFront?: boolean };
}

export interface CustomTaxonomyConfig {
  translatable?: boolean;
  hierarchical?: boolean;
  labels?: {
    singular?: string;
    plural?: string;
  };
  public?: boolean;
  showUi?: boolean;
  showInRest?: boolean;
}

export interface ForgeWPI18nConfig {
  locales: string[];
  defaultLocale: string;
  provider?: 'local' | 'deepl' | 'libretranslate' | 'google' | string;
  /** Optional project-relative JSON response cache for i18n:translate. */
  cache?: string;
  providerConfig?: {
    apiKey?: string;
    endpoint?: string;
  };
}

export interface ForgeWpSeoSitemapsConfig {
  postTypes: string[];
  taxonomies: string[];
}

export interface ForgeWPPluginContext {
  fs: typeof import('node:fs');
  path: typeof import('node:path');
}

export interface ForgeWPPlugin {
  name: string;
  validateConfig?: (config: ForgeWPThemeConfig, themeRoot: string, context: ForgeWPPluginContext) => void;
  /** Changes the theme half (functions.php): presentation hooks such as wp_head or the_content. */
  transformFunctionsPhp?: (
    php: string,
    config: ForgeWPThemeConfig,
    themeRoot: string,
    context: ForgeWPPluginContext,
  ) => string;
  /**
   * Changes the backend half: the Companion Plugin and the theme's embedded copy
   * of it (REST routes, content types, data hooks). Code added here keeps working
   * when the site runs decoupled or under another theme, so it must not call
   * functions that only the ForgeWP theme defines. Must return the PHP string.
   */
  transformBackendPhp?: (
    php: string,
    config: ForgeWPThemeConfig,
    themeRoot: string,
    context: ForgeWPPluginContext,
  ) => string;
}

export type ForgeWPFormFieldType =
  | 'text'
  | 'email'
  | 'tel'
  | 'number'
  | 'textarea'
  | 'select'
  | 'multiselect'
  | 'radio'
  | 'checkbox'
  | 'hidden';

export interface ForgeWPFormField {
  type: ForgeWPFormFieldType;
  label?: string;
  required?: boolean;
  options?: string[];
  /** Enable multiple selections on `select` (or implied by `type: 'multiselect'`). */
  multiple?: boolean;
  /** Minimum value enforced on `type: 'number'` fields. */
  min?: number;
  /** Maximum value enforced on `type: 'number'` fields. */
  max?: number;
  /** Step increment enforced on `type: 'number'` fields (must be > 0). */
  step?: number;
  /** Optional default value (commonly used on `type: 'hidden'` fields). */
  defaultValue?: string;
  maxLength?: number;
  placeholder?: string;
}

export type ForgeWPFormFieldSeed = Array<ForgeWPFormField & { name: string }>;

export interface ForgeWPFormClientFieldsConfig {
  enabled: boolean;
  /**
   * Initial client-owned field set. A flat array is used for every configured
   * locale (fine for a single-language theme, or as a same-content starting
   * point before translating). For a theme with `i18n.locales.length > 1`,
   * provide a per-locale map instead so each language seeds independently —
   * client-owned labels/options are runtime content, not compiled strings,
   * so they can't go through the usual __()/translations.json pipeline.
   */
  seed: ForgeWPFormFieldSeed | Record<string, ForgeWPFormFieldSeed>;
}

export interface ForgeWPFormConfirmationConfig {
  enabled: boolean;
  emailField: string;
  subject?: string;
  body?: string;
  /** Named plain-text template in cms/mail/<name>.json. */
  template?: string;
}

export interface ForgeWPFormConfig {
  /**
   * 'native' (default): ForgeWP generates the REST endpoint, mail delivery,
   * optional submission storage, and the wp-admin field editor. Requires
   * `mailTo` and `fields`.
   *
   * 'shortcode': escape hatch for clients who want to self-manage a form
   * entirely inside a WordPress plugin (CF7, WPForms, Gravity…). ForgeWP
   * generates none of the above — the developer renders the plugin's
   * markup directly with <WpShortcode code={...} />. Requires `shortcode`.
   * `mailTo`, `fields`, `clientFields`, and `storeSubmissions` are ignored.
   */
  mode?: 'native' | 'shortcode';
  /** Default/example shortcode string for 'shortcode' mode, e.g. '[contact-form-7 id="58" title="Contact Form"]'. */
  shortcode?: string;
  /** 'admin' → get_option('admin_email'); or a literal email;
   *  or 'option:some_key' → get_option('some_key'). Required in 'native' mode. */
  mailTo?: string;
  /** Email subject line. Supports {field} interpolation from submitted values. */
  subject?: string;
  /** Optional private-inbox title template. Supports developer-owned {field} values. */
  submissionTitle?: string;
  /** Plain-text notification email body. Supports {field}; blank uses the default field list. */
  notificationBody?: string;
  /** Named notification default in cms/mail/<name>.json. */
  notificationTemplate?: string;
  /** Visitor-facing success message returned by the native submission endpoint. */
  successMessage?: string;
  /** Dev-owned fields — the fixed part of the server-side allowlist. Required in 'native' mode. */
  fields?: Record<string, ForgeWPFormField>;
  clientFields?: ForgeWPFormClientFieldsConfig;
  /** Store each submission in the forgewp_submission CPT (client inbox). Default true. */
  storeSubmissions?: boolean;
  /** Optional plain-text submitter confirmation. Disabled unless enabled. */
  confirmation?: ForgeWPFormConfirmationConfig;
  /** Permanently delete stored submissions after this many days. No cleanup by default. */
  retentionDays?: number;
  /**
   * Spam time trap: submissions sent sooner than this many milliseconds after the
   * form loaded are discarded with a success-shaped response. Default 3000; 0 disables.
   * Discards are counted in the `forgewp_forms_trapped_<form>` option and logged under WP_DEBUG.
   */
  minSubmitMs?: number;
}

/** A declarative redirect (wp.config.ts `redirects`). Paths are relative to the site's home path. */
export interface ForgeWPRedirect {
  /** Site path to match, e.g. "/kontakt" (trailing slash ignored; no query). */
  from: string;
  /** Site path ("/contact/") or absolute http(s) URL. The request's query string is kept. */
  to: string;
  /** HTTP status. Default 301. */
  status?: 301 | 302 | 307 | 308;
  /** Only redirect when WordPress would otherwise return 404 (an existing page at `from` wins). */
  ifNotFound?: boolean;
}

export interface WpOptionField {
  _type:
    | 'text'
    | 'url'
    | 'email'
    | 'textarea'
    | 'toggle'
    | 'number'
    | 'postPicker';
  label?: string;
  default?: string;
  postType?: string;
  /**
   * Keep this option server-side only: omitted from the `site-settings` REST
   * resource and native hydration (docs/resource-contracts.md §4.1).
   */
  private?: boolean;
}

export type WpOptionsSchema = Record<string, WpOptionField>;

export type ForgeWPSeedStrategy = boolean | 'once' | 'upsert' | 'force';

export interface ForgeWPSeedConfig {
  /**
   * Sync local products from `cms/products.ts` (or `products.json`) into WooCommerce.
   * Default: false
   */
  products?: ForgeWPSeedStrategy;
  /**
   * Sync mock posts, pages, and CPTs from `cms/mock-data.ts` (or `mock-data.json`).
   * A map opts in each post type independently; omitted/false types are disabled,
   * even when invoked with --force. true is equivalent to 'once'.
   * Default: false
   */
  mockData?: ForgeWPSeedStrategy | Record<string, ForgeWPSeedStrategy>;
  /**
   * Automatically sideload remote CDN image URLs into the WordPress Media Library.
   * Default: true
   */
  sideloadImages?: boolean;
  /**
   * Safety guard: Only execute when WP_DEBUG is true, unless explicitly forced.
   * Default: true
   */
  developmentOnly?: boolean;
}

export interface ForgeWPThemeConfig {
  /**
   * Companion Plugin options (docs/resource-contracts.md §16). Hand-written plugin
   * code lives in src/server/plugin/: flat *.php files, plus src/, includes/,
   * templates/, assets/ and an optional composer.json (installed at export).
   */
  /** Export asset options. */
  assets?: {
    images?: {
      /** WebP quality for generated variants (default 80). */
      quality?: number;
      /** Keep original JPEG/PNG files in the theme even when WebP variants replaced every reference (default false). */
      keepOriginals?: boolean;
    };
    /** Globs relative to public/ that are never copied into the theme, e.g. ['videos/raw/**', '*.psd']. */
    exclude?: string[];
    /** Lossless pass after the build: referenced PNGs to lossless WebP, PNG recompression, identical fonts merged (default true). */
    lossless?: boolean;
  };
  companion?: {
    /** PSR-4 prefixes → folders relative to src/server/plugin/, e.g. { 'Acme\\Shop\\': 'src/' }. Not needed with Composer. */
    autoload?: Record<string, string>;
    /**
     * Extra globs (relative to src/server/plugin/) that are never copied, e.g. ['assets/raw/**'].
     * Globs starting with vendor/ also apply to Composer libraries, e.g. ['vendor/setasign/tfpdf/font/unifont/DejaVuSerif*'].
     */
    exclude?: string[];
    /** Ship the backend inside the theme too (default true). false: the theme needs the Companion Plugin. */
    embedInTheme?: boolean;
    /** Plugin slugs for the "Requires Plugins" header, e.g. ['easy-digital-downloads']. */
    requiresPlugins?: string[];
    /** Minimum PHP version for the "Requires PHP" header (default '7.4'). */
    requiresPhp?: string;
  };
  /** Generated style.css requirements. Raise minima for project dependencies; record testedUpTo after WordPress acceptance. */
  compatibility?: {
    requiresWordPress?: string;
    requiresPhp?: string;
    testedUpTo?: string;
  };
  name: string;
  slug: string;
  version: string;
  description: string;
  textDomain: string;
  configVersion?: number;
  /** File in `public/`, such as '/favicon.svg'. A Site Icon set in WordPress replaces it. */
  favicon?: string;
  headerPath?: string;
  footerPath?: string;
  seo?: {
    sitemaps?: ForgeWpSeoSitemapsConfig;
    plugins?: {
      yoast?: boolean;
      rankMath?: boolean;
    };
  };
  frameworkAdapter?: 'react' | 'html' | 'nextjs' | 'stub';
  style?: 'forgewp' | 'shadcn';
  /** Declare menu location keys. Labels come from settings.menus; use cms/menus.ts for starter entries. */
  menus?: Record<string, string>;
  presets?: {
    /** Whether to add wp-block-styles theme support. Default: true. */
    wordpressCoreStyles?: boolean;
  };
  headless?: {
    apiUrl?: string;
    jwtAuth?: boolean;
  };
  auth?: {
    loginField?: 'usernameOnly' | 'emailOnly' | 'usernameAndEmail';
    defaultRole?: string;
    /** Profile metadata accepted from public signup. Empty by default; reserved keys cannot be allowed. */
    registrationMetaFields?: string[];
    reservedUsernames?: string[];
    features?: {
      registration?: boolean;
      emailVerification?: boolean;
      blockLoginUntilVerified?: boolean;
      autoLoginAfterSignup?: boolean;
    };
    emails?: {
      verification?: {
        subject?: string;
        body?: string;
      };
      passwordReset?: {
        subject?: string;
        body?: string;
      };
    };
  };
  postTypes?: Record<string, CustomPostTypeConfig>;
  taxonomies?: Record<string, CustomTaxonomyConfig>;
  options?: WpOptionsSchema;
  /** Declarative redirects, served by the Companion backend (see ForgeWPRedirect). */
  redirects?: ForgeWPRedirect[];
  themeMods?: Record<string, any>;
  seed?: ForgeWPSeedConfig;
  i18n?: ForgeWPI18nConfig;
  settings?: {
    /** Explicit location descriptions, taking precedence over inferred menu labels. */
    menus?: Record<string, { description?: string }>;
    layout?: {
      contentSize?: string;
      wideSize?: string;
    };
    color?: {
      palette?: ColorPreset[];
      custom?: boolean;
    };
    typography?: {
      fontSizes?: FontSizePreset[];
      fontFamilies?: FontFamilyPreset[];
      googleFonts?: string[];
    };
  };
  plugins?: ForgeWPPlugin[];
  forms?: Record<string, ForgeWPFormConfig>;
  /**
   * Capability required to manage form fields and view stored submissions.
   * Defaults to `manage_options`. Granting a lower capability also grants
   * access to submitted form data.
   */
  formsAdminCapability?: string;
}

export interface ForgeWPBuildAssets {
  cssFile: string;
  jsFile?: string;
}

export interface ForgeWPStaticRouteAssets {
  /** Build-relative stylesheet paths referenced by this route. */
  stylesheets: string[];
  /** Client runtime or module script paths referenced by this route, kept separate from native HTML. */
  clientScripts: string[];
  /** Build-relative non-CSS/JS assets referenced by route metadata (e.g. favicon). */
  otherAssets?: string[];
  /** Framework runtime payloads intentionally stripped from native HTML (e.g. Next RSC flight scripts). */
  strippedRuntime?: {
    rscPayloadCount?: number;
    scriptCount?: number;
    preloadCount?: number;
  };
}

export interface ForgeWPStaticRoute {
  /** Normalized route path starting with '/', e.g. '/', '/about', '/docs/intro'. */
  path: string;
  /** Route role in WordPress theme generation. */
  kind: 'home' | 'page' | 'not-found';
  /** WordPress page slug path for 'page' routes (e.g. 'about', 'docs/intro'). */
  slug?: string;
  /** Template identifier used for page-<templateSlug>.php and template-<templateSlug>.html. */
  templateSlug?: string;
  /** Human-readable route title for WordPress page provisioning and template headers. */
  title?: string;
  /** Rendered route HTML cleaned of framework runtime scripts. */
  html: string;
  /** Route-specific <head> metadata HTML (title, meta, icons, JSON-LD). */
  headHtml?: string;
  /** True when route markup owns its full document shell and should omit get_header()/get_footer(). */
  ownsShell?: boolean;
  /** True when the adapter already split shared layout chrome out of route html. */
  layoutExtracted?: boolean;
  /** Route-level asset and stripped client-runtime ownership inventory. */
  assets?: ForgeWPStaticRouteAssets;
  /** Source artifact path relative to themeRoot (for diagnostics). */
  sourceFile?: string;
}

export interface ForgeWPStaticLayout {
  lang?: string;
  htmlClass?: string;
  bodyClass?: string;
  sharedHeaderDetected?: boolean;
  sharedFooterDetected?: boolean;
}

export interface ForgeWPHierarchyTemplate {
  /** WordPress hierarchy template basename without .php (e.g. 'single-project', 'archive-project'). */
  templateName: string;
  /** WordPress hierarchy role. */
  kind: 'single' | 'archive';
  /** WordPress post type slug (e.g. 'post', 'project'). */
  postType: string;
  /** Rendered template HTML cleaned of framework runtime scripts. */
  html: string;
  /** Optional template-specific <head> metadata HTML. */
  headHtml?: string;
  /** True when the adapter already split shared layout chrome out of template html. */
  layoutExtracted?: boolean;
  /** Template-level asset and stripped client-runtime ownership inventory. */
  assets?: ForgeWPStaticRouteAssets;
  /** Normalized route path for the source template (when discovered from static export). */
  routePath?: string;
  /** Source artifact path relative to themeRoot (for diagnostics). */
  sourceFile?: string;
}

export interface ForgeWPStaticMarkup {
  appHtml: string;
  headerHtml?: string;
  footerHtml?: string;
  headHtml?: string;
  /** Head for the front page only (its own SEO props); head.html stays the fallback. */
  frontPageHeadHtml?: string;
  singleHtml?: string;
  singleHeadHtml?: string;
  notFoundHtml?: string;
  archiveHtml?: string;
  archiveHeadHtml?: string;
  singleAssets?: ForgeWPStaticRouteAssets;
  archiveAssets?: ForgeWPStaticRouteAssets;
  /** Optional adapter-owned fixed route records; preserves legacy .forgewp/template-*.html flow when omitted. */
  routes?: ForgeWPStaticRoute[];
  /** Optional adapter-owned WordPress hierarchy templates (single-<cpt>, archive-<cpt>). */
  hierarchyTemplates?: ForgeWPHierarchyTemplate[];
  /** Optional shared document/layout metadata discovered by the adapter. */
  layout?: ForgeWPStaticLayout;
}

export interface ForgeWPPackagedAssets {
  /** Source asset path to theme-relative output file. */
  assetFiles: Record<string, string>;
  /** Island identifier to theme-relative client module. */
  clientEntries: Record<string, string>;
  runtimeEntry?: string;
}

export interface ForgeWPMakeSingleResult {
  status: 'created' | 'exists';
  /** Page file, relative to the theme root. */
  file: string;
  /** Local preview route, for adapters that keep routes in a file. */
  route?: { status: 'added' | 'exists' | 'missing' | 'manual'; file: string };
  previewUrl?: string | null;
  /** Extra line printed under the result. */
  note?: string;
}

export interface ForgeWPFrameworkAdapter {
  /** Copy build output into the theme; returned paths are relative to outDir. */
  packageAssets?(
    themeRoot: string,
    outDir: string,
    options?: { islands?: string[] },
  ): ForgeWPPackagedAssets | Promise<ForgeWPPackagedAssets>;
  /** Build assets for export. React and HTML currently use Vite. */
  buildAssets?(
    themeRoot: string,
    options?: { packageManager?: string; verbose?: boolean },
  ): Promise<ForgeWPBuildAssets> | ForgeWPBuildAssets;
  /** Read a completed build without invoking the build script (skipBuild). */
  readBuildAssets?(themeRoot: string): Promise<ForgeWPBuildAssets> | ForgeWPBuildAssets;
  renderStaticMarkup(
    themeRoot: string,
  ): Promise<ForgeWPStaticMarkup> | ForgeWPStaticMarkup;
  scanForHydrationIslands(themeRoot: string): string[];
  findComponentPath(themeRoot: string, kebabName: string): string | null;
  getHydrationRollupInputs(themeRoot: string): Record<string, string>;
  onFresh?(themeRoot: string): Promise<void> | void;
  onMakeBlock?(
    themeRoot: string,
    options: {
      pascalCase: string;
      readableTitle: string;
      attributesList: string[];
      pc: any;
    },
  ): Promise<void> | void;
  onMakeShell?(
    themeRoot: string,
    options: {
      pascalCase: string;
      nameSlug: string;
      readableTitle: string;
      childrenSlugs: string[];
      shell: { className?: string; gridClassName?: string };
      innerBlocks: {
        allowedBlocks?: string[];
        template?: Array<[string, Record<string, any>?]>;
        templateLock?: boolean | 'all' | 'insert';
        orientation?: 'horizontal' | 'vertical';
      };
      category: string;
      icon: string;
      description: string;
      pc: any;
    },
  ): Promise<void> | void;
  onMakeLoop?(
    themeRoot: string,
    options: {
      pascalCase: string;
      postType: string;
      customFields: string[];
      automaticallySeeded: boolean;
      pc: any;
    },
  ): Promise<void> | void;
  onMakePage?(
    themeRoot: string,
    options: {
      pascalCase: string;
      pc: any;
    },
  ): Promise<void> | void;
  /** Create the page for one post of a custom post type; an existing page is kept. */
  onMakeSingle?(
    themeRoot: string,
    options: {
      postType: string;
      /** First sample post of the type, when there is one. */
      samplePost?: { id?: number; slug?: string; customFields?: Record<string, unknown> };
      config: Partial<ForgeWPThemeConfig>;
    },
  ): Promise<ForgeWPMakeSingleResult> | ForgeWPMakeSingleResult;
  /** Create the page that lists a custom post type; an existing page is kept. */
  onMakeArchive?(
    themeRoot: string,
    options: {
      postType: string;
      config: Partial<ForgeWPThemeConfig>;
    },
  ): Promise<ForgeWPMakeSingleResult> | ForgeWPMakeSingleResult;
  onSyncRoutes?(
    themeRoot: string,
    options: {
      routesToScaffold: Array<{ path: string; title: string }>;
      isForce: boolean;
      pc: any;
    },
  ): Promise<void> | void;
  getCriticalFiles?(themeRoot: string): string[];
}

export type ForgeWPFrameworkAdapterModule = ForgeWPFrameworkAdapter & {
  default?: ForgeWPFrameworkAdapter;
};

export interface ForgeWPExportProgress {
  stage: string;
  message: string;
}

export interface ForgeWPExportOptions {
  themeRoot: string;
  skipBuild?: boolean;
  zip?: boolean;
  packageManager?: string;
  validate?: boolean;
  strict?: boolean;
  onProgress?: (progress: ForgeWPExportProgress) => void;
}

export interface ForgeWPExportResult {
  config: ForgeWPThemeConfig;
  outDir: string;
  zipPath: string | null;
  assets: ForgeWPBuildAssets;
}

export function exportTheme(options: ForgeWPExportOptions): Promise<ForgeWPExportResult>;

export interface ForgeWPValidationOptions {
  themeRoot: string;
  outDir: string;
  assets: ForgeWPBuildAssets;
  config: ForgeWPThemeConfig;
  strict?: boolean;
  routes?: ForgeWPStaticRoute[];
}

export interface ForgeWPValidationResult {
  missing: string[];
  warnings: string[];
}

export function validateExport(options: ForgeWPValidationOptions): Promise<ForgeWPValidationResult>;

export interface ForgeWPHydrationIsland {
  name: string;
  file: string;
  trigger: string;
  preload: string;
  media: string | null;
  connection: string | null;
  clientOnly: boolean;
  smartDiscovered?: boolean;
  rootClassName?: string | null;
  rootClassNameUnresolved?: boolean;
}

export function scanForHydrationIslandsWithProps(themeRoot: string): ForgeWPHydrationIsland[];

/** Parsed editable field records; extra provider-specific metadata is retained. */
export interface ForgeWPEditableField {
  type: string;
  label?: string;
  default?: unknown;
  [key: string]: unknown;
}

export function scanForEditableSchemas(themeRoot: string): Record<string, Record<string, ForgeWPEditableField>>;

export interface ForgeWPIslandDiagnostic {
  name: string;
  sizeKb: number;
  isHeavy: boolean;
  chunkPath: string;
}

export interface ForgeWPHydrationAnalysis {
  heavyCount: number;
  results: ForgeWPIslandDiagnostic[];
  violations?: Array<{
    type: string;
    file: string;
    message: string;
    severity: 'warning' | 'error';
    lineContent?: string;
  }>;
}

export function analyzeHydrationIslands(themeRoot: string, mapping: Record<string, string>): ForgeWPHydrationAnalysis;

export function generateVisualReport(
  themeRoot: string,
  analysis: ForgeWPHydrationAnalysis,
  islandsWithProps: ForgeWPHydrationIsland[],
  config: ForgeWPThemeConfig,
): string;

export function loadConfig(themeRoot: string): Promise<ForgeWPThemeConfig>;

export function defineConfig(config: ForgeWPThemeConfig): ForgeWPThemeConfig;

export function validateCriticalFiles(
  themeRoot: string,
  options?: { adapter?: ForgeWPFrameworkAdapter; restoreBlueprints?: boolean },
): void;

export function scanForHydrationIslands(themeRoot: string): string[];

export function findComponentPath(
  themeRoot: string,
  kebabName: string,
): string | null;

export function getHydrationRollupInputs(
  themeRoot: string,
): Record<string, string>;

export function resolveFrameworkAdapter(adapterName?: string): string;

export function loadFrameworkAdapter(
  adapterName?: string,
): Promise<ForgeWPFrameworkAdapterModule>;

export function forgewpPageConfigPlugin(): any;
export function forgewpVirtualPlugin(options?: { projectRoot?: string }): any;
