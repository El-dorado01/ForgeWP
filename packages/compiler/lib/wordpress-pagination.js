/**
 * `<WpPagination />` renders a `<forgewp-pagination>` marker during export.
 * `compilePaginationMarkers()` replaces it with links to the previous and next page of
 * WordPress's main query. A link without a page is left out, and so is an empty `<nav>`.
 */

const MARKER = /<forgewp-pagination\b([^>]*?)\/?>(?:\s*<\/forgewp-pagination>)?/g;

/**
 * @param {string} html
 * @returns {string}
 */
export function compilePaginationMarkers(html) {
  if (!html.includes('<forgewp-pagination')) return html;
  return html.replace(MARKER, (_match, attributes) => {
    const read = (name) => attributes.match(new RegExp(`\\s${name}="([^"]*)"`))?.[1] ?? '';
    const link = (variable, url, label) =>
      `<?php if ( ${variable} ) : ?><a href="<?php echo esc_url( ${url} ); ?>" class="${read('data-link-class')}">${label}</a><?php endif; ?>`;
    return (
      `<?php $forgewp_page = max( 1, (int) get_query_var( 'paged' ) ); $forgewp_pages = (int) $GLOBALS['wp_query']->max_num_pages; ?>` +
      `<?php if ( $forgewp_pages > 1 ) : ?><nav class="${read('data-class')}" aria-label="${read('data-label')}">` +
      link('$forgewp_page > 1', 'get_pagenum_link( $forgewp_page - 1, false )', read('data-newer')) +
      link('$forgewp_page < $forgewp_pages', 'get_pagenum_link( $forgewp_page + 1, false )', read('data-older')) +
      `</nav><?php endif; ?>`
    );
  });
}
