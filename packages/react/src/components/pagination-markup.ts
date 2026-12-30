import React from 'react';

export interface WpPaginationProps {
  className?: string;
  linkClassName?: string;
  /** Text of the link to newer posts. */
  newerLabel?: string;
  /** Text of the link to older posts. */
  olderLabel?: string;
  /** `aria-label` of the `<nav>` landmark. */
  ariaLabel?: string;
}

/** Shared by the client and server entry points, so both export the same marker. */
export function paginationMarkup(
  { className = '', linkClassName = '', newerLabel = 'Newer posts', olderLabel = 'Older posts', ariaLabel = 'Pages' }: WpPaginationProps,
  compileTime: boolean,
): React.ReactElement {
  if (compileTime) {
    // Replaced by compilePaginationMarkers() in @forgewp/compiler.
    return React.createElement('forgewp-pagination', {
      'data-class': className,
      'data-link-class': linkClassName,
      'data-newer': newerLabel,
      'data-older': olderLabel,
      'data-label': ariaLabel,
    });
  }
  const link = (label: string) => React.createElement('a', { href: '#', className: linkClassName || undefined }, label);
  return React.createElement('nav', { className: className || undefined, 'aria-label': ariaLabel }, link(newerLabel), link(olderLabel));
}
