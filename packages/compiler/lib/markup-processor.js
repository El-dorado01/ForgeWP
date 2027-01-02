import { markInteractiveLoops } from './interactive-loops.js';
import { processR2NativeMarkers } from './r2-native-markers.js';
import { compileConditionMarkers } from './wordpress-conditions.js';
import { compileMenuMarkers } from './wordpress-menus.js';
import { compilePaginationMarkers } from './wordpress-pagination.js';
/**
 * Process markup: fix nav links, replace ForgeWP dynamic template tags with PHP equivalents, etc.
 *
 * @param {string} html Raw HTML markup
 * @param {string} textDomain Text domain for translations
 * @param {Set<string>|null} richTextKeys Field keys actually declared richText() in an
 *   editable schema — the authoritative source for whether a meta value should be run
 *   through wpautop(). Without this, richness was guessed from the key name (e.g. any
 *   key containing "subtitle"), which wrongly wpautop-wraps a plain text() field once
 *   it has real content, double-nesting <p> tags inside the JSX's own <p> wrapper and
 *   silently dropping its styling (the browser auto-closes the outer <p> at the nested
 *   one). The empty-value/default case bypassed wpautop entirely, so this only ever
 *   surfaced once an editor actually filled in the field.
 * @param {import('./assets/asset-graph.js').AssetGraph|null} assetGraph
 * @returns {string} Transpiled HTML containing PHP tags
 */
