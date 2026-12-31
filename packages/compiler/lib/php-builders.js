/**
 * Helper to build WordPress theme style.css file content.
 *
 * @param {import('./types.js').ForgeWPThemeConfig} config
 * @returns {string}
 */
import { resolveThemeCompatibility } from './theme-compatibility.js';

export function buildStyleCss(config) {
  const compatibility = resolveThemeCompatibility(config);
  return `/*
Theme Name: ${config.name}
Theme URI: https://forgewp.dev
Author: ForgeWP
Description: ${config.description}
Version: ${config.version}
Requires at least: ${compatibility.requiresWordPress}
${compatibility.testedUpTo ? `Tested up to: ${compatibility.testedUpTo}\n` : ''}Requires PHP: ${compatibility.requiresPhp}
License: GNU General Public License v2 or later
License URI: https://www.gnu.org/licenses/gpl-2.0.html
Text Domain: ${config.textDomain}
*/

/* Compiled styles are enqueued from assets/ via functions.php */

/*
 * ForgeWP content-width system — lets classic-template pages (page.php, single.php,
 * index.php, archive.php) support per-block wide/full alignment without a hardcoded
 * pixel cap. Sizes come from theme.json's settings.layout.contentSize/wideSize, which
 * WordPress automatically emits as these CSS custom properties.
 */
.forgewp-content-width {
  max-width: var(--wp--style--global--content-size, 720px);
  margin-left: auto;
  margin-right: auto;
}
.forgewp-content-width > .alignwide {
  max-width: var(--wp--style--global--wide-size, 1200px);
  margin-left: auto;
  margin-right: auto;
}
.forgewp-content-width > .alignfull {
  max-width: none;
  width: 100vw;
  margin-left: calc(50% - 50vw);
  margin-right: calc(50% - 50vw);
}
`;
}

/**
 * Generate Advanced Custom Fields (ACF) PHP array structure for a field.
 */
export function generateAcfFieldPhp(key, field, parentKey = '') {
  const acfKey = parentKey ? `${parentKey}_${key}` : `field_${key}`;
  const label = field.label || key.charAt(0).toUpperCase() + key.slice(1);
  const typeMap = {
    text: 'text',
    richText: 'wysiwyg',
    boolean: 'true_false',
    image: 'image',
    repeater: 'repeater',
    color: 'color_picker',
    select: 'select',
    number: 'number',
    url: 'url',
  };
  const acfType = field.customType || typeMap[field.type] || 'text';

  let php = `            array(
                'key' => '${acfKey}',
                'label' => '${label.replace(/'/g, "\\'")}',
                'name' => '${key}',
                'type' => '${acfType}',`;

  // ACF's image field holds an attachment ID. Given a path as its default, it would save that
  // path with the page, and the path goes stale when an export renames the packaged file.
  if (field.default !== undefined && acfType !== 'image') {
    if (typeof field.default === 'boolean') {
      php += `\n                'default_value' => ${field.default ? 1 : 0},`;
    } else if (typeof field.default === 'string') {
      php += `\n                'default_value' => '${field.default.replace(/'/g, "\\'")}',`;
    }
  }

  if (acfType === 'image') {
    php += `\n                'return_format' => 'url',`;
  } else if (acfType === 'relationship') {
    const pts = field.postTypes
      ? field.postTypes.map((pt) => `'${pt}'`).join(', ')
      : '';
    const ptExpr = pts ? `array(${pts})` : `array()`;
    php += `\n                'post_type' => ${ptExpr},\n                'filters' => array('search', 'taxonomy'),\n                'return_format' => 'id',`;
  } else if (acfType === 'true_false') {
    php += `\n                'ui' => 1,`;
  } else if (acfType === 'select' && field.options) {
    const choices = field.options
      .map((opt) => {
        if (typeof opt === 'string') {
          return `'${opt.replace(/'/g, "\\'")}' => '${opt.replace(/'/g, "\\'")}'`;
        }
        return `'${String(opt.value).replace(/'/g, "\\'")}' => '${String(opt.label).replace(/'/g, "\\'")}'`;
      })
      .join(', ');
    php += `\n                'choices' => array(${choices}),`;
  } else if (acfType === 'number') {
    if (field.min !== undefined)
      php += `\n                'min' => ${field.min},`;
    if (field.max !== undefined)
      php += `\n                'max' => ${field.max},`;
  } else if (acfType === 'repeater' && field.fields) {
    const subFieldsPhp = Object.entries(field.fields)
      .map(([subKey, subField]) =>
        generateAcfFieldPhp(subKey, subField, acfKey),
      )
      .join(',\n');
    php += `\n                'sub_fields' => array(
${subFieldsPhp}
                ),`;
  }

  php += `\n            )`;
  return php;
}

