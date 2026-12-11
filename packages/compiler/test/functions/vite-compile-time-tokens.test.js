import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  useWpMeta,
  useWpOption,
  useWpPageLink,
  useWpPagePath,
  useWpTaxonomyList,
  useWpThemeMod,
  useWpThemeUri,
} from '../../../react/src/hooks.ts';
import {
  jsonEscapePhpInIslandProps,
  processMarkup,
} from '../../lib/markup-processor.js';

afterEach(() => {
  vi.unstubAllGlobals();
});

function renderAtCompileTime(Component) {
  vi.stubGlobal('window', {
    _forgeWpCompileTime: true,
    location: { origin: 'http://localhost', pathname: '/' },
  });
  return renderToStaticMarkup(React.createElement(Component));
}

describe('Vite export: client hooks emit compile-time tokens', () => {
  it('turns options, theme mods, theme URI, page links, meta and taxonomy lists into PHP', () => {
    function Probe() {
      const stats = useWpMeta('stats', [{ label: 'Clients_won', value: '40' }]);
      return React.createElement(
        'main',
        null,
        React.createElement('p', { id: 'option' }, useWpOption('phone', '555')),
        React.createElement('p', { id: 'blogname' }, useWpOption('blogname', 'Site')),
        React.createElement('p', { id: 'underscore' }, useWpOption('cta_text', 'call_us now')),
        React.createElement('p', { id: 'mod' }, useWpThemeMod('accent', 'blue')),
        React.createElement('p', { id: 'uri' }, useWpThemeUri()),
        React.createElement('a', { id: 'link', href: useWpPageLink('contact-page', '/contact') }, 'Contact'),
        React.createElement('a', { id: 'path', href: useWpPagePath('contact-page', '/contact') }, 'Path'),
        React.createElement('p', { id: 'meta' }, useWpMeta('hero_title', 'Default hero')),
        React.createElement('p', { id: 'stat' }, `${stats[0].label}:${stats[0].value}`),
        React.createElement('p', { id: 'tax' }, useWpTaxonomyList('genre')),
      );
    }

    const html = renderAtCompileTime(Probe);
    expect(html).toContain('__FORGEWP_OPTION_phone_DEFAULT_555__');
    expect(html).toContain('__FORGEWP_OPTION_cta_text_DEFAULT_call%5Fus%20now__');
    expect(html).toContain('__FORGEWP_THEME_MOD_accent_DEFAULT_blue__');
    expect(html).toContain('__FORGEWP_THEME_URI__');
    expect(html).toContain('href="__FORGEWP_PAGELINK_contact-page_DEFAULT_%2Fcontact__"');
    expect(html).not.toContain('/__FORGEWP_PAGELINK_');
    expect(html).toContain('__FORGEWP_META_hero_title_DEFAULT_Default%20hero__');
    expect(html).toContain('__FORGEWP_META_stats_0_label_DEFAULT_Clients%5Fwon__');
    expect(html).toContain('__FORGEWP_TAXONOMY_LIST_genre__');

    const php = processMarkup(html, 'probe');
    expect(php).not.toContain('__FORGEWP_');
    expect(php).toContain("get_option( 'phone', '555' )");
    expect(php).toContain("get_option( 'cta_text', 'call_us now' )");
    expect(php).toContain("get_bloginfo( 'name' )");
    expect(php).toContain("get_theme_mod( 'accent', 'blue' )");
    expect(php).toContain('get_template_directory_uri()');
    expect(php).toContain("forgewp_resolve_route_page_id('contact-page')");
    expect(php).toContain("forgewp_get_meta_value( 'hero_title', 'Default hero'");
    expect(php).toContain("forgewp_get_meta_value( 'stats_0_label', 'Clients_won'");
    expect(php).toContain("get_the_term_list( get_the_ID(), 'genre'");
  });

  it('keeps the browser behaviour outside the compile pass', () => {
    vi.stubGlobal('window', {});
    function Probe() {
      return React.createElement(
        'p',
        null,
        `${useWpOption('phone', '555')}|${useWpThemeMod('accent', 'blue')}|${useWpMeta('hero_title', 'Default hero')}`,
      );
    }
    expect(renderToStaticMarkup(React.createElement(Probe))).toBe(
      '<p>555|blue|Default hero</p>',
    );
  });

  it('sends a root page link to the localized home URL when no page is found', () => {
    const php = processMarkup('<a href="__FORGEWP_PAGELINK_front-page_DEFAULT_%2F__">Home</a>', 'probe');
    expect(php).toContain("$__fwp_fallback === '/'");
    expect(php).toContain('pll_home_url');
  });
});

describe('Island props: PHP inside JSON strings', () => {
  const wrapOpen = '<?php ob_start(); ?>';
  const wrapClose =
    "<?php echo esc_attr( substr( wp_json_encode( wp_specialchars_decode( (string) ob_get_clean(), ENT_QUOTES ) ), 1, -1 ) ); ?>";

  it('JSON-escapes PHP that sits inside a JSON string of the props attribute', () => {
    const php = "<?php echo esc_html( get_option( 'phone', '555' ) ); ?>";
    const html = `<div data-forgewp-hydrate="cta" data-forgewp-props="{&quot;text&quot;:&quot;${php}&quot;,&quot;n&quot;:1}">${php}</div>`;
    const out = jsonEscapePhpInIslandProps(html);
    expect(out).toBe(
      `<div data-forgewp-hydrate="cta" data-forgewp-props="{&quot;text&quot;:&quot;${wrapOpen}${php}${wrapClose}&quot;,&quot;n&quot;:1}">${php}</div>`,
    );
  });

  it('handles the auto-island props attribute and leaves whole-value PHP alone', () => {
    const php = "<?php echo esc_html( get_option( 'phone' ) ); ?>";
    const whole = '<?php echo esc_attr( json_encode( $attributes ?? array() ) ); ?>';
    const html =
      `<div data-forgewp-auto-island="cta" data-forgewp-auto-island-props="{&quot;a&quot;:&quot;x \\&quot;${php}&quot;}"></div>` +
      `<div data-forgewp-props="${whole}"></div>`;
    const out = jsonEscapePhpInIslandProps(html);
    expect(out).toContain(`\\&quot;${wrapOpen}${php}${wrapClose}&quot;}"`);
    expect(out).toContain(`data-forgewp-props="${whole}"`);
  });

  it('is applied by processMarkup to hook tokens inside props', () => {
    const html =
      '<div data-forgewp-hydrate="cta" data-forgewp-props="{&quot;text&quot;:&quot;__FORGEWP_META_study_lead_DEFAULT_Lead__&quot;}"></div>';
    const out = processMarkup(html, 'probe');
    expect(out).toContain(`&quot;text&quot;:&quot;${wrapOpen}<?php echo forgewp_get_meta_value( 'study_lead', 'Lead'`);
    expect(out).toContain(`${wrapClose}&quot;}"`);
  });
});
