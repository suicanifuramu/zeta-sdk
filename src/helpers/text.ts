/**
 * Small text utilities shared by the helper modules.
 *
 * This lives in its own module so that `plot-limits.ts` and `plugin-rules.ts` can
 * both use it without importing each other (which would create a runtime cycle:
 * the limit checks call the plugin validators, and the plugin validators need the
 * character counter).
 */

/**
 * Counts user-perceived characters (Unicode code points), exactly like the
 * reference editor's counters do. `Array.from` is used on purpose: `String.length`
 * counts UTF-16 code units, so an emoji would count as 2.
 *
 * `null`, `undefined` and `""` count as 0.
 *
 * @see zeta/src/lib/plot-limits.ts:countChars
 */
export function countChars(text: string | null | undefined): number {
  return text ? Array.from(text).length : 0;
}