/**
 * Generate dynamic ACF fallback PHP generation block.
 */
export function generateDynamicAcfFieldPhp(key, field, templateSlug = '') {
  // ACF field 'key' must be globally unique across the whole install — it's
  // ACF's own internal registry identifier, distinct from 'name' (the actual
  // postmeta key, which SHOULD be shared across templates when two pages
  // both use e.g. "hero_subtitle" for their own hero section; that's fine,
  // each post has its own meta row). Without this namespace prefix, every
  // template reusing a common field name (hero_title, hero_subtitle, hero_badge, …)
  // generated the identical key (e.g. 'field_hero_subtitle'), so whichever
  // schema's field group ACF resolved that key against last effectively
  // dictated the formatting (text vs wysiwyg) for every OTHER template's
  // same-named field too — e.g. a richText hero_subtitle on one page could
  // make a plain-text hero_subtitle on another page get wpautop-wrapped.
  const keyNamespace = templateSlug ? templateSlug.replace(/-/g, '_') : '';
  const parentKeyPrefix = keyNamespace ? `field_${keyNamespace}` : '';
  const acfKey = parentKeyPrefix ? `${parentKeyPrefix}_${key}` : `field_${key}`;
  const label = field.label || key.charAt(0).toUpperCase() + key.slice(1);
  const typeMap = {
    text: 'text',
    richText: 'wysiwyg',
    boolean: 'true_false',
    image: 'image',
    repeater: 'repeater',
  };
  const acfType = typeMap[field.type] || 'text';

  if (acfType !== 'repeater') {
    const fieldDef = generateAcfFieldPhp(key, field, parentKeyPrefix);
    return `    $fields[] = ${fieldDef.trim()};\n`;
  }

  const acfProDef = generateAcfFieldPhp(key, field, parentKeyPrefix);
  const defaultRows = Array.isArray(field.default) ? field.default : [];
  const defaultRowCount = defaultRows.length || 4;

  let fallbackPhp = `    if ( function_exists('acf_is_pro') && acf_is_pro() ) {
        $fields[] = ${acfProDef.trim()};
    } else {
        $post_id = isset($_GET['post']) ? intval($_GET['post']) : (isset($_POST['post_ID']) ? intval($_POST['post_ID']) : 0);
        $count = $post_id ? intval(get_post_meta($post_id, '${key}', true)) : 0;
        if ($count <= 0) {
            $count = ${defaultRowCount};
        }
        for ($i = 0; $i < $count; $i++) {\n`;

  for (const [subKey, subField] of Object.entries(field.fields)) {
    const subLabel =
      subField.label || subKey.charAt(0).toUpperCase() + subKey.slice(1);
    const subTypeMap = {
      text: 'text',
      richText: 'wysiwyg',
      boolean: 'true_false',
      image: 'image',
      color: 'color_picker',
      select: 'select',
      number: 'number',
      url: 'url',
    };
    const subType = subTypeMap[subField.type] || 'text';

    fallbackPhp += `            $fields[] = array(
                'key' => "${parentKeyPrefix ? `${parentKeyPrefix}_` : 'field_'}${key}_" . $i . "_${subKey}",
                'label' => "${label.replace(/'/g, "\\'")}" . " " . ($i + 1) . ": ${subLabel.replace(/'/g, "\\'")}",
                'name' => "${key}_" . $i . "_${subKey}",
                'type' => '${subType}',`;

    if (subType === 'image') {
      fallbackPhp += `\n                'return_format' => 'url',`;
    } else if (subType === 'true_false') {
      fallbackPhp += `\n                'ui' => 1,`;
    } else if (subType === 'select' && subField.options) {
      const choices = subField.options
        .map((opt) => {
          if (typeof opt === 'string') {
            return `'${opt.replace(/'/g, "\\'")}' => '${opt.replace(/'/g, "\\'")}'`;
          }
          return `'${String(opt.value).replace(/'/g, "\\'")}' => '${String(opt.label).replace(/'/g, "\\'")}'`;
        })
        .join(', ');
      fallbackPhp += `\n                'choices' => array(${choices}),`;
    } else if (subType === 'number') {
      if (subField.min !== undefined)
        fallbackPhp += `\n                'min' => ${subField.min},`;
      if (subField.max !== undefined)
        fallbackPhp += `\n                'max' => ${subField.max},`;
    }
    fallbackPhp += `\n            );\n`;
  }

  fallbackPhp += `        }
    }\n`;

  return fallbackPhp;
}

