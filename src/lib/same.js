/**
 * For setState: keeps the old value when the server sent the same again, so React has nothing to draw.
 * Pages read their list again whenever they are opened, and mostly nothing has changed.
 * @template T
 * @param {T} fresh
 * @returns {(old: any) => T}
 */
export function unlessSame(fresh) {
  return (old) => (old && JSON.stringify(old) === JSON.stringify(fresh) ? old : fresh);
}
