/**
 * @forgewp/react/next
 *
 * Next.js configuration wrapper for the ForgeWP Next.js App Router adapter.
 * Encapsulates:
 * - Boundary-selected static export (`output: 'export'` by default for native
 *   WordPress theme extraction, or standard Next server output when
 *   `FORGEWP_DEPLOYMENT_MODE=decoupled`).
 * - `transpilePackages: ['@forgewp/react']` so Next compiles ForgeWP's source package.
 * - Webpack `resolve.extensionAlias` mapping `.js` -> `['.ts', '.tsx', '.js']`
 *   so non-Vite webpack builds resolve TypeScript source imports cleanly.
 */
export type ForgeWPNextDeploymentMode = 'native' | 'decoupled';
export interface ForgeWPNextRedirectRule {
    from: string;
    to: string;
    status?: 301 | 302 | 307 | 308;
    ifNotFound?: boolean;
}
export interface ForgeWPNextRedirectEntry {
    source: string;
    destination: string;
    statusCode: 301 | 302 | 307 | 308;
}
export interface ForgeWPNextAutoHydrateOptions {
    /** Default ForgeWP hydration trigger for auto-wrapped islands (default: `'visible'`). */
    defaultTrigger?: 'visible' | 'load' | 'idle' | 'interaction';
}
export interface ForgeWPNextOptions {
    /**
     * Override deployment mode. Defaults to `process.env.FORGEWP_DEPLOYMENT_MODE`
     * (`'decoupled'` vs `'native'`).
     */
    deploymentMode?: ForgeWPNextDeploymentMode;
    /**
     * Additional workspace or ForgeWP packages to include in `transpilePackages`.
     */
    transpilePackages?: string[];
    /**
     * When enabled, automatically detects interactive `'use client'` components
     * rendered inside App Router pages (`src/app/` or `app/`) during
     * `FORGEWP_NATIVE_EXPORT=1` and wraps them in `<Hydrate>` (excluding `src/blocks/`,
     * `defineBlock`, `@forgewp-no-hydrate`, and components already wrapped in `<Hydrate>`).
     */
    autoHydrate?: boolean | ForgeWPNextAutoHydrateOptions;
    /**
     * Declarative redirects from `wp.config.ts` (`redirects`). Mapped to Next.js
     * `redirects()` in decoupled mode so both origins serve the same redirect table.
     * Skipped during native static export (handled by Companion Plugin / theme PHP).
     */
    redirects?: ForgeWPNextRedirectRule[];
    /**
     * Optional list of known App Router route paths (e.g. `['/about', '/studie']`)
     * used to skip `ifNotFound: true` redirects that would shadow an existing route.
     * When omitted in Node.js, `withForgeWP()` checks `src/app/` and `app/` automatically.
     */
    appRoutes?: string[];
}
export interface ForgeWPNextLikeConfig {
    output?: string;
    transpilePackages?: string[];
    redirects?: () => Promise<any[]> | any[];
    webpack?: (config: any, context: any) => any;
    [key: string]: any;
}
/**
 * Convert ForgeWP declarative redirects (`wp.config.ts` `redirects`) into
 * Next.js `redirects()` entries.
 *
 * `ifNotFound: true` has no direct Next.js filesystem fallback equivalent:
 * when `appRoutes` contains the normalized `from` path, the rule is skipped so
 * it does not shadow an existing App Router page (flagged by `forgewp doctor`).
 */
export declare function toNextRedirects(rules: ForgeWPNextRedirectRule[] | undefined, options?: {
    appRoutes?: Iterable<string>;
}): {
    redirects: ForgeWPNextRedirectEntry[];
    skippedIfNotFound: ForgeWPNextRedirectRule[];
};
/**
 * Statically extract `redirects: [ { from, to, status?, ifNotFound? }, ... ]`
 * from a `wp.config.{ts,js,mjs,cjs}` source string without executing TS/ESM
 * imports (avoids Next.js config-loader crashes on `.js` TS extensions).
 */
export declare function extractRedirectsFromWpConfigSource(source: string): ForgeWPNextRedirectRule[];
/**
 * Wrap a Next.js configuration object with ForgeWP's required build and module
 * resolution settings for both native WordPress theme export and decoupled
 * Next.js deployment.
 *
 * @example
 * ```ts
 * // next.config.ts or next.config.mjs
 * import { withForgeWP } from '@forgewp/react/next';
 *
 * export default withForgeWP({
 *   // your custom Next.js config options
 * });
 * ```
 */
export declare function withForgeWP<T extends ForgeWPNextLikeConfig = ForgeWPNextLikeConfig>(nextConfig?: T, options?: ForgeWPNextOptions): T;
export default withForgeWP;
