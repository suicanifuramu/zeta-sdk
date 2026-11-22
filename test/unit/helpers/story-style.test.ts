import { describe, expect, it } from "vitest";
import {
  INFO_BOX_CHARACTER_ITEM_OPTIONS,
  INFO_BOX_DATE_FORMAT_OPTIONS,
  INFO_BOX_SCENE_OPTIONS,
  STORYTELLING_STYLE_OPTIONS,
  STORY_DEVELOPMENT_STYLE_OPTIONS,
  STORY_DIFFICULTY_OPTIONS,
  STORY_MOOD_OPTIONS,
  STORY_PACING_OPTIONS,
  STORY_POV_OPTIONS,
  STORY_RESPONSE_LENGTH_OPTIONS,
  STORY_TENSE_OPTIONS,
  STYLE_PRESET_GROUPS,
  compactStylePreset,
  infoBoxCharacterItemLabel,
  infoBoxDateFormatLabel,
  infoBoxSceneLabel,
  storyMoodLabel,
  storySettingsFromDraft,
  storytellingStyleLabel,
  stylePresetLabel,
} from "../../../src/helpers/story-style.js";
import type {
  DraftCyoaSetting,
  DraftInfoBoxScene,
  DraftStylePreset,
} from "../../../src/types/creator.js";

