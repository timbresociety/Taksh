// Counts requests in a fixed window, for each visitor and for everyone together. It lives in this
// server's memory, which is enough to stop one person, and the model's own daily cap stops the rest.
export function createLimit({ each, all, windowMs, now = Date.now }) {
  let started = now();
  let total = 0;
  const counts = new Map();
  return (visitor) => {
    if (now() - started >= windowMs) {
      started = now();
      total = 0;
      counts.clear();
    }
    const count = (counts.get(visitor) ?? 0) + 1;
    if (count > each || total >= all) return false;
    counts.set(visitor, count);
    total += 1;
    return true;
  };
}
