/**
 * An exported page prints the posts of each <WpQueryLoop> that sits in an interactive
 * component as JSON (`forgewp-loops`), next to the loop's HTML. When that component
 * starts in the browser it renders those posts again, without another request.
 */

/** The props of <WpQueryLoop> that decide which posts it lists. */
export interface LoopQuery {
  postType?: string;
  postsPerPage?: number;
  categoryName?: string;
  orderby?: string;
  order?: 'ASC' | 'DESC';
  postId?: number;
  metaKey?: string;
  metaValue?: string;
  metaCompare?: string;
  taxTaxonomy?: string;
  taxTerms?: string;
  postIn?: string;
  posts?: unknown[];
  useMainQuery?: boolean;
}

/** Identifies a loop by its query, so the page and the browser agree on it. */
export function getLoopKey(props: LoopQuery): string {
  const query = JSON.stringify([
    props.postType || 'post',
    props.postsPerPage ?? 3,
    props.categoryName || '',
    props.orderby || '',
    props.order || 'DESC',
    props.postId ?? '',
    props.metaKey || '',
    props.metaValue ?? '',
    props.metaCompare || '=',
    props.taxTaxonomy || '',
    props.taxTerms || '',
    props.postIn || '',
    props.useMainQuery ?? '',
  ]);
  let hash = 5381;
  let other = 52711;
  for (let i = 0; i < query.length; i++) {
    hash = Math.imul(hash, 33) ^ query.charCodeAt(i);
    other = Math.imul(other, 31) ^ query.charCodeAt(i);
  }
  return (hash >>> 0).toString(36) + (other >>> 0).toString(36);
}

let loops: Record<string, any[]> | null = null;

/** The posts the page printed for this loop, or null when it printed none for it. */
export function getPrintedLoop(key: string): any[] | null {
  if (!loops) {
    const element = document.getElementById('forgewp-loops');
    // The script is at the end of the page, so a missing one can still arrive.
    if (!element) return null;
    try {
      loops = JSON.parse(element.textContent || '{}');
    } catch {
      loops = {};
    }
  }
  return Array.isArray(loops![key]) ? loops![key] : null;
}
