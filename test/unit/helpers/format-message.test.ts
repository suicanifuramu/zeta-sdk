import { describe, expect, it } from "vitest";
import { formatMessageText } from "../../../src/helpers/format-message.js";

/** Joins every token's text; must always reproduce the input. */
function joined(text: string): string {
  return formatMessageText(text)
    .map((token) => token.text)
    .join("");
}

describe("formatMessageText", () => {
  it("returns [] for empty input", () => {
    expect(formatMessageText("")).toEqual([]);
  });

  it("returns a single text token for plain text", () => {
    expect(formatMessageText("hello")).toEqual([
      { type: "text", text: "hello" },
    ]);
  });

  it("maps one asterisk to italic", () => {
    expect(formatMessageText("*abc*")).toEqual([{ type: "i", text: "abc" }]);
  });

  it("maps two asterisks to bold", () => {
    expect(formatMessageText("**abc**")).toEqual([{ type: "b", text: "abc" }]);
  });

  it("maps three asterisks to bold italic", () => {
    expect(formatMessageText("***abc***")).toEqual([
      { type: "bi", text: "abc" },
    ]);
  });

  it("keeps the surrounding text in separate tokens", () => {
    expect(formatMessageText("a *b* c")).toEqual([
      { type: "text", text: "a " },
      { type: "i", text: "b" },
      { type: "text", text: " c" },
    ]);
  });

  it("does not emphasize in the middle of a word", () => {
    expect(formatMessageText("a*b*c")).toEqual([
      { type: "text", text: "a*b*c" },
    ]);
  });

  it("requires trimmed content", () => {
    expect(formatMessageText("* abc*")).toEqual([
      { type: "text", text: "* abc*" },
    ]);
    expect(formatMessageText("*abc *")).toEqual([
      { type: "text", text: "*abc *" },
    ]);
  });

  it("rejects unmatched or mismatched runs", () => {
    expect(formatMessageText("*abc")).toEqual([
      { type: "text", text: "*abc" },
    ]);
    expect(formatMessageText("**abc*")).toEqual([
      { type: "text", text: "*" },
      { type: "i", text: "abc" },
    ]);
    expect(formatMessageText("****")).toEqual([{ type: "text", text: "****" }]);
    expect(formatMessageText("****abc****")).toEqual([
      { type: "text", text: "****abc****" },
    ]);
  });

  it("rejects content that contains an asterisk", () => {
    expect(formatMessageText("**a*b**")).toEqual([
      { type: "text", text: "**a*b**" },
    ]);
  });

  it("rejects a closing run that ends mid-word", () => {
    expect(formatMessageText("*a*b")).toEqual([{ type: "text", text: "*a*b" }]);
  });

  it("treats non-ASCII neighbours as word boundaries", () => {
    expect(formatMessageText("これは*重要*です")).toEqual([
      { type: "text", text: "これは" },
      { type: "i", text: "重要" },
      { type: "text", text: "です" },
    ]);
  });

  it("handles two adjacent emphasis runs", () => {
    expect(formatMessageText("*a* *b*")).toEqual([
      { type: "i", text: "a" },
      { type: "text", text: " " },
      { type: "i", text: "b" },
    ]);
  });

  it("drops the emphasis delimiters when tokens are joined", () => {
    expect(joined("*a*")).toBe("a");
    expect(joined("**abc**")).toBe("abc");
    expect(joined("a *b* c")).toBe("a b c");
  });

  it("keeps unparsed asterisks verbatim", () => {
    const samples = [
      "plain",
      "a*b*c",
      "**a*b**",
      "*a\n*",
      "***",
      "* *",
      "x *y z *w",
      "****abc****",
    ];
    for (const sample of samples) {
      expect(joined(sample)).toBe(sample);
    }
  });
});
