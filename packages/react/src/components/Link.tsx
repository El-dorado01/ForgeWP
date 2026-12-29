import * as React from 'react';
import { isEditorPreview, isDecoupled } from '../hooks';

export interface LinkProps extends React.AnchorHTMLAttributes<HTMLAnchorElement> {
  href: string;
  children?: React.ReactNode;
  replace?: boolean;
}

/**
 * Puts the page where a real page load would: at the top, or at the element
 * the URL's #hash names. Waits a frame so the new route has rendered.
 */
function scrollAfterNavigation(previousPage: string) {
  window.requestAnimationFrame(() => {
    const { pathname, search, hash } = window.location;
    let id = hash.slice(1);
    try {
      id = decodeURIComponent(id);
    } catch {
      // Malformed escape: look the id up as written.
    }

    const target = id ? document.getElementById(id) : null;
    if (target) {
      target.scrollIntoView();
      return;
    }

    // Like the browser, stay put when a same-page #hash matches nothing.
    if (id && id !== 'top' && pathname + search === previousPage) return;
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
  });
}

/**
 * Universal Link Component for ForgeWP.
 * - In local React SPA dev mode (isDecoupled): performs instant client-side route transitions
 *   via History API & PopStateEvent without reloading the page.
 * - In native WordPress mode (isWordPress): delegates to standard native <a> navigation
 *   so WordPress loads the requested template with full Speculation Rules prefetch acceleration.
 * - In Gutenberg Block Editor (isEditorPreview): intercepts navigation to avoid breaking editor context.
 */
export function WpLink({
  href,
  children,
  onClick,
  className,
  target,
  replace = false,
  ...props
}: LinkProps) {
  // 1. Gutenberg Editor Preview: prevent leaving wp-admin canvas
  if (isEditorPreview()) {
    return (
      <a
        href={href}
        className={className}
        target={target}
        onClick={(e: React.MouseEvent<HTMLAnchorElement>) => {
          e.preventDefault();
          if (onClick) onClick(e);
        }}
        {...props}
      >
        {children}
      </a>
    );
  }

  // 2. Decoupled Local Dev Mode (Vite SPA): client-side History push without full reload
  if (isDecoupled()) {
    return (
      <a
        href={href}
        className={className}
        target={target}
        onClick={(e: React.MouseEvent<HTMLAnchorElement>) => {
          if (onClick) onClick(e);

          // Only intercept standard unmodified primary left clicks on internal paths
          if (
            !e.defaultPrevented &&
            e.button === 0 &&
            (!target || target === '_self') &&
            !e.metaKey &&
            !e.ctrlKey &&
            !e.altKey &&
            !e.shiftKey &&
            href &&
            (href.startsWith('/') || href.startsWith('#') || href.startsWith('?'))
          ) {
            e.preventDefault();
            const previousPage = window.location.pathname + window.location.search;
            if (replace) {
              window.history.replaceState(null, '', href);
            } else {
              window.history.pushState(null, '', href);
            }
            // Notify wouter and client-side routers listening for navigation
            window.dispatchEvent(new PopStateEvent('popstate'));
            scrollAfterNavigation(previousPage);
          }
        }}
        {...props}
      >
        {children}
      </a>
    );
  }

  // 3. Live WordPress Mode: native browser navigation with Speculation Rules
  return (
    <a href={href} className={className} target={target} onClick={onClick} {...props}>
      {children}
    </a>
  );
}

export { WpLink as Link };
