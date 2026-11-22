/**
 * Parser for the light emphasis the reference message renderer supports.
 *
 * The reference file returns React nodes (`<b>`, `<i>`); this port returns plain
 * tokens that any renderer can consume.
 *
 * @see zeta/src/lib/format-message.tsx:formatMessageText
 */

/**
 * Kind of a {@link MessageTextToken}: plain text, bold, italic or both.
 *
 * @see zeta/src/lib/format-message.tsx:formatMessageText
 */
export type MessageTextTokenType = "text" | "b" | "i" | "bi";

/**
 * One piece of formatted message text.
 *
 * @see zeta/src/lib/format-message.tsx:formatMessageText
 */
export interface MessageTextToken {
  type: MessageTextTokenType;
  text: string;
}

/** True for `[A-Za-z0-9]`; used for the word boundaries around `*` runs. */
function isWordChar(c: string | undefined): boolean {
  return c !== undefined && /[A-Za-z0-9]/.test(c);
}

/** An emphasis run must not start in the middle of a word. */
function leftBoundary(text: string, index: number): boolean {
  if (index === 0) return true;
  return !isWordChar(text[index - 1]);
}

/** An emphasis run must not end in the middle of a word. */
function rightBoundary(text: string, after: number): boolean {
  if (after >= text.length) return true;
  return !isWordChar(text[after]);
}

interface EmphasisNode {
  type: "b" | "i" | "bi";
  text: string;
  /** Index just past the closing `*` run. */
  end: number;
}

/**
 * Tries to read `*bold*`, `**italic**` or `***bold italic***` starting at `index`.
 *
 * Rules (identical to the reference): a run of 1-3 asterisks needs a matching run
 * of the same length, the content must be non-empty, must not contain `*`, must not
 * start or end with whitespace, and both runs must sit on a word boundary.
 */
function tryEmphasis(text: string, index: number): EmphasisNode | null {
  if (!leftBoundary(text, index)) return null;
  let runLength = 0;
  while (
    index + runLength < text.length &&
    text[index + runLength] === "*" &&
    runLength < 3
  ) {
    runLength += 1;
  }
  const contentStart = index + runLength;
  if (contentStart >= text.length) return null;

  let search = contentStart;
  while (search < text.length) {
    const starIndex = text.indexOf("*", search);
    if (starIndex === -1) break;
    let closeLength = 0;
    while (
      starIndex + closeLength < text.length &&
      text[starIndex + closeLength] === "*"
    ) {
      closeLength += 1;
    }
    if (closeLength !== runLength) {
      search = starIndex + closeLength;
      continue;
    }
    const content = text.slice(contentStart, starIndex);
    if (
      content.length === 0 ||
      content.includes("*") ||
      /^\s|\s$/.test(content)
    ) {
      search = starIndex + closeLength;
      continue;
    }
    if (!rightBoundary(text, starIndex + closeLength)) {
      search = starIndex + closeLength;
      continue;
    }
    const type = runLength === 3 ? "bi" : runLength === 2 ? "b" : "i";
    return { type, text: content, end: starIndex + closeLength };
  }
  return null;
}

/**
 * Splits a message into plain-text and emphasis tokens.
 *
 * Adjacent characters that are not part of an emphasis run are merged into a single
 * `text` token, so joining every token's `text` reproduces the input exactly.
 *
 * Unlike the reference (which returns `null` for empty input), this returns an empty
 * array, so callers can map over the result without a null check.
 *
 * @see zeta/src/lib/format-message.tsx:formatMessageText
 */
export function formatMessageText(text: string): MessageTextToken[] {
  if (!text) return [];
  const tokens: MessageTextToken[] = [];
  let buffer = "";
  let index = 0;
  while (index < text.length) {
    if (text[index] === "*") {
      const emphasis = tryEmphasis(text, index);
      if (emphasis) {
        if (buffer) {
          tokens.push({ type: "text", text: buffer });
          buffer = "";
        }
        tokens.push({ type: emphasis.type, text: emphasis.text });
        index = emphasis.end;
        continue;
      }
    }
    buffer += text[index];
    index += 1;
  }
  if (buffer) tokens.push({ type: "text", text: buffer });
  return tokens;
}
