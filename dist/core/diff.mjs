// Preserve whitespace and punctuation so both sides reconstruct verbatim.
const tokens = (text) => text.match(/[\p{L}\p{N}\p{M}_]+|\s+|[^\s]/gu) ?? [];

export function wordDiff(original, revised) {
  const a = tokens(original),
    b = tokens(revised);
  const parts = [];
  function emit(type, text) {
    if (!text) return;
    if (parts.at(-1)?.type === type) parts.at(-1).text += text;
    else parts.push({ type, text });
  }
  let start = 0,
    m = a.length,
    n = b.length;
  while (start < m && start < n && a[start] === b[start]) start++;
  emit("same", a.slice(0, start).join(""));
  while (m > start && n > start && a[m - 1] === b[n - 1]) {
    m--;
    n--;
  }
  // Bound memory for long imported claims. Highlight the whole unmatched
  // middle when the LCS matrix would exceed four megabytes.
  const width = n - start + 1,
    size = (m - start + 1) * width;
  let i = start,
    j = start;
  if (size <= 1_000_000 && i < m && j < n) {
    const lcs = new Uint32Array(size);
    const index = (x, y) => (x - start) * width + y - start;
    for (let x = m - 1; x >= start; x--)
      for (let y = n - 1; y >= start; y--) {
        const k = index(x, y);
        lcs[k] =
          a[x] === b[y]
            ? 1 + lcs[k + width + 1]
            : Math.max(lcs[k + width], lcs[k + 1]);
      }
    while (i < m && j < n) {
      if (a[i] === b[j]) {
        emit("same", a[i++]);
        j++;
      } else if (lcs[index(i + 1, j)] >= lcs[index(i, j + 1)])
        emit("del", a[i++]);
      else emit("ins", b[j++]);
    }
  }
  emit("del", a.slice(i, m).join(""));
  emit("ins", b.slice(j, n).join(""));
  emit("same", a.slice(m).join(""));
  return parts;
}
