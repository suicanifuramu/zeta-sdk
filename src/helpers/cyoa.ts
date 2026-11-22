import type { CyoaChoice } from "../types/index.js";

/**
 * The parts of a message the CYOA helpers read. `RuntimeMessage` satisfies this
 * shape, so callers do not need a cast.
 *
 * @see zeta/src/lib/cyoa.ts:getActiveCyoaChoices
 */
export interface CyoaMessageLike {
  sender?: { type?: string } | null;
  cyoa?: { choices?: CyoaChoice[] | null } | null;
}

/**
 * Returns the Choose-Your-Own-Adventure choices the user can still act on.
 *
 * Newer Zeta API builds attach `cyoa.choices` to individual BOT messages (including
 * the last intro message). Choices are only live while they belong to the newest
 * turn, so anything older than the last USER message is stale and ignored.
 *
 * The newest message that carries a non-empty choice list wins. Entries are
 * normalized to `{ title: choice.title ?? null, text: choice.text.trim() }` and
 * entries whose text is empty after trimming are dropped.
 *
 * @see zeta/src/lib/cyoa.ts:getActiveCyoaChoices
 */
export function getActiveCyoaChoices(
  messages: readonly CyoaMessageLike[],
): CyoaChoice[] {
  if (!Array.isArray(messages) || messages.length === 0) return [];

  let lastUserIndex = -1;
  for (let i = messages.length - 1; i >= 0; i -= 1) {
    if (messages[i]?.sender?.type === "USER") {
      lastUserIndex = i;
      break;
    }
  }

  for (let i = messages.length - 1; i > lastUserIndex; i -= 1) {
    const choices = messages[i]?.cyoa?.choices;
    if (!Array.isArray(choices) || choices.length === 0) continue;

    return choices
      .filter((choice): choice is CyoaChoice => Boolean(choice))
      .map((choice) => ({
        title: choice.title ?? null,
        text: typeof choice.text === "string" ? choice.text.trim() : "",
      }))
      .filter((choice) => choice.text.length > 0);
  }

  return [];
}

/**
 * Stable signature of a choice set, so callers can reset recommendation paging
 * when the choices change. Texts are joined with `"\u0000"`.
 *
 * @see zeta/src/lib/cyoa.ts:getCyoaSignature
 */
export function getCyoaSignature(choices: readonly CyoaChoice[]): string {
  return choices.map((choice) => choice.text).join("\u0000");
}