describe("story style option lists", () => {
  it("difficulty values and labels", () => {
    expect(STORY_DIFFICULTY_OPTIONS).toEqual([
      { value: "EASY", label: "簡単" },
      { value: "NORMAL", label: "普通" },
      { value: "HARD", label: "難しい" },
      { value: "NIGHTMARE", label: "極限" },
    ]);
  });

  it("pacing values and labels", () => {
    expect(STORY_PACING_OPTIONS).toEqual([
      { value: "SLOW", label: "遅い" },
      { value: "NATURAL", label: "自然" },
      { value: "FAST", label: "速い" },
    ]);
  });

  it("pov values and labels", () => {
    expect(STORY_POV_OPTIONS).toEqual([
      { value: "FIRST_PERSON", label: "一人称" },
      { value: "SECOND_PERSON", label: "二人称" },
      { value: "THIRD_PERSON", label: "三人称" },
    ]);
  });

  it("tense values and labels", () => {
    expect(STORY_TENSE_OPTIONS).toEqual([
      { value: "PAST", label: "過去形" },
      { value: "PRESENT", label: "現在形" },
    ]);
  });

  it("responseLength values and labels", () => {
    expect(STORY_RESPONSE_LENGTH_OPTIONS).toEqual([
      { value: "SHORT", label: "短い" },
      { value: "LONG", label: "長い" },
      { value: "DYNAMIC", label: "自動" },
    ]);
  });

  it("developmentStyle values and labels", () => {
    expect(STORY_DEVELOPMENT_STYLE_OPTIONS).toEqual([
      { value: "DEFAULT", label: "基本" },
      { value: "DIALOGUE_FOCUSED", label: "会話多め" },
      { value: "ACTION_FOCUSED", label: "行動多め" },
    ]);
  });

  it("mood values and labels", () => {
    expect(STORY_MOOD_OPTIONS).toEqual([
      { value: "ROMANCE", label: "ロマンス" },
      { value: "HEALING", label: "癒し" },
      { value: "ANGST", label: "シリアス" },
      { value: "YANDERE", label: "ヤンデレ" },
      { value: "FANTASY", label: "ファンタジー" },
      { value: "ACTION", label: "アクション" },
      { value: "MYSTERY", label: "ミステリー" },
      { value: "HORROR", label: "ホラー" },
    ]);
  });

  it("storytelling values and labels", () => {
    expect(STORYTELLING_STYLE_OPTIONS).toEqual([
      { value: "JANE_AUSTEN", label: "恋愛心理小説" },
      { value: "DON_WINSLOW", label: "ハードボイルド" },
      { value: "HENRY_MILLER", label: "夜想文学" },
      { value: "LOUISA_MAY_ALCOTT", label: "温かな青春物語" },
      { value: "QUENTIN_TARANTINO", label: "アクション" },
      { value: "NISIO_ISIN", label: "ライトノベル" },
      { value: "STEPHEN_KING", label: "心理ホラー" },
    ]);
  });

  it("groups mirror SCALAR_GROUPS in order", () => {
    expect(STYLE_PRESET_GROUPS.map((group) => group.key)).toEqual([
      "difficulty",
      "pacing",
      "pov",
      "tense",
      "responseLength",
      "developmentStyle",
    ]);
    expect(STYLE_PRESET_GROUPS.map((group) => group.label)).toEqual([
      "難易度",
      "展開の速さ",
      "視点",
      "時制",
      "返答の長さ",
      "ストーリー展開",
    ]);
    expect(STYLE_PRESET_GROUPS[0]!.options).toBe(STORY_DIFFICULTY_OPTIONS);
    expect(STYLE_PRESET_GROUPS[1]!.options).toBe(STORY_PACING_OPTIONS);
    expect(STYLE_PRESET_GROUPS[2]!.options).toBe(STORY_POV_OPTIONS);
    expect(STYLE_PRESET_GROUPS[3]!.options).toBe(STORY_TENSE_OPTIONS);
    expect(STYLE_PRESET_GROUPS[4]!.options).toBe(
      STORY_RESPONSE_LENGTH_OPTIONS,
    );
    expect(STYLE_PRESET_GROUPS[5]!.options).toBe(
      STORY_DEVELOPMENT_STYLE_OPTIONS,
    );
  });

  it("info box scene options reuse SCENE_LABELS in default order", () => {
    expect(INFO_BOX_SCENE_OPTIONS).toEqual([
      { value: "DATE", label: "日付" },
      { value: "TIME", label: "時間" },
      { value: "LOCATION", label: "場所" },
      { value: "SITUATION", label: "状況" },
      { value: "WEATHER", label: "天気" },
    ]);
  });

  it("info box character item options reuse CHARACTER_ITEM_LABELS", () => {
    expect(INFO_BOX_CHARACTER_ITEM_OPTIONS).toEqual([
      { value: "MOOD", label: "気分" },
      { value: "CONDITION", label: "状態" },
      { value: "OUTFIT", label: "服装" },
      { value: "POSE", label: "ポーズ" },
      { value: "GOAL", label: "目標" },
      { value: "RELATIONSHIP", label: "関係性" },
      { value: "INVENTORY", label: "所持品" },
      { value: "INNER_THOUGHT", label: "本音" },
    ]);
  });

  it("date format options", () => {
    expect(INFO_BOX_DATE_FORMAT_OPTIONS).toEqual([
      { value: "DATE", label: "日付" },
      { value: "DAY_COUNT", label: "時間経過" },
    ]);
  });
});

describe("story style label lookups", () => {
  it("finds every scalar group label", () => {
    for (const group of STYLE_PRESET_GROUPS) {
      for (const option of group.options) {
        expect(stylePresetLabel(group.key, option.value)).toBe(option.label);
      }
    }
  });

  it("returns undefined for unknown values", () => {
    expect(stylePresetLabel("difficulty", "EXPERT")).toBeUndefined();
    expect(storyMoodLabel("SAD")).toBeUndefined();
    expect(storytellingStyleLabel("UNKNOWN_AUTHOR")).toBeUndefined();
    expect(infoBoxSceneLabel("UNKNOWN")).toBeUndefined();
    expect(infoBoxCharacterItemLabel("UNKNOWN")).toBeUndefined();
    expect(infoBoxDateFormatLabel("UNKNOWN")).toBeUndefined();
  });

  it("finds mood and storytelling labels", () => {
    expect(storyMoodLabel("YANDERE")).toBe("ヤンデレ");
    expect(storytellingStyleLabel("NISIO_ISIN")).toBe("ライトノベル");
  });

  it("finds info box labels", () => {
    expect(infoBoxSceneLabel("WEATHER")).toBe("天気");
    expect(infoBoxCharacterItemLabel("INNER_THOUGHT")).toBe("本音");
    expect(infoBoxDateFormatLabel("DAY_COUNT")).toBe("時間経過");
  });
});

