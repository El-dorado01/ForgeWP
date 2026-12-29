/**
 * `<WpMenu location="primary" />` renders the items of cms/menus during export and marks its
 * `<nav>` with data attributes. `compileMenuMarkers()` replaces those items with PHP that prints
 * the menu assigned to the location, so a change in Appearance → Menus shows on the site. The
 * markup matches the component's, because the browser may hydrate it inside an island.
 */

const MENU = /<nav\b([^>]*\sdata-forgewp-menu="([^"]*)"[^>]*)>([\s\S]*?)<\/nav>/g;

function attribute(attributes, name) {
  return attributes.match(new RegExp(`\\s${name}="([^"]*)"`))?.[1] ?? '';
}

function linkPhp(item, className) {
  return (
    `<a href="<?php echo esc_url( ${item}['url'] ); ?>" class="${className}"` +
    `<?php if ( ! empty( ${item}['target'] ) ) : ?> target="<?php echo esc_attr( ${item}['target'] ); ?>"<?php endif; ?>` +
    `<?php if ( '_blank' === ${item}['target'] ) : ?> rel="noopener noreferrer"<?php endif; ?>>` +
    `<?php echo esc_html( ${item}['title'] ); ?></a>`
  );
}

/**
 * @param {string} html
 * @returns {string}
 */
export function compileMenuMarkers(html) {
  if (!html.includes('data-forgewp-menu="')) return html;
  return html.replace(MENU, (_match, attributes, location) => {
    const link = attribute(attributes, 'data-forgewp-menu-link');
    const submenu = attribute(attributes, 'data-forgewp-menu-submenu');
    const key = location.replace(/[^a-zA-Z0-9_-]/g, '');
    const ownAttributes = attributes.replace(/\sdata-forgewp-menu(?:-link|-submenu)?="[^"]*"/g, '');
    return (
      `<nav${ownAttributes}>` +
      `<?php foreach ( forgewp_menu_items( '${key}', forgewp_resource_lang( null ) ) as $forgewp_item ) : ?>` +
      `<div<?php if ( ! empty( $forgewp_item['classes'] ) ) : ?> class="<?php echo esc_attr( implode( ' ', $forgewp_item['classes'] ) ); ?>"<?php endif; ?>>` +
      linkPhp('$forgewp_item', link) +
      `<?php if ( ! empty( $forgewp_item['children'] ) ) : ?><div class="${submenu}">` +
      `<?php foreach ( $forgewp_item['children'] as $forgewp_child ) : ?>${linkPhp('$forgewp_child', link)}<?php endforeach; ?>` +
      `</div><?php endif; ?></div><?php endforeach; ?></nav>`
    );
  });
}
