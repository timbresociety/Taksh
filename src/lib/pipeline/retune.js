// Moves a game's settings toward the hard or easy end, as each field's own higherIsHarder says.
const STEP = 0.25; // a quarter of a field's range is enough for a player to feel
export const timeOrSpeed = (field) => /^(ms|s|m\/s)/.test(field.unit);

export function retune(tuning, harder, fields) {
  const next = { ...tuning };
  for (const [key, field] of fields) {
    const toward = harder === field.higherIsHarder ? 1 : -1;
    const moved = tuning[key] + toward * STEP * (field.max - field.min);
    const inRange = Math.min(field.max, Math.max(field.min, moved));
    next[key] = field.whole ? Math.round(inRange) : Number(inRange.toFixed(3));
  }
  return next;
}
