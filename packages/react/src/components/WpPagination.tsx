import React from 'react';
import { isForgeWpCompileTime } from '../hooks.js';
import { paginationMarkup, type WpPaginationProps } from './pagination-markup.js';

export type { WpPaginationProps };

/**
 * WpPagination — Links to the newer and older posts of an archive page.
 *
 * Use it in archive templates, next to the first `<WpQueryLoop>`. On export it becomes PHP that
 * prints each link only when that page exists, and nothing when every post fits on one page.
 * The local preview always shows both links, so they can be styled.
 */
export function WpPagination(props: WpPaginationProps): React.ReactElement {
  return paginationMarkup(props, isForgeWpCompileTime());
}
