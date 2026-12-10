import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { processMarkup } from '../../lib/markup-processor.js';
import { getWpI18n, useWpI18n as useServerI18n } from '../../../react/src/server.ts';
import { useWpI18n as useClientI18n } from '../../../react/src/hooks.ts';

const translations = {
  en: { 'Order now': 'Order now' },
  de: { 'Order now': 'Jetzt bestellen' },
};

describe('GAP-016: Next.js translations reach the WordPress export', () => {
  let saved;
  beforeEach(() => {
    saved = process.env.FORGEWP_NATIVE_EXPORT;
  });
  afterEach(() => {
    if (saved === undefined) delete process.env.FORGEWP_NATIVE_EXPORT;
    else process.env.FORGEWP_NATIVE_EXPORT = saved;
  });

  it('Server Components: getWpI18n() emits gettext tokens during native export', () => {
    process.env.FORGEWP_NATIVE_EXPORT = '1';
    const { __ } = getWpI18n({ translations });
    expect(__('Order now')).toBe('__FORGEWP_I18N_Order now__');
    expect(__('')).toBe('');

    function Page() {
      const t = useServerI18n();
      return React.createElement('main', null,
        React.createElement('h1', null, t.__('Fresh bread every morning')),
        React.createElement('button', { 'aria-label': t.__("baker's special") }, t.__('Order now')),
      );
    }
    const php = processMarkup(renderToStaticMarkup(React.createElement(Page)), 'next-i18n');
    expect(php).toContain("<?php echo esc_html__('Fresh bread every morning', 'next-i18n'); ?>");
    expect(php).toContain("<?php echo esc_html__('baker\\'s special', 'next-i18n'); ?>");
    expect(php).toContain("<?php echo esc_html__('Order now', 'next-i18n'); ?>");
    expect(php).not.toContain('__FORGEWP_I18N_');
  });

  it('Server Components: getWpI18n() translates outside the export', () => {
    delete process.env.FORGEWP_NATIVE_EXPORT;
    expect(getWpI18n({ translations, lang: 'de' }).__('Order now')).toBe('Jetzt bestellen');
    expect(getWpI18n({ translations }).__('Order now')).toBe('Order now');
    expect(
      getWpI18n({ initialData: { currentLanguage: 'de', translations } }).__('Order now'),
    ).toBe('Jetzt bestellen');
    expect(getWpI18n().__('Untranslated')).toBe('Untranslated');
  });

  it("client components prerendered by Next.js during native export emit tokens too", () => {
    function Island() {
      const { __ } = useClientI18n();
      return React.createElement('span', null, __('Order now'));
    }
    process.env.FORGEWP_NATIVE_EXPORT = '1';
    expect(renderToStaticMarkup(React.createElement(Island))).toBe('<span>__FORGEWP_I18N_Order now__</span>');
    delete process.env.FORGEWP_NATIVE_EXPORT;
    expect(renderToStaticMarkup(React.createElement(Island))).toBe('<span>Order now</span>');
  });
});