/**
 * Unlayered link reset printed after wp_head().
 *
 * Tailwind utilities live in `@layer`, so an unlayered `text-decoration`
 * shorthand here beats `.decoration-*` and forces the line color back to
 * currentColor. Set only the line so decoration color, style, thickness,
 * and offset from the page survive on every project.
 */
export const LINK_RESET_CSS = `    a { text-decoration-line: none; }
    a:hover { text-decoration-line: none; }
    .underline { text-decoration-line: underline !important; }
    .hover\\:underline:hover { text-decoration-line: underline !important; }`;

function escapeHtmlAttrValue(value) {
  return String(value || '')
    .replace(/<\?|\?>/g, '')
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function escapePhpSingleQuotedValue(value) {
  return String(value || '')
    .replace(/<\?|\?>/g, '')
    .replace(/\\/g, '\\\\')
    .replace(/'/g, "\\'");
}

export function formatHtmlOpenTag(htmlClass = '') {
  const trimmed = typeof htmlClass === 'string' ? htmlClass.trim() : '';
  if (!trimmed) return '<html <?php language_attributes(); ?>>';
  return `<html <?php language_attributes(); ?> class="${escapeHtmlAttrValue(trimmed)}">`;
}

export function formatBodyOpenTag(bodyClass = '') {
  const trimmed = typeof bodyClass === 'string' ? bodyClass.trim() : '';
  if (!trimmed) return '<body <?php body_class(); ?>>';
  return `<body <?php body_class('${escapePhpSingleQuotedValue(trimmed)}'); ?>>`;
}

export function buildHeadTargetOutputPhp(indent = '  ') {
  const pad = String(indent || '');
  return [
    `${pad}<?php`,
    `${pad}// Yield SEO metadata control to active SEO plugins to prevent duplication,`,
    `${pad}// while preserving structural route-scoped stylesheets, preloads, and non-JSON-LD author scripts.`,
    `${pad}// forgewp_seo_plugin_active() (functions.php) is the single source of truth.`,
    `${pad}$target = function_exists('forgewp_resolve_head_target') ? forgewp_resolve_head_target() : '';`,
    `${pad}if ($target && file_exists($target)) {`,
    `${pad}    ob_start();`,
    `${pad}    include $target;`,
    `${pad}    $content = ob_get_clean();`,
    `${pad}    if (has_site_icon()) {`,
    `${pad}        // The Site Icon set in WordPress replaces icons that come with the theme`,
    `${pad}        $content = preg_replace('/<link\\b(?=[^>]*\\brel=["\\']?(?:shortcut |apple-touch-)?icon["\\'\\s>])[^>]*>/i', '', $content);`,
    `${pad}    }`,
    `${pad}    if ( ! forgewp_seo_plugin_active() ) {`,
    `${pad}        // Strip duplicate title tag so standard wp_head title-tag support outputs it cleanly`,
    `${pad}        echo preg_replace('/<title>.*?<\\/title>/is', '', $content);`,
    `${pad}    } else {`,
    `${pad}        if (preg_match_all('/<link\\b(?=[^>]*\\brel=(?:"(?:stylesheet|preload)"|\\'(?:stylesheet|preload)\\'|(?:stylesheet|preload)(?=[\\s>])))[^>]*>|<style\\b[^>]*>.*?<\\/style>|<script\\b(?![^>]*\\btype\\s*=\\s*["\\']?\\s*application\\/ld\\+json\\b)[^>]*>.*?<\\/script>/is', $content, $forgewp_head_assets)) {`,
    `${pad}            echo implode("\\n", $forgewp_head_assets[0]);`,
    `${pad}        }`,
    `${pad}    }`,
    `${pad}}`,
    `${pad}?>`,
  ].join('\n');
}

export function buildHeaderPhp(config, options = {}) {
  const preloadHtml =
    Array.isArray(options.preloadTags) && options.preloadTags.length > 0
      ? '  ' + options.preloadTags.join('\n  ') + '\n'
      : '';
  const htmlTag = formatHtmlOpenTag(options.htmlClass);
  const bodyTag = formatBodyOpenTag(options.bodyClass);
  const headOutputPhp = buildHeadTargetOutputPhp('  ');

  return `<?php
/**
 * Theme header
 *
 * @package ${config.textDomain}
 */
?><!DOCTYPE html>
${htmlTag}
<head>
  <meta charset="<?php bloginfo('charset'); ?>">
  <meta name="viewport" content="width=device-width, initial-scale=1">
${preloadHtml}${headOutputPhp}
  <?php wp_head(); ?>
  <style>
    /* Reset WP link underlines to match React/Tailwind expected styling */
${LINK_RESET_CSS}
  </style>
</head>
${bodyTag}
<?php wp_body_open(); ?>
<?php
$header_file = get_template_directory() . '/forgewp-static/header.html';
if (file_exists($header_file)) {
    include $header_file;
}
?>
`;
}

export function buildFooterPhp(config) {
  return `<?php
/**
 * Theme footer
 *
 * @package ${config.textDomain}
 */
$footer_file = get_template_directory() . '/forgewp-static/footer.html';
if (file_exists($footer_file)) {
    include $footer_file;
}
wp_footer();
?>
</body>
</html>
`;
}

function shellOwnedFrontPagePhp(options = {}) {
  const htmlTag = formatHtmlOpenTag(options.htmlClass);
  const bodyTag = formatBodyOpenTag(options.bodyClass);
  const headOutputPhp = buildHeadTargetOutputPhp('  ');
  return `<?php
/**
 * Front page whose route renders with a blank layout.
 *
 * The page component already includes its own shell, and that shell shares
 * client state with the page (scroll, motion, refs). Including the default
 * layout header/footer here would paint a second shell and leave the real
 * one static. The Builder template still uses the layout chrome, because
 * that canvas is block markup rather than the page component.
 *
 * @package forgewp
 */

$forgewp_use_builder = false;
if (is_front_page()) {
    // get_queried_object_id() — NOT get_option('page_on_front') — because
    // that option is a single, raw post ID with no guarantee of being
    // language-aware: on a Polylang multilingual site, the German and
    // English homepages are separate posts, each with their own page
    // template setting, and get_queried_object_id() is WordPress's own
    // resolution of whichever one is actually being displayed for this
    // request. Reading page_on_front directly here previously meant a
    // template switched to "ForgeWP Builder" on one language's homepage
    // was silently ignored while viewing any other language — it fell
    // through to the static baked-in markup below instead.
    $front_id = get_queried_object_id();
    if ($front_id > 0) {
        $tpl = get_page_template_slug($front_id);
        if ($tpl === 'template-forgewp-builder.php') {
            $forgewp_use_builder = true;
        }
    }
}

if ($forgewp_use_builder && have_posts()) {
    get_header();
    while (have_posts()) {
        the_post();
        $forgewp_hide_title = function_exists('forgewp_should_hide_page_title')
            ? forgewp_should_hide_page_title(get_the_ID())
            : true;
        echo '<main class="forgewp-builder-canvas">';
        if (!$forgewp_hide_title) {
            echo '<div class="forgewp-content-width">';
            echo '<h1 class="text-4xl font-bold mb-6">' . get_the_title() . '</h1>';
            echo '</div>';
        }
        the_content();
        echo '</main>';
    }
    get_footer();
} else {
?>
<!DOCTYPE html>
${htmlTag}
<head>
  <meta charset="<?php bloginfo('charset'); ?>">
  <meta name="viewport" content="width=device-width, initial-scale=1">
${headOutputPhp}
  <?php wp_head(); ?>
  <style>
${LINK_RESET_CSS}
  </style>
</head>
${bodyTag}
<?php wp_body_open(); ?>
<?php
    $markup_file = get_template_directory() . '/forgewp-static/content.html';

    if (is_front_page() && file_exists($markup_file)) {
        if (is_page() && have_posts()) {
            while (have_posts()) {
                the_post();
                include $markup_file;
            }
        } else {
            include $markup_file;
        }
    } elseif (have_posts()) {
        echo '<main class="px-6 py-12">';
        while (have_posts()) {
            the_post();
            echo '<article class="mb-12">';
            echo '<div class="forgewp-content-width">';
            echo '<h1 class="text-3xl font-bold mb-4">' . get_the_title() . '</h1>';
            echo '</div>';
            echo '<div class="forgewp-content-width prose prose-zinc max-w-none">';
            the_content();
            echo '</div>';
            echo '</article>';
        }
        echo '</main>';
    }
    wp_footer();
?>
</body>
</html>
<?php
}
`;
}

export function buildIndexPhp(options = {}) {
  if (options.ownsShell) return shellOwnedFrontPagePhp(options);
  return `<?php
/**
 * Main template / front page — baked static markup by default.
 *
 * WordPress always prefers front-page.php for the site front page, which
 * normally ignores the page template dropdown. We still honor
 * "ForgeWP Builder" (template-forgewp-builder.php) when assigned to the
 * static front page so editors can switch to a block canvas.
 *
 * @package forgewp
 */

get_header();

$forgewp_use_builder = false;
if (is_front_page()) {
    // get_queried_object_id() — NOT get_option('page_on_front') — because
    // that option is a single, raw post ID with no guarantee of being
    // language-aware: on a Polylang multilingual site, the German and
    // English homepages are separate posts, each with their own page
    // template setting, and get_queried_object_id() is WordPress's own
    // resolution of whichever one is actually being displayed for this
    // request. Reading page_on_front directly here previously meant a
    // template switched to "ForgeWP Builder" on one language's homepage
    // was silently ignored while viewing any other language — it fell
    // through to the static baked-in markup below instead.
    $front_id = get_queried_object_id();
    if ($front_id > 0) {
        $tpl = get_page_template_slug($front_id);
        if ($tpl === 'template-forgewp-builder.php') {
            $forgewp_use_builder = true;
        }
    }
}

if ($forgewp_use_builder && have_posts()) {
    while (have_posts()) {
        the_post();
        $forgewp_hide_title = function_exists('forgewp_should_hide_page_title')
            ? forgewp_should_hide_page_title(get_the_ID())
            : true;
        echo '<main class="forgewp-builder-canvas">';
        if (!$forgewp_hide_title) {
            echo '<div class="forgewp-content-width">';
            echo '<h1 class="text-4xl font-bold mb-6">' . get_the_title() . '</h1>';
            echo '</div>';
        }
        the_content();
        echo '</main>';
    }
} else {
    $markup_file = get_template_directory() . '/forgewp-static/content.html';

    if (is_front_page() && file_exists($markup_file)) {
        if (is_page() && have_posts()) {
            while (have_posts()) {
                the_post();
                include $markup_file;
            }
        } else {
            include $markup_file;
        }
    } elseif (have_posts()) {
        echo '<main class="px-6 py-12">';
        while (have_posts()) {
            the_post();
            echo '<article class="mb-12">';
            echo '<div class="forgewp-content-width">';
            echo '<h1 class="text-3xl font-bold mb-4">' . get_the_title() . '</h1>';
            echo '</div>';
            echo '<div class="forgewp-content-width prose prose-zinc max-w-none">';
            the_content();
            echo '</div>';
            echo '</article>';
        }
        echo '</main>';
    }
}

get_footer();
`;
}

export function buildSinglePhp() {
  return `<?php
/**
 * Single post template
 *
 * @package forgewp
 */

get_header();

$single_file = get_template_directory() . '/forgewp-static/single.html';
if (file_exists($single_file)) {
    if (have_posts()) {
        while (have_posts()) {
            the_post();
            include $single_file;
        }
    }
} else {
    if (have_posts()) {
        while (have_posts()) {
            the_post();
            echo '<main class="px-6 py-12">';
            echo '<article>';
            echo '<div class="forgewp-content-width">';
            echo '<h1 class="text-4xl font-bold mb-6">' . get_the_title() . '</h1>';
            echo '</div>';
            echo '<div class="forgewp-content-width prose prose-zinc max-w-none">';
            the_content();
            echo '</div>';
            echo '</article>';
            echo '</main>';
        }
    }
}

get_footer();
`;
}

export function build404Php() {
  return `<?php
/**
 * 404 template
 *
 * @package forgewp
 */

get_header();

$notFound_file = get_template_directory() . '/forgewp-static/404.html';
if (file_exists($notFound_file)) {
    include $notFound_file;
} else {
    echo '<main class="flex min-h-[60vh] flex-col items-center justify-center text-center px-6 py-24">';
    echo '<p class="text-base font-semibold text-zinc-900">404</p>';
    echo '<h1 class="mt-4 text-3xl font-bold tracking-tight text-zinc-900 sm:text-5xl">Page not found</h1>';
    echo '<p class="mt-6 text-base leading-7 text-zinc-600">Sorry, we couldn’t find the page you’re looking for.</p>';
    echo '</main>';
}

get_footer();
`;
}

export function buildArchivePhp() {
  return `<?php
/**
 * Archive template — category, tag, date, and author archives.
 * Loads the ForgeWP compiled archive.html which contains the post loop.
 *
 * @package forgewp
 */

get_header();

$archive_file = get_template_directory() . '/forgewp-static/archive.html';

if (file_exists($archive_file)) {
    include $archive_file;
} else {
    echo '<main class="forgewp-content-width px-6 py-12">';
    the_archive_title('<h1 class="text-3xl font-bold mb-8">', '</h1>');
    if (have_posts()) {
        echo '<div class="space-y-8">';
        while (have_posts()) {
            the_post();
            echo '<article>';
            echo '<h2 class="text-xl font-bold"><a href="' . get_permalink() . '">' . get_the_title() . '</a></h2>';
            echo '<div class="text-sm text-zinc-500 mt-1">' . get_the_date() . ' by ' . get_the_author() . '</div>';
            echo '<div class="mt-3 text-zinc-600">';
            the_excerpt();
            echo '</div>';
            echo '</article>';
        }
        echo '</div>';
    } else {
        echo '<p>No posts found.</p>';
    }
    echo '</main>';
}

get_footer();
`;
}

export function buildPagePhp() {
  return `<?php
/**
 * Static page template — WordPress pages (e.g. About, Contact).
 * Reuses single.html since static pages share the same title+content structure.
 *
 * @package forgewp
 */

get_header();

$page_file = get_template_directory() . '/forgewp-static/single.html';

if (file_exists($page_file)) {
    if (have_posts()) {
        while (have_posts()) {
            the_post();
            include $page_file;
        }
    }
} else {
    if (have_posts()) {
        while (have_posts()) {
            the_post();
            $forgewp_hide_title = function_exists('forgewp_should_hide_page_title')
                ? forgewp_should_hide_page_title(get_the_ID())
                : true;
            echo '<main class="px-6 py-12">';
            echo '<article>';
            if (!$forgewp_hide_title) {
                echo '<div class="forgewp-content-width">';
                echo '<h1 class="text-4xl font-bold mb-6">' . get_the_title() . '</h1>';
                echo '</div>';
            }
            echo '<div class="forgewp-content-width prose prose-zinc max-w-none">';
            the_content();
            echo '</div>';
            echo '</article>';
            echo '</main>';
        }
    }
}

get_footer();
`;
}

export function buildPlaceholderPagePhp(config = {}) {
  const td = (config.textDomain || 'forgewp').replace(/'/g, "\\'");
  return `<?php
/**
 * Template Name: Coming Next
 * Description: Fallback for React routes that exist in local routing/menus but have no dedicated page file yet.
 *
 * @package ${td}
 */

get_header();

$forgewp_page_desc = get_post_meta(get_the_ID(), '_forgewp_page_description', true);
if (empty($forgewp_page_desc)) {
    $forgewp_page_desc = get_the_content();
}
if (empty($forgewp_page_desc)) {
    $forgewp_page_desc = __('This page is scaffolded and will be built soon.', '${td}');
}
?>
<div class="container-wide py-20 md:py-28 text-center max-w-xl mx-auto">
    <p class="text-xs uppercase tracking-[0.2em] text-muted-foreground mb-3"><?php esc_html_e('Coming next', '${td}'); ?></p>
    <h1 class="font-heading text-3xl md:text-4xl font-medium tracking-tight"><?php echo esc_html(get_the_title()); ?></h1>
    <p class="mt-4 text-muted-foreground leading-relaxed"><?php echo esc_html($forgewp_page_desc); ?></p>
    <div class="mt-8 flex flex-wrap justify-center gap-3">
        <a class="inline-flex items-center justify-center rounded-md bg-primary text-primary-foreground px-4 py-2 text-sm font-medium" href="<?php echo esc_url(home_url('/')); ?>"><?php esc_html_e('Home', '${td}'); ?></a>
        <?php if (function_exists('wc_get_page_permalink') && wc_get_page_id('shop') > 0) : ?>
        <a class="inline-flex items-center justify-center rounded-md border border-input bg-background px-4 py-2 text-sm font-medium" href="<?php echo esc_url(wc_get_page_permalink('shop')); ?>"><?php esc_html_e('Shop', '${td}'); ?></a>
        <?php endif; ?>
    </div>
</div>
<?php
get_footer();
`;
}

export function buildBuilderPageCanvasPhp() {
  return `$forgewp_hide_title = function_exists('forgewp_should_hide_page_title')
    ? forgewp_should_hide_page_title(get_the_ID())
    : true;
echo '<main class="forgewp-builder-canvas">';
if (!$forgewp_hide_title) {
    echo '<div class="forgewp-content-width">';
    echo '<h1 class="text-4xl font-bold mb-6">' . get_the_title() . '</h1>';
    echo '</div>';
}
the_content();
echo '</main>';`;
}

export function buildGeneratedPageTemplateContentPhp(staticMarkupFile) {
  return `if (have_posts()) {
  while (have_posts()) {
    the_post();
    if (get_page_template_slug(get_the_ID()) === 'template-forgewp-builder.php') {
${buildBuilderPageCanvasPhp()}
    } else {
      $markup_file = get_template_directory() . '/${staticMarkupFile}';
      if (file_exists($markup_file)) {
        include $markup_file;
      }
    }
  }
}`;
}

export function buildBuilderPagePhp() {
  return `<?php
/**
 * Template Name: ForgeWP Builder
 * Description: High-fidelity layout canvas for ForgeWP Gutenberg blocks.
 *
 * @package forgewp
 */

get_header();

if (have_posts()) {
    while (have_posts()) {
        the_post();
  ${buildBuilderPageCanvasPhp()}
    }
}

get_footer();
`;
}
