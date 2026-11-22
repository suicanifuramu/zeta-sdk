import { describe, expect, it } from "vitest";
import {
  CHARACTER_ITEM_LABELS,
  SCENE_LABELS,
  isInfoBoxContent,
  shouldShowSpeakerAvatar,
} from "../../../src/helpers/info-box.js";
import type { ContentItem } from "../../../src/types/index.js";

describe("isInfoBoxContent", () => {
  it("accepts INFO_BOX items with a characters array", () => {
    const item: ContentItem = {
      type: "INFO_BOX",
      characters: [{ name: "アリス", items: [{ label: "気分", value: "上機嫌" }] }],
      scenes: [],
    };
    expect(isInfoBoxContent(item)).toBe(true);
  });

  it("rejects INFO_BOX items without a characters array", () => {
    expect(isInfoBoxContent({ type: "INFO_BOX" })).toBe(false);
    expect(
      isInfoBoxContent({
        type: "INFO_BOX",
        characters: undefined,
      }),
    ).toBe(false);
  });

  it("rejects other types, even with characters", () => {
    expect(
      isInfoBoxContent({
        type: "TEXT",
        characters: [{ name: "a", items: [] }],
      }),
    ).toBe(false);
    expect(isInfoBoxContent({})).toBe(false);
  });
});

describe("shouldShowSpeakerAvatar", () => {
  it("shows an avatar whenever a speaker is named while streaming", () => {
    expect(
      shouldShowSpeakerAvatar({ position: "RIGHT", speakerName: "アリス" }, true),
    ).toBe(true);
    expect(
      shouldShowSpeakerAvatar({ position: "LEFT", speakerName: "アリス" }, true),
    ).toBe(true);
  });

  it("hides the avatar of RIGHT-positioned items once settled", () => {
    expect(
      shouldShowSpeakerAvatar(
        { position: "RIGHT", speakerName: "アリス" },
        false,
      ),
    ).toBe(false);
    expect(
      shouldShowSpeakerAvatar({ position: "LEFT", speakerName: "アリス" }, false),
    ).toBe(true);
    expect(shouldShowSpeakerAvatar({ speakerName: "アリス" }, false)).toBe(true);
  });

  it("hides the avatar when no speaker is named", () => {
    expect(shouldShowSpeakerAvatar({ position: "LEFT" }, true)).toBe(false);
    expect(shouldShowSpeakerAvatar({ position: "LEFT" }, false)).toBe(false);
    expect(shouldShowSpeakerAvatar({ position: "LEFT", speakerName: "" }, true)).toBe(
      false,
    );
  });
});

describe("info box labels", () => {
  it("maps every scene enum to its Japanese label", () => {
    expect(SCENE_LABELS).toEqual({
      DATE: "日付",
      TIME: "時間",
      LOCATION: "場所",
      SITUATION: "状況",
      WEATHER: "天気",
    });
  });

  it("maps every character item enum to its Japanese label", () => {
    expect(CHARACTER_ITEM_LABELS).toEqual({
      MOOD: "気分",
      CONDITION: "状態",
      OUTFIT: "服装",
      POSE: "ポーズ",
      GOAL: "目標",
      RELATIONSHIP: "関係性",
      INVENTORY: "所持品",
      INNER_THOUGHT: "本音",
    });
  });
});
