import { spawnSync } from 'node:child_process';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { WpPostContext } from '../../../react/src/context.ts';
import { useWpDate, useWpModifiedDate } from '../../../react/src/hooks.ts';
import { processMarkup } from '../../lib/markup-processor.js';

describe('useWpExcerpt export', () => {
  const php = processMarkup('<p class="text-sm">__FORGEWP_THE_EXCERPT__</p>', 'acme');

  it('does not print the_excerpt() and its own <p> inside the styled paragraph', () => {
    expect(php).not.toContain('the_excerpt();');
    expect(php).toContain('get_the_excerpt()');
  });

  it('prints plain, escaped text', () => {
    const run = spawnSync('php', ['-r', `
      function get_the_excerpt() { return "<p>Tom &amp; Ada&#8217;s <b>trip</b> &lt;script&gt; [&hellip;]</p>\\n"; }
      function wp_strip_all_tags($t) { return trim(strip_tags($t)); }
      function esc_html($t) { return htmlspecialchars($t, ENT_QUOTES, 'UTF-8'); }
      ?>${php}`], { encoding: 'utf8' });
    if (run.error) return; // PHP is not installed on this machine
    expect(run.stdout).toBe('<p class="text-sm">Tom &amp; Ada’s trip &lt;script&gt; […]</p>');
  });
});

describe('post dates in the dev preview', () => {
  const show = (hook, post) => {
    const Probe = () => hook();
    return renderToStaticMarkup(
      React.createElement(WpPostContext.Provider, { value: post }, React.createElement(Probe)),
    );
  };

  it('shows ISO mock dates the way WordPress does by default', () => {
    expect(show(useWpDate, { date: '2026-05-10T09:00:00Z' })).toBe('May 10, 2026');
    expect(show(useWpDate, { date: '2026-05-10T23:30:00Z' })).toBe('May 10, 2026');
    expect(show(useWpDate, { date: '2026-05-10' })).toBe('May 10, 2026');
    expect(show(useWpModifiedDate, { date: '2026-05-10', modified: '2026-06-01T00:00:00Z' })).toBe('June 1, 2026');
    expect(show(useWpModifiedDate, { date: '2026-05-10' })).toBe('May 10, 2026');
  });

  it('keeps dates that are already formatted', () => {
    expect(show(useWpDate, { date: '10. Mai 2026' })).toBe('10. Mai 2026');
  });
});
