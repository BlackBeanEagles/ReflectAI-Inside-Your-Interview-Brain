// Match words in reading order, preserving whitespace and punctuation for display.
// A bounded table keeps pasted transcripts from tying up the interview screen.
export function wordEdits(first: string, second: string) {
  const words = (text: string) => text.trim().split(/\s+/).filter(Boolean);
  const a = words(first),
    b = words(second);
  const removed = new Set<number>(),
    added = new Set<number>();
  if (a.length * b.length > 1_000_000) return null;
  const width = b.length + 1;
  const grid = new Uint16Array((a.length + 1) * width);
  for (let i = a.length - 1; i >= 0; i--) {
    for (let j = b.length - 1; j >= 0; j--) {
      const k = i * width + j;
      grid[k] = a[i] === b[j] ? 1 + grid[k + width + 1] : Math.max(grid[k + width], grid[k + 1]);
    }
  }
  let i = 0,
    j = 0;
  while (i < a.length || j < b.length) {
    const k = i * width + j;
    if (a[i] === b[j]) {
      i++;
      j++;
    } else if (j === b.length || (i < a.length && grid[k + width] >= grid[k + 1])) removed.add(i++);
    else added.add(j++);
  }
  return { removed, added };
}
