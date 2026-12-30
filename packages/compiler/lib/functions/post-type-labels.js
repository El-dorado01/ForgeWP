/** WordPress labels for a post type or taxonomy without labels in wp.config. */
export function formatSingularLabel(slug) {
  if (!slug) return '';
  const words = slug
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .split(/[_\-\s]+/)
    .filter(Boolean);

  const formatted = words.map((w) => {
    const lower = w.toLowerCase();
    if (lower === 'cat' || lower === 'cats') return 'Category';
    if (lower === 'tag' || lower === 'tags') return 'Tag';
    return w.charAt(0).toUpperCase() + w.slice(1);
  });

  return formatted.join(' ');
}

export function pluralizeLabel(singularStr) {
  if (!singularStr) return '';
  const words = singularStr.trim().split(/\s+/);
  const lastWord = words[words.length - 1];
  const lastLower = lastWord.toLowerCase();

  let pluralLast = lastWord;

  if (lastLower.endsWith('y') && !/[aeiou]y$/i.test(lastLower)) {
    pluralLast =
      lastWord.slice(0, -1) +
      (lastWord.charAt(lastWord.length - 1) === 'Y' ? 'IES' : 'ies');
  } else if (/(?:s|x|z|ch|sh|ss)$/i.test(lastLower)) {
    pluralLast =
      lastWord +
      (lastWord.charAt(lastWord.length - 1) ===
        lastWord.charAt(lastWord.length - 1).toUpperCase() &&
      lastWord.length > 1
        ? 'ES'
        : 'es');
  } else if (/(?:fe)$/i.test(lastLower)) {
    pluralLast = lastWord.slice(0, -2) + 'ves';
  } else if (/(?:[^f]f)$/i.test(lastLower)) {
    pluralLast = lastWord.slice(0, -1) + 'ves';
  } else if (!lastLower.endsWith('s')) {
    pluralLast = lastWord + 's';
  }

  words[words.length - 1] = pluralLast;
  return words.join(' ');
}
