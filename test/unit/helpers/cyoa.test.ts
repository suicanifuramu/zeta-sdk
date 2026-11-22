import { describe, expect, it } from "vitest";
import {
  getActiveCyoaChoices,
  getCyoaSignature,
} from "../../../src/helpers/cyoa.js";
import type { CyoaChoice } from "../../../src/types/index.js";

describe("getActiveCyoaChoices", () => {
  it("returns [] for no messages", () => {
    expect(getActiveCyoaChoices([])).toEqual([]);
  });

  it("returns [] when no message carries choices", () => {
    expect(
      getActiveCyoaChoices([
        { sender: { type: "USER" } },
        { sender: { type: "BOT" }, cyoa: { choices: [] } },
      ]),
    ).toEqual([]);
  });

  it("normalizes title and trims text", () => {
    expect(
      getActiveCyoaChoices([
        { sender: { type: "USER" } },
        {
          sender: { type: "BOT" },
          cyoa: {
            choices: [
              { title: "行く", text: "  扉を開ける  " },
              { text: " 戻る " },
              { title: "空", text: "   " },
            ],
          },
        },
      ]),
    ).toEqual([
      { title: "行く", text: "扉を開ける" },
      { title: null, text: "戻る" },
    ]);
  });

  it("ignores choices from before the last user message", () => {
    const messages = [
      {
        sender: { type: "BOT" },
        cyoa: { choices: [{ text: "古い選択肢" }] },
      },
      { sender: { type: "USER" } },
      { sender: { type: "BOT" }, cyoa: { choices: [{ text: "新しい選択肢" }] } },
    ];
    expect(getActiveCyoaChoices(messages)).toEqual([
      { title: null, text: "新しい選択肢" },
    ]);
  });

  it("returns [] when the last message is the user's", () => {
    expect(
      getActiveCyoaChoices([
        { sender: { type: "BOT" }, cyoa: { choices: [{ text: "a" }] } },
        { sender: { type: "USER" } },
      ]),
    ).toEqual([]);
  });

  it("keeps scanning backwards past empty choice lists in the current turn", () => {
    expect(
      getActiveCyoaChoices([
        { sender: { type: "USER" } },
        {
          sender: { type: "BOT" },
          cyoa: { choices: [{ text: "2番目の選択" }] },
        },
        { sender: { type: "BOT" }, cyoa: { choices: [] } },
        { sender: { type: "BOT" } },
      ]),
    ).toEqual([{ title: null, text: "2番目の選択" }]);
  });

  it("treats an intro as a live turn when there is no user message", () => {
    expect(
      getActiveCyoaChoices([
        { sender: { type: "BOT" }, cyoa: { choices: [{ text: "はじめる" }] } },
      ]),
    ).toEqual([{ title: null, text: "はじめる" }]);
  });

  it("drops nullish entries at runtime", () => {
    const messages = [
      {
        sender: { type: "BOT" },
        cyoa: { choices: [null, { text: "ok" }] },
      },
    ] as unknown as Parameters<typeof getActiveCyoaChoices>[0];
    expect(getActiveCyoaChoices(messages)).toEqual([
      { title: null, text: "ok" },
    ]);
  });
});

describe("getCyoaSignature", () => {
  it("joins texts with a NUL separator", () => {
    expect(
      getCyoaSignature([
        { title: null, text: "a" },
        { title: "t", text: "b" },
      ]),
    ).toBe("a\u0000b");
  });

  it("is empty for an empty list and ignores titles", () => {
    expect(getCyoaSignature([])).toBe("");
    const choices: CyoaChoice[] = [{ title: "same", text: "x" }];
    expect(getCyoaSignature(choices)).toBe("x");
  });
});
