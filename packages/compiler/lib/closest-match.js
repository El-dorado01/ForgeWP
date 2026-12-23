/** Number of single-character edits between two strings (Levenshtein). */
function editDistance(a, b) {
  const row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i += 1) {
    let prev = row[0];
    row[0] = i;
    for (let j = 1; j <= b.length; j += 1) {
      const tmp = row[j];
      row[j] = Math.min(row[j] + 1, row[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = tmp;
    }
  }
  return row[b.length];
}

/**
 * Nearest candidate by edit distance, or null when nothing is close.
 * @param {string} input
 * @param {string[]} candidates
 */
export function closestMatch(input, candidates) {
  let best = null;
  for (const candidate of candidates) {
    const d = editDistance(input.toLowerCase(), candidate);
    if (d <= Math.max(2, Math.floor(candidate.length / 3)) && (!best || d < best.d)) best = { candidate, d };
  }
  return best?.candidate ?? null;
}
