import { describe, expect, it } from "vitest";
import { ZetaError, ZetaValidationError } from "../../../src/core/errors.js";
import {
  CYOA_TYPE_OPTIONS,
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
  assertPlotStorySettings,
  compactStylePreset,
  cyoaTypeLabel,
  infoBoxCharacterItemLabel,
  infoBoxDateFormatLabel,
  infoBoxSceneLabel,
  storyMoodLabel,
  storySettingsFromDraft,
  storytellingStyleLabel,
  stylePresetLabel,
  validatePlotStorySettings,
} from "../../../src/helpers/story-style.js";
import type {
  CreatorPlotStatus,
  DraftCyoaSetting,
  DraftInfoBoxScene,
  DraftStylePreset,
  PlotStorySettings,
} from "../../../src/types/creator.js";
import type { ReviewState } from "../../../src/types/plugins.js";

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
      { value: "FAST", label: "速い" },
      { value: "NATURAL", label: "自然" },
      { value: "SLOW", label: "遅い" },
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

  it("responseLength values and labels, including MEDIUM", () => {
    expect(STORY_RESPONSE_LENGTH_OPTIONS).toEqual([
      { value: "SHORT", label: "短い" },
      { value: "MEDIUM", label: "中間" },
      { value: "LONG", label: "長い" },
      { value: "DYNAMIC", label: "自動" },
    ]);
  });

  it("developmentStyle values and labels", () => {
    expect(STORY_DEVELOPMENT_STYLE_OPTIONS).toEqual([
      { value: "DIALOGUE_FOCUSED", label: "会話多め" },
      { value: "DEFAULT", label: "基本" },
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

  it("storytelling values and labels, including JK_ROWLING", () => {
    expect(STORYTELLING_STYLE_OPTIONS).toEqual([
      { value: "JANE_AUSTEN", label: "恋愛心理小説" },
      { value: "DON_WINSLOW", label: "ハードボイルド" },
      { value: "HENRY_MILLER", label: "夜想文学" },
      { value: "LOUISA_MAY_ALCOTT", label: "温かな青春物語" },
      { value: "QUENTIN_TARANTINO", label: "アクション" },
      { value: "JK_ROWLING", label: "王道ファンタジー" },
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

  it("info box scene options reuse SCENE_LABELS in enum order", () => {
    expect(INFO_BOX_SCENE_OPTIONS).toEqual([
      { value: "DATE", label: "日付" },
      { value: "TIME", label: "時間" },
      { value: "LOCATION", label: "場所" },
      { value: "WEATHER", label: "天気" },
      { value: "SITUATION", label: "状況" },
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
      { value: "INNER_THOUGHT", label: "本音" },
      { value: "INVENTORY", label: "所持品" },
    ]);
  });

  it("date format options", () => {
    expect(INFO_BOX_DATE_FORMAT_OPTIONS).toEqual([
      { value: "DATE", label: "年月日" },
      { value: "DAY_COUNT", label: "時間経過" },
    ]);
  });

  it("CYOA type options", () => {
    expect(CYOA_TYPE_OPTIONS).toEqual([
      { value: "DIALOGUE", label: "文章型" },
      { value: "KEYWORD", label: "キーワード型" },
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
  });

  it("rejects an unknown date format at compile time", () => {
    // @ts-expect-error "UNKNOWN" is not an InfoBoxDateFormat
    expect(infoBoxDateFormatLabel("UNKNOWN")).toBeUndefined();
  });

  it("finds mood and storytelling labels", () => {
    expect(storyMoodLabel("YANDERE")).toBe("ヤンデレ");
    expect(storytellingStyleLabel("NISIO_ISIN")).toBe("ライトノベル");
    expect(storytellingStyleLabel("JK_ROWLING")).toBe("王道ファンタジー");
  });

  it("finds info box and CYOA labels", () => {
    expect(infoBoxSceneLabel("WEATHER")).toBe("天気");
    expect(infoBoxCharacterItemLabel("INNER_THOUGHT")).toBe("本音");
    expect(infoBoxDateFormatLabel("DAY_COUNT")).toBe("時間経過");
    expect(cyoaTypeLabel("KEYWORD")).toBe("キーワード型");
  });
});

describe("compactStylePreset", () => {
  it("drops undefined keys", () => {
    const preset: DraftStylePreset = {
      difficulty: "HARD",
      pacing: undefined,
      moods: ["ROMANCE"],
    };

    expect(compactStylePreset(preset)).toEqual({
      difficulty: "HARD",
      moods: ["ROMANCE"],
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
  } satisfies PlotStorySettings;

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

const VALID_SETTINGS = {
  stylePreset: {
    difficulty: "NIGHTMARE",
    pacing: "FAST",
    pov: "THIRD_PERSON",
    tense: "PRESENT",
    responseLength: "MEDIUM",
    developmentStyle: "ACTION_FOCUSED",
    moods: ["ROMANCE", "HORROR"],
    storytellingStyle: "JK_ROWLING",
  },
  infoBoxSetting: {
    scenes: [
      { type: "DATE", enabled: true, format: "DAY_COUNT" },
      { type: "WEATHER", enabled: false },
    ],
    characters: [{ type: "INNER_THOUGHT", enabled: true }],
  },
  cyoaSetting: { enabled: true, type: "KEYWORD" },
} satisfies PlotStorySettings;

describe("validatePlotStorySettings", () => {
  it("accepts a complete valid payload and the null sections", () => {
    expect(validatePlotStorySettings(VALID_SETTINGS)).toEqual([]);
    expect(validatePlotStorySettings(null)).toEqual([]);
    expect(validatePlotStorySettings(undefined)).toEqual([]);
    expect(
      validatePlotStorySettings({
        stylePreset: null,
        infoBoxSetting: null,
        cyoaSetting: null,
      }),
    ).toEqual([]);
  });

  it("accepts a partial payload", () => {
    expect(
      validatePlotStorySettings({ stylePreset: { difficulty: "EASY" } }),
    ).toEqual([]);
    expect(
      validatePlotStorySettings({ stylePreset: { storytellingStyle: null } }),
    ).toEqual([]);
  });

  it("rejects non-object payloads", () => {
    expect(validatePlotStorySettings([])).toEqual([
      "settings: expected an object",
    ]);
    expect(validatePlotStorySettings("nope")).toEqual([
      "settings: expected an object",
    ]);
  });

  it("names an unknown difficulty value", () => {
    const issues = validatePlotStorySettings({
      stylePreset: { difficulty: "EXPERT" },
    });
    expect(issues).toHaveLength(1);
    expect(issues[0]).toContain("stylePreset.difficulty");
    expect(issues[0]).toContain('"EXPERT"');
    expect(issues[0]).toContain("EASY, NORMAL, HARD, NIGHTMARE");
  });

  it("rejects an unknown stylePreset key", () => {
    const issues = validatePlotStorySettings({
      stylePreset: { customFlag: true },
    });
    expect(issues).toHaveLength(1);
    expect(issues[0]).toContain("stylePreset.customFlag");
    expect(issues[0]).toContain("unknown key");
    expect(issues[0]).toContain("storytellingStyle");
  });

  it("rejects unknown moods, response lengths and storytelling styles", () => {
    const issues = validatePlotStorySettings({
      stylePreset: {
        moods: ["ROMANCE", "SAD"],
        responseLength: "TINY",
        storytellingStyle: "UNKNOWN_AUTHOR",
      },
    });
    expect(issues).toHaveLength(3);
    expect(issues.join("\n")).toContain("stylePreset.moods[1]");
    expect(issues.join("\n")).toContain('"SAD"');
    expect(issues.join("\n")).toContain("stylePreset.responseLength");
    expect(issues.join("\n")).toContain('"TINY"');
    expect(issues.join("\n")).toContain("stylePreset.storytellingStyle");
    expect(issues.join("\n")).toContain('"UNKNOWN_AUTHOR"');
  });

  it("rejects unknown scene types and date formats", () => {
    const issues = validatePlotStorySettings({
      infoBoxSetting: {
        scenes: [
          { type: "COLOR", enabled: true },
          { type: "DATE", enabled: true, format: "RELATIVE" },
        ],
        characters: [],
      },
    });
    expect(issues).toHaveLength(2);
    expect(issues.join("\n")).toContain("infoBoxSetting.scenes[0].type");
    expect(issues.join("\n")).toContain('"COLOR"');
    expect(issues.join("\n")).toContain("infoBoxSetting.scenes[1].format");
    expect(issues.join("\n")).toContain('"RELATIVE"');
  });

  it("rejects unknown character item types and bad row shapes", () => {
    const issues = validatePlotStorySettings({
      infoBoxSetting: {
        scenes: [{ type: "DATE", enabled: "yes" }],
        characters: [{ type: "AGE", enabled: true }],
      },
    });
    expect(issues).toHaveLength(2);
    expect(issues.join("\n")).toContain("infoBoxSetting.scenes[0].enabled");
    expect(issues.join("\n")).toContain("infoBoxSetting.characters[0].type");
    expect(issues.join("\n")).toContain('"AGE"');
  });

  it("rejects unknown keys on infoBoxSetting and its rows", () => {
    const issues = validatePlotStorySettings({
      infoBoxSetting: {
        scenes: [{ type: "DATE", enabled: true, extra: 1 }],
        characters: [{ type: "MOOD", enabled: true, extra: 1 }],
        extra: 1,
      },
    });
    expect(issues).toHaveLength(3);
    expect(issues.join("\n")).toContain("infoBoxSetting.extra");
    expect(issues.join("\n")).toContain("infoBoxSetting.scenes[0].extra");
    expect(issues.join("\n")).toContain("infoBoxSetting.characters[0].extra");
  });

  it("rejects unknown CYOA types and keys", () => {
    const issues = validatePlotStorySettings({
      cyoaSetting: { enabled: true, type: "FREETEXT", extra: 1 },
    });
    expect(issues).toHaveLength(2);
    expect(issues.join("\n")).toContain("cyoaSetting.extra");
    expect(issues.join("\n")).toContain("cyoaSetting.type");
    expect(issues.join("\n")).toContain('"FREETEXT"');
    expect(issues.join("\n")).toContain("DIALOGUE, KEYWORD");
  });
});

describe("assertPlotStorySettings", () => {
  it("does nothing for valid settings", () => {
    expect(() => assertPlotStorySettings(VALID_SETTINGS)).not.toThrow();
    expect(() => assertPlotStorySettings(null)).not.toThrow();
  });

  it("throws ZetaValidationError with every issue", () => {
    let error: unknown;
    try {
      assertPlotStorySettings({
        stylePreset: { difficulty: "EXPERT" },
        cyoaSetting: { enabled: true, type: "FREETEXT" },
      });
    } catch (caught) {
      error = caught;
    }

    expect(error).toBeInstanceOf(ZetaValidationError);
    expect(error).toBeInstanceOf(ZetaError);
    const validation = error as ZetaValidationError;
    expect(validation.issues).toHaveLength(2);
    expect(validation.issues.join("\n")).toContain("stylePreset.difficulty");
    expect(validation.message).toContain("stylePreset.difficulty");
    expect(validation.message).toContain("cyoaSetting.type");
  });
});

describe("story style types", () => {
  it("accepts every closed union", () => {
    const preset: DraftStylePreset = {
      difficulty: "NIGHTMARE",
      pacing: "FAST",
      pov: "THIRD_PERSON",
      tense: "PRESENT",
      responseLength: "MEDIUM",
      developmentStyle: "ACTION_FOCUSED",
      moods: ["ROMANCE", "HORROR"],
      storytellingStyle: "STEPHEN_KING",
    };
    expect(preset.moods).toHaveLength(2);

    const scene: DraftInfoBoxScene = {
      type: "DATE",
      enabled: true,
      format: "DAY_COUNT",
    };
    expect(scene.format).toBe("DAY_COUNT");

    const cyoa: DraftCyoaSetting = { enabled: true, type: "KEYWORD" };
    expect(cyoa.type).toBe("KEYWORD");

    const status: CreatorPlotStatus = "HARD_DELETED";
    const review: ReviewState = "REJECTED";
    expect(status).toBe("HARD_DELETED");
    expect(review).toBe("REJECTED");
  });

  it("rejects unknown closed-union values at compile time", () => {
    const invalid: DraftStylePreset = {
      // @ts-expect-error "EXPERT" is not a StoryDifficulty
      difficulty: "EXPERT",
    };
    expect(invalid).toBeDefined();

    const future: DraftStylePreset = {
      // @ts-expect-error the storytelling list is closed
      storytellingStyle: "SOME_FUTURE_STYLE",
    };
    expect(future).toBeDefined();

    const scene: DraftInfoBoxScene = {
      // @ts-expect-error "COLOR" is not an InfoBoxSceneType
      type: "COLOR",
      enabled: true,
    };
    expect(scene).toBeDefined();

    const badFormat: DraftInfoBoxScene = {
      type: "DATE",
      enabled: true,
      // @ts-expect-error "RELATIVE" is not an InfoBoxDateFormat
      format: "RELATIVE",
    };
    expect(badFormat).toBeDefined();

    const badCyoa: DraftCyoaSetting = {
      enabled: true,
      // @ts-expect-error "FREETEXT" is not a CyoaType
      type: "FREETEXT",
    };
    expect(badCyoa).toBeDefined();

    const unknownKey: DraftStylePreset = {
      // @ts-expect-error DraftStylePreset has no index signature
      customFlag: true,
    };
    expect(unknownKey).toBeDefined();

    // @ts-expect-error CreatorPlotStatus is closed
    const badStatus: CreatorPlotStatus = "ARCHIVED";
    expect(badStatus).toBe("ARCHIVED");

    // @ts-expect-error ReviewState is closed
    const badReview: ReviewState = "PENDING";
    expect(badReview).toBe("PENDING");
  });
});