export function processMarkup(
  html,
  textDomain = 'theme',
  richTextKeys = null,
  assetGraph = null,
  options = {},
) {
  if (!html) return '';
  // Archive/taxonomy templates: the first unfiltered <WpQueryLoop> (no explicit
  // useMainQuery) loops over WordPress's main query, so /category/x/ lists
  // only x's posts and WordPress paginates it. See mainQueryTemplate below.
  const mainQueryTemplate = options && options.mainQueryTemplate === true;
  let mainQueryLoopUsed = false;
  // Fix nav links — # → <?php echo esc_url( home_url( '/' ) ); ?>
  // We use a placeholder and replace it in the PHP file generation if needed,
  // but for now we'll do it via string replacement in the template files.
  let processed = compileConditionMarkers(markInteractiveLoops(html)).replace(
    /href="#"/g,
    'href="<?php echo esc_url( home_url( \'/\' ) ); ?>"',
  );

  // Map React root link (href="/") to dynamic localized WordPress home URL
  processed = processed.replace(
    /href=(["'])\/\1/g,
    "href=\"<?php echo esc_url( function_exists( 'pll_home_url' ) ? pll_home_url( function_exists( 'pll_current_language' ) ? pll_current_language() : '' ) : home_url( '/' ) ); ?>\"",
  );

  // ── Custom WpImage Primitives ──
  // Runs before the token passes below: a value from WordPress (a photo field, a
  // translated alt, a post title) is still a __FORGEWP_…__ marker here. Once it is a
  // <?php … ?> tag, the `?>` would end the <forgewp-image …> match early and cut the
  // image in half.
  processed = processed
    .replace(/<forgewp-image\s+([^>]*)\/?>/g, (_match, attrsStr) =>
      compileImage(attrsStr, { textDomain, richTextKeys, assetGraph }),
    )
    .replace(/<\/forgewp-image>/g, '');
  processed = compilePlainImageSources(processed);

  // R2: live terms/comments loops, post id/path, comment count (before generic tokens).
  processed = processR2NativeMarkers(processed);

  processed = processed.replace(
    /__FORGEWP_THE_TITLE__/g,
    "<?php echo html_entity_decode( get_the_title(), ENT_QUOTES | ENT_HTML5, 'UTF-8' ); ?>",
  );

  processed = processed.replace(
    /__FORGEWP_THE_CONTENT__/g,
    '<?php the_content(); ?>',
  );

  processed = processed.replace(
    /<forgewp-block-area\b[^>]*>\s*<\/forgewp-block-area>/gi,
    '<?php the_content(); ?>',
  );

  processed = processed.replace(
    /__FORGEWP_THE_PERMALINK__/g,
    '<?php the_permalink(); ?>',
  );

  // Plain text, not the_excerpt(): that prints its own <p>, and a <p> inside
  // the usual <p className="…">{excerpt}</p> closes the styled one early.
  processed = processed.replace(
    /__FORGEWP_THE_EXCERPT__/g,
    "<?php echo esc_html( html_entity_decode( wp_strip_all_tags( get_the_excerpt() ), ENT_QUOTES | ENT_HTML5, 'UTF-8' ) ); ?>",
  );

  processed = processed.replace(
    /__FORGEWP_THE_DATE__/g,
    '<?php echo esc_html( get_the_date() ); ?>',
  );

  processed = processed.replace(
    /__FORGEWP_THE_MODIFIED_DATE__/g,
    '<?php echo esc_html( get_the_modified_date() ); ?>',
  );

  processed = processed.replace(
    /__FORGEWP_THE_AUTHOR__/g,
    '<?php echo esc_html( get_the_author() ); ?>',
  );

  processed = processed.replace(
    /__FORGEWP_THE_POST_THUMBNAIL_URL__/g,
    "<?php echo esc_url( get_the_post_thumbnail_url( null, 'large' ) ); ?>",
  );

  processed = processed.replace(
    /__FORGEWP_THE_CATEGORY_LIST__/g,
    "<?php the_category( ', ' ); ?>",
  );

  processed = processed.replace(
    /__FORGEWP_TAXONOMY_LIST_([a-zA-Z0-9_-]+)__/g,
    "<?php echo html_entity_decode( wp_strip_all_tags( get_the_term_list( get_the_ID(), '$1', '', ', ' ) ), ENT_QUOTES | ENT_HTML5, 'UTF-8' ); ?>",
  );

  processed = processed.replace(
    /__FORGEWP_THE_ARCHIVE_TITLE__/g,
    // "Archives" is all WordPress has for the Posts page, so use that page's own title.
    '<?php if ( is_home() && ! is_front_page() ) { single_post_title(); } else { the_archive_title(); } ?>',
  );

  processed = processed.replace(
    /<forgewp-loop-start\s*\/?>/g,
    '<?php if (have_posts()) : while (have_posts()) : the_post(); ?>',
  );

  processed = processed.replace(/<\/forgewp-loop-start>/g, '');

  processed = processed.replace(
    /<forgewp-loop-end\s*\/?>/g,
    '<?php endwhile; else : echo "<p>No posts found.</p>"; endif; ?>',
  );

  processed = processed.replace(/<\/forgewp-loop-end>/g, '');

  // ── Dynamic WpIcon Custom SVGs ──
  processed = processed.replace(
    /<forgewp-icon-placeholder\s+([^>]*)\/?>/g,
    (match, attrsStr) => {
      const getAttr = (name) => {
        const regex = new RegExp(
          `(?:${name}|${name.toLowerCase()})=(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`,
          'i',
        );
        const m = attrsStr.match(regex);
        return m ? m[1] || m[2] || m[3] || '' : '';
      };

      const nameAttr = getAttr('name');
      const provider = getAttr('provider') || 'lucide';
      const className = getAttr('class') || getAttr('className') || '';

      const fieldMatch = nameAttr.match(
        /__FORGEWP_REPEATER_FIELD_([a-zA-Z0-9_-]+)__/,
      );
      if (fieldMatch) {
        const fieldName = fieldMatch[1];
        return `<?php forgewp_render_theme_icon($row['${fieldName}'], '${className}', '${provider}'); ?>`;
      }

      const metaMatch = nameAttr.match(
        /__(?:FORGEWP|forgewp)_META_([a-zA-Z0-9_-]+)(?:_POST_(front|[0-9]+))?_DEFAULT_(.*?)__/i,
      );
      if (metaMatch) {
        const key = metaMatch[1];
        const postId = metaMatch[2];
        const defaultValEncoded = metaMatch[3];
        const decoded = decodeURIComponent(defaultValEncoded);
        const escapedDecoded = decoded.replace(/'/g, "\\'");
        const cleanDecoded = escapedDecoded.replace(
          /__FORGEWP_I18N_([^_](?:[^_]|_(?!_))*?)__/gi,
          (m, text) => {
            const cleanText = text
              .replace(/&#39;/g, "'")
              .replace(/&quot;/g, '"')
              .replace(/&amp;/g, '&')
              .replace(/'/g, "\\'");
            return `' . __('${cleanText}', '${textDomain}') . '`;
          },
        );
        const phpPostId =
          postId && postId.toLowerCase() === 'front'
            ? 'forgewp_resolve_front_page_id()'
            : postId
              ? postId
              : 'null';
        return `<?php forgewp_render_theme_icon(forgewp_get_meta_value('${key}', '${cleanDecoded}', false, ${phpPostId}), '${className}', '${provider}'); ?>`;
      }

      if (nameAttr.startsWith('<?php') && nameAttr.endsWith('?>')) {
        const phpCode = nameAttr
          .replace(/^<\?php\s*(?:echo\s+)?/, '')
          .replace(/\s*\?>$/, '')
          .trim()
          .replace(/;$/, '');
        return `<?php forgewp_render_theme_icon(${phpCode}, '${className}', '${provider}'); ?>`;
      }

      // The name is known now: write the icon itself into the template.
      if (typeof options?.renderIcon === 'function' && /^[a-z0-9_-]+$/i.test(nameAttr)) {
        const attrs = {};
        for (const [, key, value] of attrsStr.matchAll(/\s((?:aria|data)-[a-z-]+|role|id)="([^"<]*)"/g)) {
          attrs[key] = value;
        }
        const svg = options.renderIcon({ name: nameAttr, provider, className, attrs });
        if (svg) return svg;
      }

      return `<?php forgewp_render_theme_icon('${nameAttr}', '${className}', '${provider}'); ?>`;
    },
  );
  processed = processed.replace(/<\/forgewp-icon-placeholder>/g, '');

  // ── Custom Meta Fields (ACF / metadata support) ──
  processed = processed.replace(
    /__FORGEWP_CUSTOM_FIELD__([a-zA-Z0-9_-]+)__/g,
    "<?php echo esc_html( get_post_meta( get_the_ID(), '$1', true ) ); ?>",
  );

  processed = processed.replace(
    /__FORGEWP_META_([a-zA-Z0-9_-]+)(?:_POST_(front|[0-9]+))?_DEFAULT_(.*?)__/gi,
    (match, key, postId, defaultValEncoded) => {
      const decoded = decodeTokenDefault(defaultValEncoded);
      if (IMPORTED_ASSET_RE.test(decoded)) {
        return `<?php echo esc_url( ${imageUrlExpr({ kind: 'meta', key, postId, fallback: decoded })} ); ?>`;
      }
      const escapedDecoded = decoded.replace(/'/g, "\\'");
      const cleanDecoded = escapedDecoded.replace(
        /__FORGEWP_I18N_([^_](?:[^_]|_(?!_))*?)__/gi,
        (m, text) => {
          const cleanText = text
            .replace(/&#39;/g, "'")
            .replace(/&quot;/g, '"')
            .replace(/&amp;/g, '&')
            .replace(/'/g, "\\'");
          return `' . __('${cleanText}', '${textDomain}') . '`;
        },
      );
      const isRichText =
        (richTextKeys instanceof Set ? richTextKeys.has(key) : false) ||
        decoded.includes('<p>') ||
        decoded.includes('</p>') ||
        decoded.includes('<br');
      const phpPostId =
        postId && postId.toLowerCase() === 'front'
          ? 'forgewp_resolve_front_page_id()'
          : postId
            ? postId
            : 'null';
      return `<?php echo forgewp_get_meta_value( '${key}', '${cleanDecoded}', ${isRichText ? 'true' : 'false'}, ${phpPostId} ); ?>`;
    },
  );

  // ── <WpMenu> → the menu assigned in WordPress ──
  processed = compileMenuMarkers(processed);

  // ── <WpPagination> → previous and next page of the main query ──
  processed = compilePaginationMarkers(processed);

  // ── Dynamic Custom Menus ──
  processed = processed.replace(
    /<forgewp-menu\s+([^>]*)\/?>/g,
    (match, attrsStr) => {
      const getAttr = (name) => {
        const regex = new RegExp(
          `(?:${name}|${name.toLowerCase()})=(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`,
          'i',
        );
        const m = attrsStr.match(regex);
        return m ? m[1] || m[2] || m[3] || '' : '';
      };

      const location = getAttr('location') || 'primary';
      const className = getAttr('class') || getAttr('className') || '';
      const linkClassName =
        getAttr('linkClassName') || getAttr('linkclassname') || '';

      return `<?php
  $lang = function_exists('pll_current_language') ? pll_current_language() : (defined('ICL_LANGUAGE_CODE') ? ICL_LANGUAGE_CODE : '');
  $menu_id = function_exists('forgewp_get_menu_id_for_lang') ? forgewp_get_menu_id_for_lang('${location}', $lang) : null;
  $menu_items = $menu_id ? wp_get_nav_menu_items($menu_id) : array();
  if (!empty($menu_items)) {
      echo '<nav class="${className}">';
      foreach ($menu_items as $item) {
          echo '<a href="' . esc_url($item->url) . '" class="${linkClassName}">' . esc_html($item->title) . '</a>';
      }
      echo '</nav>';
  } else {
      echo '<nav class="${className}"><a href="' . esc_url(home_url('/')) . '" class="${linkClassName}">Home</a></nav>';
  }
  ?>`;
    },
  );
  processed = processed.replace(/<\/forgewp-menu>/g, '');

  // ── WpLanguageSwitcher → pll_the_languages() ──
  processed = processed.replace(
    /<forgewp-language-switcher\s+([^>]*)\/?\>/g,
    (match, attrsStr) => {
      const getAttr = (name) => {
        const regex = new RegExp(
          `(?:${name}|${name.toLowerCase()})=(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`,
          'i',
        );
        const m = attrsStr.match(regex);
        return m ? m[1] || m[2] || m[3] || '' : '';
      };

      const className = getAttr('class') || getAttr('className') || '';
      const linkClass =
        getAttr('linkClassName') || getAttr('linkclassname') || '';
      const showFlags = getAttr('showFlags') === '1';
      const showNames = getAttr('showNames') === '1';
      const showCodes = getAttr('showCodes') !== '0'; // default true

      const flagsPart = showFlags
        ? "echo '<img src=\"' . esc_url($pll_l['flag']) . '\" alt=\"' . esc_attr($pll_l['name']) . '\" />';"
        : '';
      const codesPart = showCodes
        ? "echo esc_html(strtoupper($pll_l['slug']));"
        : '';
      const namesPart = showNames ? "echo ' ' . esc_html($pll_l['name']);" : '';

      return `<?php
if (function_exists('pll_the_languages')) {
    $pll_langs = pll_the_languages(array('raw' => 1));
    if (is_array($pll_langs)) {
        echo '<nav class="${className}">';
        foreach ($pll_langs as $pll_l) {
            $pll_is_current = !empty($pll_l['current_lang']);
            $pll_link_class = trim('${linkClass}' . ($pll_is_current ? ' active' : ''));
            echo '<a href="' . esc_url($pll_l['url']) . '" class="' . esc_attr($pll_link_class) . '" hreflang="' . esc_attr($pll_l['slug']) . '" lang="' . esc_attr($pll_l['slug']) . '">';
            ${flagsPart}
            ${codesPart}
            ${namesPart}
            echo '</a>';
        }
        echo '</nav>';
    }
} else {
    // Fallback: plain home link when no multilingual plugin is active
    echo '<nav class="${className}"><a href="' . esc_url(home_url('/')) . '" class="${linkClass}">${showCodes ? 'DE' : ''}</a></nav>';
} ?>`;
    },
  );
  processed = processed.replace(/<\/forgewp-language-switcher>/g, '');

  // ── useWpI18n strings → esc_html__() ──
  // Matches __FORGEWP_I18N_<text>__ and emits <?php echo esc_html__('text', 'textdomain'); ?>
  // The regex allows spaces and most characters inside the token; double-underscore terminates.
  // esc_html__ also escapes quotes, so the output is safe in text and in attributes.
  processed = processed.replace(
    /__FORGEWP_I18N_([^_](?:[^_]|_(?!_))*?)__/g,
    (match, text) => {
      // Decode any HTML entities React may have encoded, then escape for a
      // single-quoted PHP string (backslashes first, then quotes).
      const clean = text
        .replace(/&#x27;|&#39;/gi, "'")
        .replace(/&quot;/g, '"')
        .replace(/&amp;/g, '&')
        .replace(/\\/g, '\\\\')
        .replace(/'/g, "\\'");
      return `<?php echo esc_html__('${clean}', '${textDomain}'); ?>`;
    },
  );

  // ── WordPress Shortcodes Support ──
  processed = processed.replace(
    /<forgewp-shortcode\s+[^>]*code="([^"]+)"\s*\/?>/g,
    (match, code) => {
      const decodedCode = code
        .replace(/&quot;/g, '"')
        .replace(/&#39;/g, "'")
        .replace(/&#x27;/g, "'")
        .replace(/&amp;/g, '&');
      const escapedCode = decodedCode.replace(/'/g, "\\'");
      return `<?php echo do_shortcode('${escapedCode}'); ?>`;
    },
  );
  processed = processed.replace(/<\/forgewp-shortcode>/g, '');

  // ── WordPress Bounded Block Areas Support ──
  processed = processed.replace(
    /<forgewp-block-area\s+[^>]*name="([^"]+)"\s*\/?>/g,
    '<?php the_content(); ?>',
  );
  processed = processed.replace(/<\/forgewp-block-area>/g, '');

  // ── Custom WP_Query Loop Blocks ──
  processed = processed.replace(
    /<forgewp-query-loop-start\s+([^>]*)\/?>/g,
    (match, attrsStr) => {
      const getAttr = (name) => {
        const regex = new RegExp(
          `(?:${name}|${name.toLowerCase()})=(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`,
          'i',
        );
        const m = attrsStr.match(regex);
        return m ? m[1] || m[2] || m[3] || '' : '';
      };

      const postType =
        getAttr('postType') ||
        getAttr('posttype') ||
        getAttr('data-post-type') ||
        'post';
      const postsPerPage =
        getAttr('postsPerPage') ||
        getAttr('postsperpage') ||
        getAttr('data-posts-per-page') ||
        '10';
      const categoryName =
        getAttr('categoryName') || getAttr('categoryname') || '';
      const postId = getAttr('postId') || getAttr('postid') || '';
      const orderby = getAttr('orderby') || '';
      const order = getAttr('order') || '';
      const metaKey = getAttr('metaKey') || getAttr('metakey') || '';
      const metaValue = getAttr('metaValue') || getAttr('metavalue') || '';
      const metaCompare =
        getAttr('metaCompare') || getAttr('metacompare') || '=';
      const taxTaxonomy =
        getAttr('taxTaxonomy') || getAttr('taxtaxonomy') || '';
      const taxTerms = getAttr('taxTerms') || getAttr('taxterms') || '';
      const postIn = getAttr('postIn') || getAttr('postin') || '';
      // Set by markInteractiveLoops(): the browser needs this loop's posts too.
      const loopKey = getAttr('livekey');
      const loopStart = loopKey
        ? `\n  if (function_exists('forgewp_loop_start')) forgewp_loop_start('${loopKey}');`
        : '';
      const loopPost = loopKey
        ? `\n  if (function_exists('forgewp_loop_post')) forgewp_loop_post('${loopKey}', array(${getAttr('livefields')
            .split(',')
            .filter(Boolean)
            .map((field) => `'${field}'`)
            .join(', ')}), ${getAttr('livecontent') === 'true'});`
        : '';
      const mainQueryAttr = (getAttr('mainquery') || '').toLowerCase();

      const hasFilters =
        categoryName !== '' ||
        postId !== '' ||
        metaKey !== '' ||
        taxTaxonomy !== '' ||
        postIn !== '';
      const useMainQuery =
        mainQueryAttr === 'true' ||
        (mainQueryAttr === '' &&
          mainQueryTemplate &&
          !mainQueryLoopUsed &&
          !hasFilters);
      if (useMainQuery) {
        mainQueryLoopUsed = true;
        // WordPress already ran the right query for this request (category,
        // tag, author, date, search, post type archive). postsPerPage is the
        // Settings > Reading "Blog pages show at most" value here.
        return `<?php${loopStart}
  if (have_posts()) : while (have_posts()) : the_post();${loopPost}
  ?>`;
      }

      if (postIn !== '') {
        return `<?php${loopStart}
  $related_val = get_post_meta( get_the_ID(), '${postIn}', true );
  $ids_arr = array_filter( array_map( 'intval', explode( ',', $related_val ) ) );
  $query_args = array(
      'post_type' => '${postType}',
      'posts_per_page' => ${postsPerPage},
      'post__in' => !empty($ids_arr) ? $ids_arr : array(-1),
      'orderby' => 'post__in',
  );
  if (function_exists('pll_current_language')) {
      $query_args['lang'] = pll_current_language();
  }
  $custom_query = new WP_Query($query_args);
  if ($custom_query->have_posts()) : while ($custom_query->have_posts()) : $custom_query->the_post();${loopPost}
  ?>`;
      }

      let phpArgs = `      'post_type' => '${postType}',\n      'posts_per_page' => ${postsPerPage},`;

      if (orderby !== '') {
        phpArgs += `\n      'orderby' => '${orderby}',`;
      }
      if (order !== '') {
        phpArgs += `\n      'order' => '${order}',`;
      }
      if (categoryName !== '') {
        phpArgs += `\n      'category_name' => '${categoryName}',`;
      }
      if (/^\d+$/.test(postId)) {
        phpArgs += `\n      'p' => ${postId},`;
      }

      if (metaKey !== '') {
        let valExpr = `'${metaValue}'`;
        if (metaValue === 'CURRENT_POST_ID') {
          valExpr = 'get_the_ID()';
        } else if (metaValue === ',CURRENT_POST_ID,') {
          valExpr = "',' . get_the_ID() . ','";
        }

        phpArgs += `\n      'meta_query' => array(
          array(
              'key' => '${metaKey}',
              'value' => ${valExpr},
              'compare' => '${metaCompare}'
          )
      ),`;
      }

      if (taxTaxonomy !== '') {
        phpArgs += `\n      'tax_query' => array(
          array(
              'taxonomy' => '${taxTaxonomy}',
              'field' => 'slug',
              'terms' => '${taxTerms}'
          )
      ),`;
      }

      return `<?php${loopStart}
  $query_args = array(
${phpArgs}
  );
  if (function_exists('pll_current_language')) {
      $query_args['lang'] = pll_current_language();
  }
  $custom_query = new WP_Query($query_args);
  if ($custom_query->have_posts()) : while ($custom_query->have_posts()) : $custom_query->the_post();${loopPost}
  ?>`;
    },
  );
  processed = processed.replace(/<\/forgewp-query-loop-start>/g, '');
  processed = processed.replace(
    /<forgewp-query-loop-end\s*\/?>/g,
    '<?php\n  endwhile;\n  wp_reset_postdata();\n  endif;\n  ?>',
  );
  processed = processed.replace(/<\/forgewp-query-loop-end>/g, '');


  // ── Static Media Assets (video, audio, images, downloads, preload links) ──
  const MEDIA_EXTS =
    /\.(png|jpe?g|webp|svg|gif|avif|mp4|webm|ogg|mp3|wav|woff2?|ttf|eot|pdf)$/i;
  processed = processed.replace(
    /<(video|audio|source|img|link|a)\b([^>]*)\/?>/gi,
    (tagMatch, tagName, attrsStr) => {
      let updatedAttrs = attrsStr;
      if (tagName.toLowerCase() === 'img') {
        const srcMatch = attrsStr.match(/\bsrc=(?:"([^"]*)"|'([^']*)')/i);
        const src = srcMatch ? srcMatch[1] || srcMatch[2] : '';
        const responsiveAttrs = getResponsiveImageAttributes(
          src,
          assetGraph,
          attrsStr,
        );
        if (responsiveAttrs.length > 0) {
          updatedAttrs += ` ${responsiveAttrs.join(' ')}`;
          const fallback = getResponsiveFallbackSrc(src, assetGraph);
          if (fallback && srcMatch) {
            updatedAttrs = updatedAttrs.replace(srcMatch[0], `src="${fallback}"`);
          }
        }
      }
      updatedAttrs = updatedAttrs.replace(
        /\b(src|poster|href)=(?:"([^"]*)"|'([^']*)')/gi,
        (attrMatch, attrName, doubleVal, singleVal) => {
          const val = doubleVal !== undefined ? doubleVal : singleVal;
          const isThemeAssetAnchor =
            tagName.toLowerCase() !== 'a' ||
            /^(?:\/|\.\/|@\/)?assets\//.test(val);
          if (
            !val ||
            !isThemeAssetAnchor ||
            /^https?:\/\//i.test(val) ||
            /^\/\//.test(val) ||
            /^data:/i.test(val) ||
            /^blob:/i.test(val) ||
            /<\?php/i.test(val) ||
            !MEDIA_EXTS.test(val.split('?')[0])
          ) {
            return attrMatch;
          }
          const cleanPath = val.replace(/^(\/|\.\/|@\/)+/, '');
          return `${attrName}="<?php echo esc_url( get_theme_file_uri( '${cleanPath}' ) ); ?>"`;
        },
      );
      return `<${tagName}${updatedAttrs}>`;
    },
  );

  // ── Declarative WpRepeater Loops ──
  processed = processed.replace(
    /<forgewp-repeater-start\s+name="([^"]+)"\s+subfields="([^"]+)"\s*\/?>/g,
    (match, name, subfields) => {
      const subfieldsArrayStr = subfields
        .split(',')
        .map((f) => `'${f.trim()}'`)
        .join(', ');

      return `<?php
  $repeater_key = '${name}';
  $sub_fields = array(${subfieldsArrayStr});
  $repeater_rows = forgewp_get_repeater_field($repeater_key, $sub_fields);
  if (empty($repeater_rows)) {
      $repeater_rows = array(array());
  }
  foreach ($repeater_rows as $row) {
  ?>`;
    },
  );
  processed = processed.replace(/<\/forgewp-repeater-start>/g, '');

  processed = processed.replace(/<forgewp-repeater-end\s*\/?>/g, '');
  processed = processed.replace(/<\/forgewp-repeater-end>/g, '<?php } ?>');

  // ── Authentication & Capability Gates ──
  const buildCapabilityCheckPhp = (allowedRaw) => {
    const caps = String(allowedRaw || '')
      .split(',')
      .map((c) => c.trim())
      .filter(Boolean)
      .map((c) => c.replace(/\\/g, '\\\\').replace(/'/g, "\\'"));
    if (caps.length <= 1) {
      return `current_user_can( '${caps[0] || ''}' )`;
    }
    return caps.map((cap) => `current_user_can( '${cap}' )`).join(' || ');
  };

  processed = processed.replace(
    /<forgewp-auth-gate-start\s*\/?>/g,
    '<?php if ( is_user_logged_in() ) : ?>',
  );
  processed = processed.replace(/<\/forgewp-auth-gate-start>/g, '');

  processed = processed.replace(
    /<forgewp-auth-gate-(?:fallback|else)\s*\/?>/g,
    '<?php else : ?>',
  );
  processed = processed.replace(/<\/forgewp-auth-gate-(?:fallback|else)>/g, '');

  processed = processed.replace(
    /<forgewp-auth-gate-end\s*\/?>/g,
    '<?php endif; ?>',
  );
  processed = processed.replace(/<\/forgewp-auth-gate-end>/g, '');

  processed = processed.replace(
    /<forgewp-capability-gate-start\s+[^>]*allowed="([^"]+)"\s*\/?>/g,
    (_match, allowed) => `<?php if ( ${buildCapabilityCheckPhp(allowed)} ) : ?>`,
  );
  processed = processed.replace(/<\/forgewp-capability-gate-start>/g, '');

  processed = processed.replace(
    /<forgewp-capability-gate-(?:fallback|else)\s*\/?>/g,
    '<?php else : ?>',
  );
  processed = processed.replace(/<\/forgewp-capability-gate-(?:fallback|else)>/g, '');

  processed = processed.replace(
    /<forgewp-capability-gate-end\s*\/?>/g,
    '<?php endif; ?>',
  );
  processed = processed.replace(/<\/forgewp-capability-gate-end>/g, '');

  processed = processed.replace(
    /__FORGEWP_REPEATER_FIELD_([a-zA-Z0-9_-]+)__/g,
    (match, fieldName) => `<?php echo esc_html($row['${fieldName}']); ?>`,
  );

  // ── Page Links Support ──
  processed = processed.replace(
    /__FORGEWP_PAGELINK_([a-zA-Z0-9_-]+)_DEFAULT_(.*?)__/g,
    (match, name, defaultVal) => {
      const decoded = decodeURIComponent(defaultVal).replace(/\\/g, '\\\\').replace(/'/g, "\\'");
      return `<?php
      $__fwp_id = forgewp_resolve_route_page_id('${name}');
      $__fwp_fallback = '${decoded}';
      if (!$__fwp_id && $__fwp_fallback === '/') {
          $__fwp_fallback = function_exists( 'pll_home_url' ) ? pll_home_url( function_exists( 'pll_current_language' ) ? pll_current_language() : '' ) : home_url( '/' );
      } elseif (!$__fwp_id && $__fwp_fallback !== '' && $__fwp_fallback[0] === '/' && strpos($__fwp_fallback, '//') !== 0) {
          $__fwp_fallback = home_url($__fwp_fallback);
      }
      echo esc_url($__fwp_id ? get_permalink($__fwp_id) : $__fwp_fallback);
      ?>`;
    },
  );
  processed = processed.replace(
    /__FORGEWP_PAGELINK_([a-zA-Z0-9_-]+)__/g,
    (match, name) => {
      return `<?php
      $__fwp_id = forgewp_resolve_route_page_id('${name}');
      echo esc_url($__fwp_id ? get_permalink($__fwp_id) : '');
      ?>`;
    },
  );
  processed = processed.replace(
    /__FORGEWP_ROUTELINK:([~a-zA-Z0-9_-]+):([^:_"'\s<>]*):([^:_"'\s<>]*):([^:_"'\s<>]*)__/g,
    (match, routeSlug, encFallback, encQuery, encHash) => {
      const slug =
        routeSlug === '~home'
          ? '__home__'
          : routeSlug === '~unknown'
            ? ''
            : routeSlug.startsWith('~archive-')
              ? `__archive__:${routeSlug.slice('~archive-'.length)}`
              : routeSlug;
      const fallback = decodeURIComponent(encFallback || '/');
      const query = decodeURIComponent(encQuery || '');
      const hash = decodeURIComponent(encHash || '');
      const escPhp = (s) => s.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
      return `<?php echo esc_url( forgewp_resolve_route_url('${escPhp(slug)}', '${escPhp(fallback)}', '${escPhp(query)}', '${escPhp(hash)}') ); ?>`;
    },
  );

  // ── Auto-hide social media container if no social links exist ──
  let searchIndex = 0;
  while (true) {
    const matchStart = processed.indexOf(
      'data-forgewp-hide-empty-socials',
      searchIndex,
    );
    if (matchStart === -1) {
      break;
    }
    const divStart = processed.lastIndexOf('<div', matchStart);
    if (divStart === -1) {
      searchIndex = matchStart + 31;
      continue;
    }
    const openTagEnd = processed.indexOf('>', matchStart);
    if (openTagEnd === -1) {
      searchIndex = matchStart + 31;
      continue;
    }
    const contentStartIndex = openTagEnd + 1;
    const matchEnd = findMatchingClosingDiv(processed, contentStartIndex);
    if (matchEnd !== -1) {
      const fullBlock = processed.substring(divStart, matchEnd);
      const optionMatches = Array.from(
        fullBlock.matchAll(
          /__FORGEWP_OPTION_(social_[a-zA-Z0-9_-]+?)(?:_DEFAULT_(.*?))?__/g,
        ),
      );
      const optionMap = new Map();
      for (const m of optionMatches) {
        const name = m[1];
        const defaultVal = m[2] ? decodeURIComponent(m[2]) : '';
        optionMap.set(name, defaultVal);
      }
      const cleanBlock = fullBlock
        .replace(/\s*data-forgewp-hide-empty-socials="[^"]*"/gi, '')
        .replace(/\s*data-forgewp-hide-empty-socials/gi, '');
      let replacement = cleanBlock;
      if (optionMap.size > 0) {
        const conditions = Array.from(optionMap.entries())
          .map(
            ([name, defaultVal]) =>
              `! empty( get_option( '${name}', '${defaultVal.replace(/'/g, "\\'")}' ) )`,
          )
          .join(' || ');
        replacement = `<?php if ( ${conditions} ) : ?>${cleanBlock}<?php endif; ?>`;
      }
      processed =
        processed.substring(0, divStart) +
        replacement +
        processed.substring(matchEnd);
      searchIndex = divStart + replacement.length;
    } else {
      searchIndex = matchStart + 31;
    }
  }

  // ── Auto-hide empty social links / options ──
  // If an <a> tag has href="__FORGEWP_OPTION_social_xxx__" and the option is empty, wrap it in a PHP conditional block.
  processed = processed.replace(
    /<a\b([^>]*?href=["']__FORGEWP_OPTION_((?:(?!_DEFAULT_)[a-zA-Z0-9_-])+)__["'][^>]*?)>([\s\S]*?)<\/a>/gi,
    (match, attributes, name, content) => {
      if (name.startsWith('social_')) {
        const cleanAttrs = attributes.replace(
          `__FORGEWP_OPTION_${name}__`,
          `<?php echo esc_url( get_option( '${name}' ) ); ?>`,
        );
        return `<?php if ( ! empty( get_option( '${name}' ) ) ) : ?><a${cleanAttrs}>${content}</a><?php endif; ?>`;
      }
      return match;
    },
  );

  processed = processed.replace(
    /<a\b([^>]*?href=["']__FORGEWP_OPTION_([a-zA-Z0-9_-]+)_DEFAULT_(.*?)__["'][^>]*?)>([\s\S]*?)<\/a>/gi,
    (match, attributes, name, defaultVal, content) => {
      if (name.startsWith('social_')) {
        const decoded = decodeURIComponent(defaultVal);
        const cleanAttrs = attributes.replace(
          `__FORGEWP_OPTION_${name}_DEFAULT_${defaultVal}__`,
          `<?php echo esc_url( get_option( '${name}', '${decoded.replace(/'/g, "\\'")}' ) ); ?>`,
        );
        return `<?php if ( ! empty( get_option( '${name}', '${decoded.replace(/'/g, "\\'")}' ) ) ) : ?><a${cleanAttrs}>${content}</a><?php endif; ?>`;
      }
      return match;
    },
  );

  // ── Options & Customizer Theme Mods Support ──
  processed = processed.replace(
    /__FORGEWP_OPTION_([a-zA-Z0-9_-]+)_DEFAULT_(.*?)__/g,
    (match, name, defaultVal) => {
      const decoded = decodeURIComponent(defaultVal);
      if (name === 'blogname') {
        return `<?php echo esc_html( get_bloginfo( 'name' ) ); ?>`;
      }
      if (name === 'blogdescription') {
        return `<?php echo esc_html( get_bloginfo( 'description' ) ); ?>`;
      }
      // Resolve any nested __FORGEWP_I18N_text__ tokens inside the default value
      const cleanDecoded = decoded
        .replace(/'/g, "\\'") // escape single quotes first
        .replace(/__FORGEWP_I18N_([^_](?:[^_]|_(?!_))*?)__/gi, (m, text) => {
          const cleanText = text
            .replace(/&#39;/g, "'")
            .replace(/&quot;/g, '"')
            .replace(/&amp;/g, '&')
            .replace(/'/g, "\\'");
          return `' . __('${cleanText}', '${textDomain}') . '`;
        });
      return `<?php echo esc_html( get_option( '${name}', '${cleanDecoded}' ) ); ?>`;
    },
  );
  processed = processed.replace(
    /__FORGEWP_OPTION_((?:(?!_DEFAULT_)[a-zA-Z0-9_-])+)__/g,
    (match, name) => {
      if (name === 'blogname') {
        return `<?php echo esc_html( get_bloginfo( 'name' ) ); ?>`;
      }
      if (name === 'blogdescription') {
        return `<?php echo esc_html( get_bloginfo( 'description' ) ); ?>`;
      }
      return `<?php echo esc_html( get_option( '${name}' ) ); ?>`;
    },
  );

  processed = processed.replace(
    /__FORGEWP_THEME_MOD_([a-zA-Z0-9_-]+)_DEFAULT_(.*?)__/g,
    (match, name, defaultVal) => {
      const decoded = decodeURIComponent(defaultVal);
      return `<?php echo esc_html( get_theme_mod( '${name}', '${decoded.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}' ) ); ?>`;
    },
  );
  processed = processed.replace(
    /__FORGEWP_THEME_MOD_((?:(?!_DEFAULT_)[a-zA-Z0-9_-])+)__/g,
    "<?php echo esc_html( get_theme_mod( '$1' ) ); ?>",
  );

  processed = processed.replace(
    /__FORGEWP_THEME_URI__/g,
    '<?php echo esc_url( get_template_directory_uri() ); ?>',
  );
  processed = processed.replace(
    /__FORGEWP_HOME_URL__/g,
    "<?php echo esc_url( home_url( '/' ) ); ?>",
  );

  // ── WooCommerce Product Loop Blocks ──
  processed = processed.replace(
    /<forgewp-product-loop-start\s+([^>]*)\/?>/g,
    (match, attrsStr) => {
      const getAttr = (name) => {
        const regex = new RegExp(
          `(?:${name}|${name.toLowerCase()})=(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`,
          'i',
        );
        const m = attrsStr.match(regex);
        return m ? m[1] || m[2] || m[3] || '' : '';
      };

      const category = getAttr('category') || '';
      const limit = getAttr('limit') || '10';
      const orderBy = getAttr('orderBy') || getAttr('orderby') || 'date';
      const order = getAttr('order') || 'desc';
      const status = getAttr('status') || 'publish';

      let catQuery = '';
      if (category !== '') {
        catQuery = `\n      'category' => array('${category}'),`;
      }

      return `<?php
  $query_args = array(
      'limit' => ${limit},
      'orderby' => '${orderBy}',
      'order' => '${order}',
      'status' => '${status}',${catQuery}
  );
  $products = wc_get_products($query_args);
  foreach ($products as $product) {
      global $product;
      setup_postdata(get_the_ID());
  ?>`;
    },
  );
  processed = processed.replace(/<\/forgewp-product-loop-start>/g, '');
  processed = processed.replace(
    /<forgewp-product-loop-end\s*\/?>/g,
    '<?php\n  }\n  wp_reset_postdata();\n  ?>',
  );
  processed = processed.replace(/<\/forgewp-product-loop-end>/g, '');

  // ── WooCommerce Dynamic Hook Replacements ──
  processed = processed.replace(
    /__FORGEWP_PRODUCT_PRICE__/g,
    '<?php global $product; echo wp_kses_post( $product->get_price_html() ); ?>',
  );
  processed = processed.replace(
    /__FORGEWP_PRODUCT_SKU__/g,
    '<?php global $product; echo esc_html( $product->get_sku() ); ?>',
  );
  processed = processed.replace(
    /__FORGEWP_PRODUCT_RATING__/g,
    '<?php global $product; echo wp_kses_post( wc_get_rating_html( $product->get_average_rating() ) ); ?>',
  );

  // ── Translate Compile-Time encodeURIComponent Wrapper to rawurlencode in PHP ──
  processed = processed.replace(
    /__FORGEWP_URLENCODE_START__(.*?)__FORGEWP_URLENCODE_END__/gs,
    (match, content) => {
      const tokens = [];
      let lastIndex = 0;
      const phpRegex = /<\?php\s+(?:echo\s+)?(.*?);\s*\?>/g;
      let m;
      while ((m = phpRegex.exec(content)) !== null) {
        if (m.index > lastIndex) {
          const staticText = content.substring(lastIndex, m.index);
          tokens.push(JSON.stringify(staticText));
        }
        tokens.push(`(${m[1]})`);
        lastIndex = phpRegex.lastIndex;
      }
      if (lastIndex < content.length) {
        const staticText = content.substring(lastIndex);
        tokens.push(JSON.stringify(staticText));
      }
      const phpExpr = tokens.join(' . ');
      return `<?php echo rawurlencode(${phpExpr}); ?>`;
    },
  );

  // ── Server-Render Client-Owned <WpFormFields> from Saved WordPress Definitions ──
  processed = compileServerRenderedFormFields(processed);

  // ── Island props: keep PHP output inside JSON strings valid JSON ──
  processed = jsonEscapePhpInIslandProps(processed);

  return processed;
}

const ISLAND_PROPS_ATTRS = ['data-forgewp-props="', 'data-forgewp-auto-island-props="'];

/**
 * An island's props travel as HTML-escaped JSON in an attribute, and the
 * hydrator reads them with JSON.parse. A hook value that became PHP above
 * (an option, a meta field, a page link...) can sit inside one of those JSON
 * strings. Its output is HTML-escaped for page text, not for JSON, so a quote,
 * a backslash or a newline in the value (wpautop adds newlines to rich text)
 * would break JSON.parse and the island would hydrate with no props.
 *
 * For each PHP span that sits inside a JSON string of such an attribute,
 * buffer its output and print it again as JSON string content, escaped for
 * the attribute. The HTML escaping is undone first so the island gets the
 * same raw value it would read from the hydration data. PHP that is the
 * whole attribute value (blocks print `esc_attr( json_encode( ... ) )`) is
 * outside any JSON string and is left alone.
 *
 * @param {string} html
 * @returns {string}
 */
export function jsonEscapePhpInIslandProps(html) {
  if (!html || !html.includes('<?php')) return html;
  let result = '';
  let cursor = 0;
  while (true) {
    let start = -1;
    let attr = '';
    for (const candidate of ISLAND_PROPS_ATTRS) {
      const idx = html.indexOf(candidate, cursor);
      if (idx !== -1 && (start === -1 || idx < start)) {
        start = idx;
        attr = candidate;
      }
    }
    if (start === -1) {
      result += html.slice(cursor);
      return result;
    }
    const valueStart = start + attr.length;
    result += html.slice(cursor, valueStart);

    let i = valueStart;
    let inString = false;
    let value = '';
    while (i < html.length) {
      if (html.startsWith('<?php', i)) {
        const close = html.indexOf('?>', i);
        if (close === -1) {
          value += html.slice(i);
          i = html.length;
          break;
        }
        const span = html.slice(i, close + 2);
        value += inString
          ? `<?php ob_start(); ?>${span}<?php echo esc_attr( substr( wp_json_encode( wp_specialchars_decode( (string) ob_get_clean(), ENT_QUOTES ) ), 1, -1 ) ); ?>`
          : span;
        i = close + 2;
        continue;
      }
      if (html[i] === '"') break; // end of the attribute value
      if (html.startsWith('&quot;', i)) {
        // A backslash before the quote means it's escaped inside a JSON string.
        if (!(inString && html[i - 1] === '\\')) inString = !inString;
        value += '&quot;';
        i += 6;
        continue;
      }
      value += html[i];
      i += 1;
    }
    result += value;
    cursor = i;
  }
}

const IMPORTED_ASSET_RE = /^__FORGEWP_ASSET__[a-zA-Z0-9_\-./]+$/;

const phpString = (value) => `'${String(value).replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;

/** The default value carried by a hook's marker, without the export's encodeURIComponent() wrapper. */
function decodeTokenDefault(encoded) {
  return decodeURIComponent(encoded || '').replace(
    /^__FORGEWP_URLENCODE_START__([\s\S]*)__FORGEWP_URLENCODE_END__$/,
    '$1',
  );
}

/**
 * The image behind a default value: a path, a URL, an attachment ID, or an image object
 * that the hook turned into JSON.
 * @returns {{ src: string, alt?: string, width?: number, height?: number }|null}
 */
function parseImageDefault(value) {
  if (!value || /^(?:null|undefined|false|0|\{\}|\[\])$/.test(value)) return null;
  if (value.startsWith('{')) {
    try {
      // React wrote the marker into an attribute, where quotes are entities.
      const image = JSON.parse(
        value.replace(/&quot;/g, '"').replace(/&#x27;|&#39;/gi, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&'),
      );
      const src = image.url || image.src || image.id;
      return src ? { ...image, src: String(src) } : null;
    } catch {
      return null;
    }
  }
  return { src: value };
}

/**
 * Reads an image source that is a single marker, so its value is only known in WordPress.
 * @param {string} src
 * @returns {{ kind: string, key: string, postId?: string, fallback?: string }|null}
 */
function parseImageToken(src) {
  let m = src.match(/^__FORGEWP_META_([a-zA-Z0-9_-]+?)(?:_POST_(front|[0-9]+))?_DEFAULT_(.*)__$/i);
  if (m) return { kind: 'meta', key: m[1], postId: m[2], fallback: decodeTokenDefault(m[3].replace(/&#x27;|&#39;/gi, "'")) };
  m = src.match(/^__FORGEWP_CUSTOM_FIELD__([a-zA-Z0-9_-]+)__$/);
  if (m) return { kind: 'field', key: m[1] };
  m = src.match(/^__FORGEWP_REPEATER_FIELD_([a-zA-Z0-9_-]+)__$/);
  if (m) return { kind: 'row', key: m[1] };
  m = src.match(/^__FORGEWP_(OPTION|THEME_MOD)_([a-zA-Z0-9_-]+?)(?:_DEFAULT_(.*))?__$/);
  if (m) return { kind: m[1] === 'OPTION' ? 'option' : 'themeMod', key: m[2], fallback: decodeTokenDefault(m[3]?.replace(/&#x27;|&#39;/gi, "'")) };
  return null;
}

/** PHP for the stored value of an image marker: an attachment ID, a URL, or empty. */
function imageValueExpr({ kind, key, postId }) {
  switch (kind) {
    case 'meta': {
      const post = !postId ? '' : postId.toLowerCase() === 'front' ? ', forgewp_resolve_front_page_id()' : `, ${postId}`;
      return `forgewp_get_image_value( '${key}'${post} )`;
    }
    case 'row':
      return `isset( $row['${key}'] ) ? $row['${key}'] : ''`;
    case 'option':
      return `get_option( '${key}' )`;
    case 'themeMod':
      return `get_theme_mod( '${key}' )`;
    default:
      return `get_post_meta( get_the_ID(), '${key}', true )`;
  }
}

/** PHP for the URL of an image marker, or of its default while WordPress has no value. */
function imageUrlExpr(token) {
  const fallback = parseImageDefault(token.fallback)?.src;
  const value = `forgewp_resolve_image_source( ${imageValueExpr(token)} )`;
  if (!fallback) return value;
  // The shape createImportedAssetReplacer() knows, for an image imported from src/assets.
  const fallbackExpr = IMPORTED_ASSET_RE.test(fallback)
    ? `get_theme_file_uri( '${fallback}' )`
    : `forgewp_resolve_image_source( ${phpString(fallback)} )`;
  return `${value} ?: ${fallbackExpr}`;
}

/** `<img src={useWpMeta('photo', …)}>`: the attachment's URL, or the packaged default. */
function compilePlainImageSources(html) {
  return html.replace(/<img\b[^>]*>/gi, (tag) =>
    tag.replace(/\ssrc="(__FORGEWP_[^"]*)"/, (attr, src) => {
      const token = parseImageToken(src);
      return token ? ` src="<?php echo esc_url( ${imageUrlExpr(token)} ); ?>"` : attr;
    }),
  );
}

/** A PHP expression for attribute text that may hold any hook marker. */
function attributePhpExpr(value, options) {
  if (!hasDynamicMarker(value)) return i18nPhpExpr(value, options.textDomain);
  const parts = [];
  const compiled = processMarkup(value, options.textDomain, options.richTextKeys);
  for (const part of compiled.split(/(<\?php[\s\S]*?\?>)/)) {
    if (!part) continue;
    const php = part.match(/^<\?php\s+echo\s+([\s\S]*?);?\s*\?>$/);
    if (php) parts.push(`( ${php[1]} )`);
    else if (!part.startsWith('<?php')) parts.push(i18nPhpExpr(part, options.textDomain));
  }
  return parts.join(' . ') || "''";
}

const hasDynamicMarker = (value) => /__FORGEWP_(?!I18N_)/.test(value);

/** Compiles the attributes of one <forgewp-image> (what <WpImage> renders during export). */
function compileImage(attrsStr, options) {
  const getAttr = (name) => {
    const regex = new RegExp(`data-${name}=(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`);
    const m = attrsStr.match(regex);
    return m ? m[1] || m[2] || m[3] || '' : '';
  };
  const priority = getAttr('priority') === 'true';
  return renderImage(
    {
      id: getAttr('id'),
      field: getAttr('field'),
      src: getAttr('src'),
      size: getAttr('size') || 'full',
      className: getAttr('class-name') || getAttr('class'),
      alt: getAttr('alt'),
      width: getAttr('width'),
      height: getAttr('height'),
      priority,
      loading: getAttr('loading') || (priority ? 'eager' : 'lazy'),
      decoding: getAttr('decoding') || 'async',
      sizes: getAttr('sizes'),
      extra: extraImageAttrs(attrsStr),
    },
    options,
  );
}

/** Attributes that <WpImage> passes on to the image as they are, such as style, title or data-*. */
function extraImageAttrs(attrsStr) {
  const own = /^(?:class|data-(?:src|id|field|size|class-name|alt|width|height|priority|loading|decoding|sizes|placeholder|blur-data-url|optimize))$/;
  return [...attrsStr.matchAll(/([a-zA-Z_:][\w:.-]*)="([^"]*)"/g)]
    .filter(([, name]) => !own.test(name))
    .map(([, name, value]) => ({ name, value }));
}

function renderImage(image, options) {
  const { id, field, src, size, className, alt, width, height, priority, loading, decoding, sizes, extra = [] } = image;
  const { textDomain, assetGraph } = options;

  // PHP attribute array for wp_get_attachment_image
  const phpAttrs = [];
  if (className) phpAttrs.push(`'class' => ${hasDynamicMarker(className) ? attributePhpExpr(className, options) : `'${className.replace(/'/g, "\\'")}'`}`);
  if (alt) phpAttrs.push(`'alt' => ${attributePhpExpr(alt, options)}`);
  if (sizes) phpAttrs.push(`'sizes' => '${sizes.replace(/'/g, "\\'")}'`);
  if (priority) {
    phpAttrs.push(`'fetchpriority' => 'high'`);
    phpAttrs.push(`'loading' => 'eager'`);
  } else {
    if (loading) phpAttrs.push(`'loading' => '${loading}'`);
    if (decoding) phpAttrs.push(`'decoding' => '${decoding}'`);
  }
  for (const { name, value } of extra) phpAttrs.push(`'${name}' => ${attributePhpExpr(value, options)}`);
  const attachment = (idExpr) =>
    `wp_get_attachment_image( ${idExpr}, '${size}', false, array( ${phpAttrs.join(', ')} ) )`;

  // HTML attributes for <img> tags
  const htmlAttrs = [];
  if (className) htmlAttrs.push(`class="${className}"`);
  // An image without any alt attribute is read out by its file name.
  htmlAttrs.push(
    `alt="${hasDynamicMarker(alt) ? `<?php echo esc_attr( ${attributePhpExpr(alt, options)} ); ?>` : alt}"`,
  );
  if (width) htmlAttrs.push(`width="${width}"`);
  if (height) htmlAttrs.push(`height="${height}"`);
  if (priority) {
    htmlAttrs.push(`fetchpriority="high"`);
    htmlAttrs.push(`loading="eager"`);
  } else {
    if (loading) htmlAttrs.push(`loading="${loading}"`);
    if (decoding) htmlAttrs.push(`decoding="${decoding}"`);
  }
  if (sizes) htmlAttrs.push(`sizes="${sizes}"`);
  for (const { name, value } of extra) {
    htmlAttrs.push(`${name}="${hasDynamicMarker(value) ? `<?php echo esc_attr( ${attributePhpExpr(value, options)} ); ?>` : value}"`);
  }
  const img = (url, extra = []) => `<img src="${url}" ${[...htmlAttrs, ...extra].join(' ')} />`;

  // The value is only known in WordPress. While it's empty, the default image shows, with
  // the same packaged file and WebP sizes as any other theme image.
  const dynamic = (token) => {
    const fallback = parseImageDefault(token.fallback);
    const fallbackImg = fallback
      ? renderImage(
          {
            ...image,
            id: '',
            field: '',
            src: fallback.src,
            alt: alt || escapeAttr(fallback.alt),
            width: width || escapeAttr(fallback.width),
            height: height || escapeAttr(fallback.height),
          },
          options,
        )
      : '';
    return `<?php
  $img_val = ${imageValueExpr(token)};
  if ( is_numeric( $img_val ) && $img_val > 0 ) {
      echo ${attachment('(int) $img_val')};
  } elseif ( ! empty( $img_val ) ) { ?>${img('<?php echo esc_url( forgewp_resolve_image_source( $img_val ) ); ?>')}<?php }${fallbackImg ? ` else { ?>${fallbackImg}<?php }` : ''} ?>`;
  };

  const attachmentId = id || (/^\d+$/.test(src) ? src : null);
  if (attachmentId) return `<?php echo ${attachment(attachmentId)}; ?>`;
  if (
    /^featured_?image$/i.test(field) ||
    /^featured_?image$/i.test(src) ||
    src === '__FORGEWP_THE_POST_THUMBNAIL_URL__'
  ) {
    return `<?php echo ${attachment('get_post_thumbnail_id( get_the_ID() )')}; ?>`;
  }
  if (field) return dynamic({ kind: 'field', key: field });

  const token = parseImageToken(src);
  if (token) return dynamic(token);
  if (!src) return img("<?php echo esc_url( get_theme_file_uri( 'assets/image-placeholder.png' ) ); ?>");

  const responsiveAttrs = getResponsiveImageAttributes(src, assetGraph, htmlAttrs);
  if (/^(?:https?:)?\/\//i.test(src)) return img(src, responsiveAttrs);
  // Local theme asset path (the WebP fallback when variants exist)
  const localSrc = (responsiveAttrs.length > 0 && getResponsiveFallbackSrc(src, assetGraph)) || src;
  const cleanPath = localSrc.replace(/^(\/|\.\/|@\/)+/, '').replace(/'/g, "\\'");
  return img(`<?php echo esc_url( get_theme_file_uri( '${cleanPath}' ) ); ?>`, responsiveAttrs);
}

const escapeAttr = (value) =>
  value === undefined || value === null
    ? ''
    : String(value).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/**
 * A PHP expression for text that may hold __FORGEWP_I18N_<text>__ markers:
 * literal parts as quoted strings, markers as __('<text>', '<textDomain>').
 * @param {string} value
 * @param {string} textDomain
 * @returns {string}
 */
function i18nPhpExpr(value, textDomain) {
  const quote = (t) => `'${t.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;
  const decode = (t) => t.replace(/&#x27;|&#39;/gi, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
  const parts = [];
  let last = 0;
  const re = /__FORGEWP_I18N_([^_](?:[^_]|_(?!_))*?)__/g;
  let m;
  while ((m = re.exec(value)) !== null) {
    if (m.index > last) parts.push(quote(decode(value.slice(last, m.index))));
    parts.push(`__(${quote(decode(m[1]))}, '${textDomain}')`);
    last = re.lastIndex;
  }
  if (last < value.length || parts.length === 0) parts.push(quote(decode(value.slice(last))));
  return parts.join(' . ');
}

function getTagAttrValue(attrsStr, attrName) {
  const re = new RegExp(`(?:^|\\s)${attrName}=(?:"([^"]*)"|'([^']*)')`, 'i');
  const m = String(attrsStr || '').match(re);
  return m ? (m[1] !== undefined ? m[1] : m[2]) : '';
}

function extractSingleVariantLoop(oneHtml, twoHtml, emptyHtml) {
  if (
    !oneHtml ||
    !twoHtml ||
    !oneHtml.includes('__FWP_FF_OPT_0__') ||
    !twoHtml.includes('__FWP_FF_OPT_1__')
  ) {
    return oneHtml;
  }

  const delta = twoHtml.length - oneHtml.length;
  if (delta <= 0) {
    return oneHtml;
  }

  let prefixLen = 0;
  const maxPrefix = Math.min(oneHtml.length, twoHtml.length);
  while (prefixLen < maxPrefix && oneHtml[prefixLen] === twoHtml[prefixLen]) {
    prefixLen += 1;
  }

  let matchedSplit = -1;
  let fallbackSplit = -1;
  for (let s = Math.min(prefixLen, oneHtml.length); s >= delta; s--) {
    if (twoHtml.slice(s + delta) !== oneHtml.slice(s)) continue;
    const cand1 = twoHtml.slice(s, s + delta);
    if (!cand1.includes('__FWP_FF_OPT_1__')) continue;
    const cand0 = oneHtml.slice(s - delta, s);
    if (cand1.replaceAll('__FWP_FF_OPT_1__', '__FWP_FF_OPT_0__') !== cand0) continue;
    if (cand1.trimStart().startsWith('<')) {
      matchedSplit = s;
      break;
    }
    if (fallbackSplit === -1) {
      fallbackSplit = s;
    }
  }

  const splitIdx = matchedSplit !== -1 ? matchedSplit : fallbackSplit;
  if (splitIdx === -1) {
    return oneHtml;
  }

  const itemTpl = twoHtml
    .slice(splitIdx, splitIdx + delta)
    .replaceAll('__FWP_FF_OPT_1__', '__FWP_FF_OPT__');
  const loopPhp = `<?php foreach ( $__fwp_ff_opts as $__fwp_ff_opt ) : ?>${itemTpl}<?php endforeach; ?>`;
  const withLoop = oneHtml.slice(0, splitIdx - delta) + loopPhp + oneHtml.slice(splitIdx);
  const withoutLoop = oneHtml.slice(0, splitIdx - delta) + oneHtml.slice(splitIdx);

  if (typeof emptyHtml === 'string' && emptyHtml !== withoutLoop) {
    return `<?php if ( ! empty( $__fwp_ff_opts ) ) : ?>${withLoop}<?php else : ?>${emptyHtml}<?php endif; ?>`;
  }
  return withLoop;
}

function extractRepeatedOptionLoop(reqHtml, req2Html, optHtml, opt2Html, emptyHtml) {
  const req = extractSingleVariantLoop(reqHtml, req2Html, emptyHtml);
  const opt = opt2Html
    ? extractSingleVariantLoop(optHtml, opt2Html, emptyHtml)
    : extractSingleVariantLoop(
        optHtml,
        optHtml && req2Html
          ? optHtml.replace('__FWP_FF_OPT_0__', '__FWP_FF_OPT_0__')
          : '',
        emptyHtml,
      );
  return { req, opt: opt || optHtml };
}

function rawValueToPhpExpr(rawVal) {
  const trimmed = String(rawVal || '').trim();
  const phpEchoMatch = trimmed.match(/^<\?php\s+echo\s+([\s\S]*?);\s*\?>$/i);
  if (phpEchoMatch) {
    return phpEchoMatch[1].trim();
  }
  return `'${trimmed.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;
}

function compileDynamicFieldAttributes(reqHtml, optHtml) {
  const optSource = optHtml || '';
  const compileOptionalAttr = (html, sentinel, attrName, phpVarExpr) => {
    const reqAttrRe = new RegExp(`\\s${attrName}=(["'])${sentinel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\1`, 'gi');
    const optAttrRe = new RegExp(`\\s${attrName}=(["'])((?:(?!\\1)[\\s\\S])*)\\1`, 'i');
    const optMatch = optSource.match(optAttrRe);
    const optVal = optMatch ? optMatch[2] : '';

    return html.replace(reqAttrRe, () => {
      if (optVal !== '' && optVal !== sentinel) {
        const fallbackExpr = rawValueToPhpExpr(optVal);
        return ` ${attrName}="<?php echo esc_attr( ${phpVarExpr} !== '' ? ${phpVarExpr} : ${fallbackExpr} ); ?>"`;
      }
      return `<?php if ( ${phpVarExpr} !== '' ) { echo ' ${attrName}="' . esc_attr( ${phpVarExpr} ) . '"'; } ?>`;
    });
  };

  const compileNumericBound = (html, sentinel, attrName) => {
    const reqBoundRe = new RegExp(`\\s${attrName}=(["'])${sentinel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\1`, 'gi');
    const optBoundRe = new RegExp(`\\s${attrName}=(["'])((?:(?!\\1)[\\s\\S])*)\\1`, 'i');
    const optMatch = optSource.match(optBoundRe);
    const optVal = optMatch ? optMatch[2] : '';

    return html.replace(reqBoundRe, () => {
      if (optVal !== '' && optVal !== sentinel) {
        const fallbackExpr = rawValueToPhpExpr(optVal);
        return ` ${attrName}="<?php echo esc_attr( ( isset( $__fwp_ff['${attrName}'] ) && $__fwp_ff['${attrName}'] !== '' && $__fwp_ff['${attrName}'] !== null ) ? (string) $__fwp_ff['${attrName}'] : ${fallbackExpr} ); ?>"`;
      }
      return `<?php if ( isset( $__fwp_ff['${attrName}'] ) && $__fwp_ff['${attrName}'] !== '' && $__fwp_ff['${attrName}'] !== null ) { echo ' ${attrName}="' . esc_attr( (string) $__fwp_ff['${attrName}'] ) . '"'; } ?>`;
    });
  };

  let out = compileOptionalAttr(reqHtml, '__FWP_FF_PLACEHOLDER__', 'placeholder', '$__fwp_ff_ph');
  out = compileNumericBound(out, '-987654321', 'min');
  out = compileNumericBound(out, '987654321', 'max');
  out = compileNumericBound(out, '987654.321', 'step');
  return out;
}

function normalizeFieldVariantForComparison(html) {
  return String(html || '')
    .replace(/\splaceholder=(["'])(?:(?!\1)[\s\S])*\1/gi, '')
    .replace(/\smin=(["'])(?:(?!\1)[\s\S])*\1/gi, '')
    .replace(/\smax=(["'])(?:(?!\1)[\s\S])*\1/gi, '')
    .replace(/\sstep=(["'])(?:(?!\1)[\s\S])*\1/gi, '')
    .replace(/\srequired(?:=(["'])(?:required|true|)?\1)?(?=\s|>|\/)/gi, '');
}

const FORM_FIELD_TOKEN_MAP = {
  __FWP_FF_NAME__: '$__fwp_ff_name',
  __FWP_FF_LABEL__: '$__fwp_ff_label',
  __FWP_FF_TYPE__: '$__fwp_ff_type',
  __FWP_FF_PLACEHOLDER__: '$__fwp_ff_ph',
  __FWP_FF_OPT__: '$__fwp_ff_opt',
};
const FORM_FIELD_TOKEN_RE = /__FWP_FF_(?:NAME|LABEL|TYPE|PLACEHOLDER|OPT)__/g;

/**
 * Replaces `__FWP_FF_*__` tokens with context-appropriate WordPress escaping
 * (`esc_attr()` inside HTML tags, `esc_html()` in text content), while skipping
 * embedded `<?php ... ?>` blocks even inside open HTML tags.
 */
function substituteFormFieldTokens(html) {
  let out = '';
  let i = 0;
  let inHtmlTag = false;
  let tagQuote = null;

  const flushSlice = (slice, insideTag) => {
    if (!slice) return;
    out += slice.replace(FORM_FIELD_TOKEN_RE, (tok) => {
      const phpVar = FORM_FIELD_TOKEN_MAP[tok];
      return insideTag
        ? `<?php echo esc_attr( ${phpVar} ); ?>`
        : `<?php echo esc_html( ${phpVar} ); ?>`;
    });
  };

  let segStart = 0;
  while (i < html.length) {
    if (html.startsWith('<?php', i) || html.startsWith('<?=', i)) {
      flushSlice(html.slice(segStart, i), inHtmlTag);
      const phpEnd = html.indexOf('?>', i + 2);
      const endPos = phpEnd === -1 ? html.length : phpEnd + 2;
      out += html.slice(i, endPos);
      i = endPos;
      segStart = i;
      continue;
    }

    const ch = html[i];
    if (!inHtmlTag) {
      if (ch === '<' && i + 1 < html.length && /[a-zA-Z!/]/.test(html[i + 1])) {
        flushSlice(html.slice(segStart, i), false);
        inHtmlTag = true;
        tagQuote = null;
        segStart = i;
      }
      i += 1;
    } else {
      if (tagQuote) {
        if (ch === tagQuote) tagQuote = null;
        i += 1;
      } else if (ch === '"' || ch === "'") {
        tagQuote = ch;
        i += 1;
      } else if (ch === '>') {
        i += 1;
        flushSlice(html.slice(segStart, i), true);
        inHtmlTag = false;
        segStart = i;
      } else {
        i += 1;
      }
    }
  }
  flushSlice(html.slice(segStart), inHtmlTag);
  return out;
}

function compileSingleFormFieldTypeTemplate(variants) {
  const { req = '', opt = '', req2 = '', opt2 = '', noattr = '', empty } = variants;
  if (!req && !opt) return '';

  const looped = extractRepeatedOptionLoop(req, req2, opt, opt2, empty);
  const reqRaw = looped.req || looped.opt;
  const optRaw = looped.opt || looped.req;
  const fallbackRef = noattr || optRaw;

  const reqWithAttrs = compileDynamicFieldAttributes(reqRaw, fallbackRef);
  const optWithAttrs = compileDynamicFieldAttributes(optRaw, fallbackRef);

  if (normalizeFieldVariantForComparison(reqRaw) === normalizeFieldVariantForComparison(optRaw)) {
    const unified = reqWithAttrs.replace(
      /\srequired(?:=(["'])(?:required|true|)?\1)?(?=\s|>|\/)/gi,
      () => `<?php if ( $__fwp_ff_req ) { echo ' required'; } ?>`,
    );
    return substituteFormFieldTokens(unified);
  }

  return (
    `<?php if ( $__fwp_ff_req ) : ?>` +
    substituteFormFieldTokens(reqWithAttrs) +
    `<?php else : ?>` +
    substituteFormFieldTokens(optWithAttrs) +
    `<?php endif; ?>`
  );
}

function compileServerRenderedFormFields(html) {
  if (!html || !html.includes('<forgewp-form-fields')) {
    return html;
  }

  return html.replace(
    /<forgewp-form-fields\b([^>]*)>([\s\S]*?)<\/forgewp-form-fields>/gi,
    (_fullMatch, attrsStr, innerHtml) => {
      const formName = getTagAttrValue(attrsStr, 'form').replace(/[^a-zA-Z0-9_-]/g, '');
      if (!formName) return '';

      const byType = new Map();
      const tplRe = /<forgewp-form-field-tpl\b([^>]*)>([\s\S]*?)<\/forgewp-form-field-tpl>/gi;
      const remainder = innerHtml.replace(tplRe, (_tplMatch, tplAttrs, tplBody) => {
        const type = getTagAttrValue(tplAttrs, 'data-type');
        const variant = getTagAttrValue(tplAttrs, 'data-variant') || 'req';
        if (type) {
          if (!byType.has(type)) byType.set(type, {});
          byType.get(type)[variant] = tplBody;
        }
        return '';
      });

      const compiledByType = new Map();
      for (const [type, variants] of byType.entries()) {
        const compiled = compileSingleFormFieldTypeTemplate(variants);
        if (compiled) compiledByType.set(type, compiled);
      }

      const normalizeTypeInputPhp = (renderedPhp, literalType) =>
        renderedPhp.replace(
          new RegExp(`(<input\\b[^>]*\\stype=(["']))${literalType}\\2`, 'gi'),
          `$1<?php echo esc_attr( $__fwp_ff_type ); ?>$2`,
        );

      const textPhp = compiledByType.get('text');
      let defaultPhp = textPhp ? normalizeTypeInputPhp(textPhp, 'text') : '';
      const cases = [];

      for (const [type, rendered] of compiledByType.entries()) {
        if (type === 'text') continue;
        if (
          defaultPhp &&
          (type === 'email' || type === 'tel') &&
          normalizeTypeInputPhp(rendered, type) === defaultPhp
        ) {
          continue;
        }
        cases.push(`    case '${type.replace(/'/g, "\\'")}':\n?>${rendered}<?php\n        break;`);
      }

      if (defaultPhp) {
        cases.push(`    default:\n?>${defaultPhp}<?php\n        break;`);
      }

      const phpFormName = `'${formName.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;
      const serverLoop = cases.length
        ? `<?php
$__fwp_ff_list = function_exists('forgewp_forms_get_registered_client_fields') ? forgewp_forms_get_registered_client_fields(${phpFormName}) : array();
foreach ($__fwp_ff_list as $__fwp_ff) :
    $__fwp_ff_name = isset($__fwp_ff['name']) ? (string) $__fwp_ff['name'] : '';
    $__fwp_ff_label = isset($__fwp_ff['label']) ? (string) $__fwp_ff['label'] : $__fwp_ff_name;
    $__fwp_ff_type = isset($__fwp_ff['type']) ? (string) $__fwp_ff['type'] : 'text';
    $__fwp_ff_render_type = ( $__fwp_ff_type === 'select' && ! empty( $__fwp_ff['multiple'] ) ) ? 'multiselect' : $__fwp_ff_type;
    $__fwp_ff_req = !empty($__fwp_ff['required']);
    $__fwp_ff_ph = isset($__fwp_ff['placeholder']) ? (string) $__fwp_ff['placeholder'] : '';
    $__fwp_ff_opts = isset($__fwp_ff['options']) && is_array($__fwp_ff['options']) ? $__fwp_ff['options'] : array();
    switch ($__fwp_ff_render_type) :
${cases.join('\n')}
    endswitch;
endforeach;
?>`
        : '';

      return `${serverLoop}${remainder.trim()}`;
    },
  );
}

/**
 * The WebP to use as <img src> when responsive variants exist: the largest one
 * up to 1920px. Every current browser reads WebP and picks from srcset; src is
 * only the fallback, so the original JPEG/PNG no longer has to ship.
 */
export function getResponsiveFallbackSrc(src, assetGraph) {
  if (!src || !assetGraph || typeof assetGraph.getAsset !== 'function') return null;
  const node = assetGraph.getAsset(src);
  if (!node || node.classification !== 'local-static' || !Array.isArray(node.variants)) return null;
  const variants = node.variants
    .filter((v) => v && typeof v.publicUrl === 'string' && Number(v.width) > 0)
    .sort((a, b) => Number(a.width) - Number(b.width));
  if (variants.length === 0) return null;
  const upTo = variants.filter((v) => Number(v.width) <= 1920);
  const pick = upTo.length > 0 ? upTo[upTo.length - 1] : variants[0];
  return '/' + pick.publicUrl.replace(/^\/+/, '');
}

function getResponsiveImageAttributes(src, assetGraph, existingAttrs) {
  if (!src || !assetGraph || typeof assetGraph.getAsset !== 'function') {
    return [];
  }

  const node = assetGraph.getAsset(src);
  if (
    !node ||
    node.classification !== 'local-static' ||
    !Array.isArray(node.variants) ||
    node.variants.length === 0
  ) {
    return [];
  }

  const hasAttribute = (name) =>
    new RegExp(`\\b${name}\\s*=`, 'i').test(existingAttrs);
  const variants = node.variants.filter(
    (variant) =>
      variant &&
      typeof variant.publicUrl === 'string' &&
      Number(variant.width) > 0,
  );
  if (variants.length === 0) return [];

  const escapePhpString = (value) =>
    value.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
  const srcset = variants
    .map(
      (variant) =>
        `<?php echo esc_url( get_theme_file_uri( '${escapePhpString(variant.publicUrl)}' ) ); ?> ${Number(variant.width)}w`,
    )
    .join(', ');
  const attributes = [];

  if (!hasAttribute('srcset')) attributes.push(`srcset="${srcset}"`);
  if (node.sizes && !hasAttribute('sizes')) {
    attributes.push(`sizes="${node.sizes}"`);
  }
  // The graph keeps one node per file, so node.width can come from another place that
  // shows the same image. Read the image's own size from its largest variant.
  const largest = variants.reduce((a, b) => (Number(b.width) > Number(a.width) ? b : a));
  const intrinsic = Number(largest.height) > 0 ? largest : node;
  const ratio = Number(intrinsic.height) / Number(intrinsic.width);
  if (ratio > 0) {
    const given = (name) => {
      const match = String(existingAttrs).match(new RegExp(`\\b${name}\\s*=\\s*["']?(\\d+)`, 'i'));
      return match ? Number(match[1]) : null;
    };
    if (!hasAttribute('width') && !hasAttribute('height')) {
      attributes.push(`width="${intrinsic.width}"`, `height="${intrinsic.height}"`);
    } else if (!hasAttribute('height') && given('width')) {
      attributes.push(`height="${Math.round(given('width') * ratio)}"`);
    } else if (!hasAttribute('width') && given('height')) {
      attributes.push(`width="${Math.round(given('height') / ratio)}"`);
    }
  }

  return attributes;
}

function findMatchingClosingDiv(html, startIndex) {
  let openCount = 1;
  let index = startIndex;
  while (openCount > 0 && index < html.length) {
    const nextOpen = html.indexOf('<div', index);
    const nextClose = html.indexOf('</div>', index);
    if (nextClose === -1) {
      break;
    }
    if (nextOpen !== -1 && nextOpen < nextClose) {
      openCount++;
      index = nextOpen + 4;
    } else {
      openCount--;
      index = nextClose + 6;
    }
  }
  return openCount === 0 ? index : -1;
}
