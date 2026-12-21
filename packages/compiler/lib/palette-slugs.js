/**
 * Palette slugs that clash with WordPress's own block classes.
 *
 * For every palette colour WordPress prints `.has-<slug>-color { color: … !important }`.
 * It also adds generic classes to blocks: `has-text-color` (block has a text colour),
 * `has-link-color` and `has-border-color`. A palette colour with the slug `text`, `link`
 * or `border` therefore generates a rule for the generic class, and that colour wins
 * over every colour an editor picks for text, links or borders in the block editor.
 */
export const RESERVED_PALETTE_SLUGS = ['text', 'link', 'border'];

/** @returns {string[]} the clashing slugs used in wp.config.ts settings.color.palette */
export function findClashingPaletteSlugs(config = {}) {
  const palette = config?.settings?.color?.palette;
  if (!Array.isArray(palette)) return [];
  const found = palette
    .map((p) => (p && typeof p.slug === 'string' ? p.slug.trim().toLowerCase() : ''))
    .filter((slug) => RESERVED_PALETTE_SLUGS.includes(slug));
  return [...new Set(found)];
}

/** Export warning in the shape used by export-theme.js, or null. */
export function paletteSlugWarning(config = {}) {
  const slugs = findClashingPaletteSlugs(config);
  if (slugs.length === 0) return null;
  const list = slugs.map((s) => `"${s}"`).join(', ');
  const classes = slugs.map((s) => `has-${s}-color`).join(', ');
  return {
    code: 'palette-slug-clash',
    message: `Palette colour ${list} in wp.config.ts clashes with WordPress's ${classes} class.`,
    details: [
      `WordPress puts ${classes} on blocks that have a custom colour, so this palette colour overrides the colour an editor picks in the block editor.`,
      'Rename the slug in wp.config.ts (for example "text" to "foreground"), then use the new name in src/app/globals.css: var(--wp--preset--color--<new-slug>, …).',
    ],
    slugs,
  };
}