describe("compactStylePreset", () => {
  it("drops undefined keys and keeps unknown ones", () => {
    const preset: DraftStylePreset = {
      difficulty: "HARD",
      pacing: undefined,
      moods: ["ROMANCE"],
      customFlag: true,
    };

    expect(compactStylePreset(preset)).toEqual({
      difficulty: "HARD",
      moods: ["ROMANCE"],
      customFlag: true,
    });
  });

  it("does not mutate the input", () => {
    const preset: DraftStylePreset = { difficulty: "EASY", pacing: undefined };
    compactStylePreset(preset);
    expect("pacing" in preset).toBe(true);
  });
});

describe("storySettingsFromDraft", () => {
  const settings = {
    stylePreset: { difficulty: "HARD", moods: ["ROMANCE"] },
    infoBoxSetting: {
      scenes: [{ type: "DATE", enabled: true, format: "DATE" }],
      characters: [{ type: "MOOD", enabled: true }],
    },
    cyoaSetting: { enabled: true, type: "DIALOGUE" },
  };

  it("returns all nulls for a missing draft", () => {
    expect(storySettingsFromDraft(null)).toEqual({
      stylePreset: null,
      infoBoxSetting: null,
      cyoaSetting: null,
    });
    expect(storySettingsFromDraft(undefined)).toEqual({
      stylePreset: null,
      infoBoxSetting: null,
      cyoaSetting: null,
    });
  });

  it("returns all nulls for a draft without settings", () => {
    expect(storySettingsFromDraft({ name: "plot" })).toEqual({
      stylePreset: null,
      infoBoxSetting: null,
      cyoaSetting: null,
    });
  });

  it("returns the three raw values", () => {
    expect(storySettingsFromDraft(settings)).toEqual(settings);
  });

  it("treats non-object values as null like normalizeDraft", () => {
    expect(
      storySettingsFromDraft({
        stylePreset: [],
        infoBoxSetting: "nope",
        cyoaSetting: 42,
      }),
    ).toEqual({
      stylePreset: null,
      infoBoxSetting: null,
      cyoaSetting: null,
    });
  });
});

describe("story style types", () => {
  it("accepts the known unions and keeps storytellingStyle open", () => {
    const preset: DraftStylePreset = {
      difficulty: "NIGHTMARE",
      pacing: "FAST",
      pov: "THIRD_PERSON",
      tense: "PRESENT",
      responseLength: "DYNAMIC",
      developmentStyle: "ACTION_FOCUSED",
      moods: ["ROMANCE", "HORROR"],
      storytellingStyle: "STEPHEN_KING",
    };
    expect(preset.moods).toHaveLength(2);

    const future: DraftStylePreset = {
      storytellingStyle: "SOME_FUTURE_STYLE",
    };
    expect(future.storytellingStyle).toBe("SOME_FUTURE_STYLE");

    const scene: DraftInfoBoxScene = {
      type: "DATE",
      enabled: true,
      format: "DAY_COUNT",
    };
    expect(scene.format).toBe("DAY_COUNT");

    const cyoa: DraftCyoaSetting = { enabled: true, type: "DIALOGUE" };
    expect(cyoa.type).toBe("DIALOGUE");
  });

  it("rejects an unknown difficulty at compile time", () => {
    const invalid: DraftStylePreset = {
      // @ts-expect-error "EXPERT" is not a StoryDifficulty
      difficulty: "EXPERT",
    };
    expect(invalid).toBeDefined();
  });
});
