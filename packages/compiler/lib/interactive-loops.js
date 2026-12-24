const VOID_TAGS = new Set([
  'area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr',
]);
const TAG = /<(\/?)([a-zA-Z][\w-]*)((?:"[^"]*"|'[^']*'|[^'">])*)>/g;
const LOOP_START = 'forgewp-query-loop-start';
const LOOP_END = 'forgewp-query-loop-end';

/**
 * An interactive component renders again in the browser, so a <WpQueryLoop> inside one needs
 * its posts there as well. Adds `livekey`, `livefields` and `livecontent` to the start marker
 * of those loops; processMarkup() turns them into PHP that prints the posts as JSON.
 *
 * Runs before the other passes, while the markers for custom fields are still in the HTML.
 *
 * @param {string} html
 * @returns {string}
 */
export function markInteractiveLoops(html) {
  if (!html.includes(`<${LOOP_START}`) || !/data-forgewp-(?:hydrate|auto-island)=/.test(html)) return html;

  const stack = [];
  const openLoops = [];
  const loops = [];
  for (const match of html.matchAll(TAG)) {
    const [text, closing, name, attributes] = match;
    const tag = name.toLowerCase();
    if (tag === LOOP_START) {
      if (closing) continue;
      openLoops.push({
        index: match.index,
        bodyStart: match.index + text.length,
        interactive: stack.some((open) => open.interactive),
        key: attributes.match(/\sloopkey="([a-z0-9]+)"/)?.[1],
      });
    } else if (tag === LOOP_END) {
      if (closing) continue;
      const loop = openLoops.pop();
      if (loop?.interactive && loop.key) loops.push({ ...loop, body: html.slice(loop.bodyStart, match.index) });
    } else if (closing) {
      const index = stack.findLastIndex((open) => open.tag === tag);
      if (index !== -1) stack.length = index;
    } else if (!VOID_TAGS.has(tag) && !attributes.endsWith('/')) {
      stack.push({ tag, interactive: /\sdata-forgewp-(?:hydrate|auto-island)=/.test(attributes) });
    }
  }

  let result = html;
  for (const { index, key, body } of loops.sort((a, b) => b.index - a.index)) {
    const fields = new Set();
    for (const [, field] of body.matchAll(/__FORGEWP_CUSTOM_FIELD__([a-zA-Z0-9_-]+?)__/g)) fields.add(field);
    for (const [, field] of body.matchAll(/\sdata-field="([a-zA-Z0-9_-]+)"/g)) {
      if (!/^featured_?image$/i.test(field)) fields.add(field);
    }
    const content = /__FORGEWP_THE_CONTENT__|<forgewp-block-area\b/.test(body);
    const at = index + 1 + LOOP_START.length;
    result = `${result.slice(0, at)} livekey="${key}" livefields="${[...fields].join(',')}" livecontent="${content}"${result.slice(at)}`;
  }
  return result;
}
