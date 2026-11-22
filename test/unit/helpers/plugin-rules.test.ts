import { describe, expect, it } from "vitest";
import { getPlotLimits } from "../../../src/helpers/plot-limits.js";
import {
  BGM_MAX_TRACKS,
  BGM_USAGE_MAX,
  DEDICATED_PLUGIN_IDS,
  FORBIDDEN_NAME_CHARS,
  FORBIDDEN_NAME_MESSAGE,
  HUD_CAPACITY,
  HUD_FULL_MESSAGE,
  HUD_SLOTS,
  NO_CONFIG_PLUGIN_IDS,
  NO_EDITOR_PLUGIN_IDS,
  RELATIONSHIP_VALUES,
  hasPhoneWallpaper,
  hudSlotsUsed,
  pluginDefaultValue,
  validateBgmTracks,
  validateBgmValue,
  validatePluginValue,
  withPluginEntry,
  type PluginRuleContext,
} from "../../../src/helpers/plugin-rules.js";

const limits = getPlotLimits("JAPANESE");

const ctx: PluginRuleContext = {
  limits,
  characters: [
    { id: "c1", name: "アリス" },
    { id: "c2", name: "ボブ" },
  ],
  chatProfileIds: ["p1", "p2"],
};

describe("plugin constants", () => {
  it("matches the reference lists", () => {
    expect(DEDICATED_PLUGIN_IDS).toEqual(["bgm", "event-cut"]);
    expect(NO_CONFIG_PLUGIN_IDS).toEqual([
      "character-diary",
      "ending",
      "zetagram",
      "cartoonify",
      "dream",
    ]);
    expect(NO_EDITOR_PLUGIN_IDS).toEqual(["ghost-chat", "dating-show"]);
    expect(HUD_SLOTS).toEqual({
      clock: 1,
      quest: 2,
      "idol-survival": 4,
      "dating-show": 1,
    });
    expect(HUD_CAPACITY).toBe(4);
    expect(HUD_FULL_MESSAGE).toBe(
      "画面上部の枠は最大4つです。ほかのプラグインをオフにするとオンにできます。",
    );
    expect(BGM_MAX_TRACKS).toBe(12);
    expect(BGM_USAGE_MAX).toBe(120);
    expect(RELATIONSHIP_VALUES).toEqual(["LOVERS", "UNREQUITED_LOVE"]);
  });

  it("rejects double quotes and angle brackets in names", () => {
    expect(FORBIDDEN_NAME_CHARS.test('a"b')).toBe(true);
    expect(FORBIDDEN_NAME_CHARS.test("a<b")).toBe(true);
    expect(FORBIDDEN_NAME_CHARS.test("a>b")).toBe(true);
    expect(FORBIDDEN_NAME_CHARS.test("a'b")).toBe(false);
    expect(FORBIDDEN_NAME_MESSAGE).toBe(
      'ダブルクォーテーションと不等号(", <, >)は使用できません',
    );
  });
});

describe("pluginDefaultValue", () => {
  it("returns undefined for dedicated plugins", () => {
    expect(pluginDefaultValue("bgm")).toBeUndefined();
    expect(pluginDefaultValue("event-cut")).toBeUndefined();
  });

  it("returns the documented objects", () => {
    expect(pluginDefaultValue("dice")).toEqual({
      frequency: "DECISIVE",
      themeId: "default",
    });
    expect(pluginDefaultValue("message")).toEqual({
      initialContactCharacterIds: [],
    });
    expect(pluginDefaultValue("rank-chart")).toEqual({
      title: "",
      ranks: [
        { name: "", description: "", members: [] },
        { name: "", description: "", members: [] },
      ],
    });
    expect(pluginDefaultValue("live-chat")).toEqual({ entries: [] });
    expect(pluginDefaultValue("clock")).toEqual({
      showYear: true,
      showMonthDay: true,
      showWeekday: true,
      showTime: true,
      initialDate: "2026-01-01",
      initialTime: "09:00",
    });
    expect(pluginDefaultValue("quest")).toEqual({ initialQuests: [] });
    expect(pluginDefaultValue("anonymous-board")).toEqual({ boardName: "" });
    expect(pluginDefaultValue("phone-peek")).toEqual({
      targetCharacterIds: [],
      wallpaperByCharacterId: {},
    });
    expect(pluginDefaultValue("sudden_event")).toEqual({ triggerSituations: [] });
    expect(pluginDefaultValue("relationship-chart")).toEqual({
      relationships: [],
    });
  });

  it("returns {} for unknown and no-config plugins", () => {
    expect(pluginDefaultValue("unknown-plugin")).toEqual({});
    expect(pluginDefaultValue("dream")).toEqual({});
  });
});

describe("validatePluginValue: shared behaviour", () => {
  it("never rejects unknown or no-config plugins", () => {
    expect(validatePluginValue("unknown", { anything: true }, ctx)).toBeNull();
    expect(validatePluginValue("dream", "not-an-object", ctx)).toBeNull();
  });

  it("rejects non-object values of known plugins", () => {
    for (const id of [
      "dice",
      "message",
      "rank-chart",
      "live-chat",
      "clock",
      "quest",
      "anonymous-board",
      "phone-peek",
      "sudden_event",
      "relationship-chart",
    ]) {
      expect(validatePluginValue(id, null, ctx)).toBe("設定が正しくありません");
    }
  });
});

describe("validatePluginValue: dice", () => {
  it("accepts ALWAYS and DECISIVE", () => {
    expect(validatePluginValue("dice", { frequency: "ALWAYS" }, ctx)).toBeNull();
    expect(
      validatePluginValue("dice", { frequency: "DECISIVE", themeId: "x" }, ctx),
    ).toBeNull();
  });

  it("rejects a missing or unknown frequency", () => {
    expect(validatePluginValue("dice", {}, ctx)).toBe("頻度を選択してください");
    expect(validatePluginValue("dice", { frequency: "SOMETIMES" }, ctx)).toBe(
      "頻度を選択してください",
    );
  });
});

describe("validatePluginValue: message", () => {
  it("requires at least one existing character", () => {
    expect(
      validatePluginValue(
        "message",
        { initialContactCharacterIds: ["c1"] },
        ctx,
      ),
    ).toBeNull();
    expect(
      validatePluginValue("message", { initialContactCharacterIds: [] }, ctx),
    ).toBe("基本の連絡先を1人以上指定してください");
    expect(
      validatePluginValue(
        "message",
        { initialContactCharacterIds: ["nope"] },
        ctx,
      ),
    ).toBe("存在しないキャラクターが含まれています");
    expect(
      validatePluginValue("message", { initialContactCharacterIds: [1] }, ctx),
    ).toBe("存在しないキャラクターが含まれています");
  });

  it("rejects a missing id array", () => {
    expect(validatePluginValue("message", {}, ctx)).toBe(
      "設定が正しくありません",
    );
  });
});

describe("validatePluginValue: rank-chart", () => {
  const valid = {
    title: "人気順",
    ranks: [
      { name: "S", description: "最高", members: [] },
      { name: "A", description: "", members: [] },
    ],
  };

  it("accepts two ranks", () => {
    expect(validatePluginValue("rank-chart", valid, ctx)).toBeNull();
  });

  it("validates the title", () => {
    expect(validatePluginValue("rank-chart", { ...valid, title: " " }, ctx)).toBe(
      "リスト名を入力してください",
    );
    expect(
      validatePluginValue("rank-chart", { ...valid, title: "a".repeat(101) }, ctx),
    ).toBe("リスト名は100文字以内で入力してください");
    expect(
      validatePluginValue("rank-chart", { ...valid, title: 'a"b' }, ctx),
    ).toBe(FORBIDDEN_NAME_MESSAGE);
  });

  it("requires 2..5 ranks", () => {
    expect(
      validatePluginValue("rank-chart", { ...valid, ranks: [valid.ranks[0]] }, ctx),
    ).toBe("ティアは2〜5個まで作成できます");
    const six = Array.from({ length: 6 }, (_, i) => ({
      name: `r${i}`,
      description: "",
      members: [],
    }));
    expect(validatePluginValue("rank-chart", { ...valid, ranks: six }, ctx)).toBe(
      "ティアは2〜5個まで作成できます",
    );
  });

  it("validates each rank", () => {
    const withRank = (rank: Record<string, unknown>) =>
      validatePluginValue(
        "rank-chart",
        {
          ...valid,
          ranks: [
            { name: "A", ...rank },
            { name: "B", description: "", members: [] },
          ],
        },
        ctx,
      );
    expect(withRank({ name: " " })).toBe("ティア名を入力してください");
    expect(withRank({ name: "a".repeat(13) })).toBe(
      "ティア名は12文字まで入力可能です",
    );
    expect(withRank({ name: 'a"b' })).toBe(FORBIDDEN_NAME_MESSAGE);
    expect(withRank({ description: "a".repeat(201) })).toBe(
      "ティアの説明は200文字以内で入力してください",
    );
    expect(
      withRank({
        members: Array.from({ length: 6 }, () => ({
          type: "PLOT_PROFILE",
          seq: 0,
        })),
      }),
    ).toBe("1つのティアに入れるトークプロフィールは5つまでです");
    expect(
      withRank({ members: [{ type: "CHARACTER", name: "存在しない" }] }),
    ).toBe("存在しないキャラクターが含まれています");
    expect(
      withRank({ members: [{ type: "CHARACTER", name: "アリス" }] }),
    ).toBeNull();
    expect(
      withRank({ members: [{ type: "PLOT_PROFILE", seq: 2 }] }),
    ).toBe("存在しないトークプロフィールが含まれています");
    expect(
      withRank({ members: [{ type: "PLOT_PROFILE", seq: 1.5 }] }),
    ).toBe("存在しないトークプロフィールが含まれています");
    expect(withRank({ members: [{ type: "OTHER" }] })).toBeNull();
  });

  it("rejects duplicate rank names", () => {
    expect(
      validatePluginValue(
        "rank-chart",
        {
          ...valid,
          ranks: [
            { name: "S", description: "", members: [] },
            { name: "S", description: "", members: [] },
          ],
        },
        ctx,
      ),
    ).toBe("同じ名前のティアがあります");
  });
});

describe("validatePluginValue: live-chat", () => {
  it("accepts a valid entry", () => {
    expect(
      validatePluginValue(
        "live-chat",
        { entries: [{ name: "視聴者", text: "こんにちは", amount: 100 }], viewers: 5 },
        ctx,
      ),
    ).toBeNull();
  });

  it("checks the entry count", () => {
    const entries = Array.from({ length: 6 }, () => ({ name: "a", text: "b" }));
    expect(validatePluginValue("live-chat", { entries }, ctx)).toBe(
      "チャットは最大5件までです",
    );
  });

  it("checks each entry", () => {
    const withEntry = (entry: Record<string, unknown>) =>
      validatePluginValue(
        "live-chat",
        { entries: [{ name: "a", text: "b", ...entry }] },
        ctx,
      );
    expect(withEntry({ name: " " })).toBe("ニックネームを入力してください");
    expect(withEntry({ name: "a".repeat(11) })).toBe(
      "ニックネームは10文字以内で入力してください",
    );
    expect(withEntry({ text: " " })).toBe("チャットの内容を入力してください");
    expect(withEntry({ text: "a".repeat(31) })).toBe(
      "チャットの内容は30文字以内で入力してください",
    );
    expect(withEntry({ amount: -1 })).toBe(
      "ドネーション額は0以上の整数で入力してください",
    );
    expect(withEntry({ amount: 1.5 })).toBe(
      "ドネーション額は0以上の整数で入力してください",
    );
    expect(withEntry({ amount: 10_000_000 })).toBe(
      "ドネーション額は0以上の整数で入力してください",
    );
    expect(withEntry({ amount: 9_999_999 })).toBeNull();
    expect(withEntry({ amount: undefined })).toBeNull();
  });

  it("checks the viewer count", () => {
    expect(
      validatePluginValue("live-chat", { entries: [], viewers: -1 }, ctx),
    ).toBe("視聴者数は0以上の整数で入力してください");
    expect(
      validatePluginValue("live-chat", { entries: [], viewers: 0 }, ctx),
    ).toBeNull();
  });
});

describe("validatePluginValue: clock", () => {
  const valid = {
    showYear: true,
    showMonthDay: true,
    showWeekday: true,
    showTime: true,
    initialDate: "2026-01-01",
    initialTime: "09:00",
  };

  it("accepts the default value", () => {
    expect(validatePluginValue("clock", valid, ctx)).toBeNull();
  });

  it("requires at least one visible field", () => {
    expect(
      validatePluginValue(
        "clock",
        {
          ...valid,
          showYear: false,
          showMonthDay: false,
          showWeekday: false,
          showTime: false,
        },
        ctx,
      ),
    ).toBe("表示する項目を1つ以上選んでください");
  });

  it("requires a real YYYY-MM-DD date", () => {
    const withDate = (initialDate: unknown) =>
      validatePluginValue("clock", { ...valid, initialDate }, ctx);
    expect(withDate("2026-1-1")).toBe(
      "初期日付を2026-01-01の形式で入力してください",
    );
    expect(withDate("2026-02-30")).toBe(
      "初期日付を2026-01-01の形式で入力してください",
    );
    expect(withDate("2024-02-29")).toBeNull();
    expect(withDate(undefined)).toBe(
      "初期日付を2026-01-01の形式で入力してください",
    );
  });

  it("requires a 24h HH:MM time", () => {
    const withTime = (initialTime: unknown) =>
      validatePluginValue("clock", { ...valid, initialTime }, ctx);
    expect(withTime("24:00")).toBe(
      "初期時刻を24時間制の09:00の形式で入力してください",
    );
    expect(withTime("9:00")).toBe(
      "初期時刻を24時間制の09:00の形式で入力してください",
    );
    expect(withTime("23:59")).toBeNull();
    expect(withTime("00:00")).toBeNull();
  });
});

describe("validatePluginValue: quest", () => {
  it("accepts a titled quest", () => {
    expect(
      validatePluginValue(
        "quest",
        { initialQuests: [{ title: "🎯 目標を達成する" }] },
        ctx,
      ),
    ).toBeNull();
  });

  it("requires an emoji, a body, a unique title and the count limit", () => {
    const withQuests = (initialQuests: unknown[]) =>
      validatePluginValue("quest", { initialQuests }, ctx);
    expect(withQuests([{ title: "目標" }])).toBe(
      "目標の先頭にふさわしい絵文字を1つ付けてください",
    );
    expect(withQuests([{ title: "🎯" }])).toBe(
      "クエストの本文を入力してください",
    );
    expect(withQuests([{ title: "🎯 同じ" }, { title: "🎯 同じ" }])).toBe(
      "同じ内容のクエストがあります",
    );
    expect(
      withQuests(Array.from({ length: 9 }, (_, i) => ({ title: `🎯 q${i}` }))),
    ).toBe("初期クエストは最大8件までです");
    expect(withQuests([{ title: `🎯 ${"a".repeat(79)}` }])).toBe(
      "クエストのタイトルは80文字まで入力可能です",
    );
    expect(withQuests([{ title: `🎯 ${"a".repeat(78)}` }])).toBeNull();
    expect(withQuests([])).toBeNull();
  });
});

describe("validatePluginValue: anonymous-board", () => {
  it("requires a board name within 30 characters", () => {
    expect(validatePluginValue("anonymous-board", { boardName: "掲示板" }, ctx)).toBeNull();
    expect(validatePluginValue("anonymous-board", { boardName: " " }, ctx)).toBe(
      "掲示板の名前を入力してください",
    );
    expect(
      validatePluginValue("anonymous-board", { boardName: "a".repeat(31) }, ctx),
    ).toBe("掲示板の名前は30文字以内で入力してください");
  });
});

describe("validatePluginValue: phone-peek", () => {
  it("accepts characters and chat profiles with wallpapers", () => {
    expect(
      validatePluginValue(
        "phone-peek",
        {
          targetCharacterIds: ["c1", "p1"],
          wallpaperByCharacterId: {
            c1: { type: "PRESET", presetId: "sky" },
            p1: { type: "UPLOAD", assetId: "asset" },
          },
        },
        ctx,
      ),
    ).toBeNull();
  });

  it("rejects unknown targets and missing wallpapers", () => {
    const withValue = (value: Record<string, unknown>) =>
      validatePluginValue("phone-peek", value, ctx);
    expect(
      withValue({
        targetCharacterIds: ["nope"],
        wallpaperByCharacterId: {},
      }),
    ).toBe("存在しないキャラクターが含まれています");
    expect(
      withValue({
        targetCharacterIds: ["c1"],
        wallpaperByCharacterId: {},
      }),
    ).toBe("壁紙を設定してください");
    expect(
      withValue({
        targetCharacterIds: Array.from({ length: 11 }, () => "c1"),
        wallpaperByCharacterId: {},
      }),
    ).toBe("対象は最大10人までです");
  });
});

describe("validatePluginValue: sudden_event", () => {
  it("validates count and text", () => {
    expect(
      validatePluginValue(
        "sudden_event",
        { triggerSituations: ["雨が降る"] },
        ctx,
      ),
    ).toBeNull();
    expect(
      validatePluginValue(
        "sudden_event",
        { triggerSituations: Array.from({ length: 6 }, () => "x") },
        ctx,
      ),
    ).toBe("イベントが始まる状況は最大5つまで入力可能です。");
    expect(
      validatePluginValue("sudden_event", { triggerSituations: [" "] }, ctx),
    ).toBe("イベントが始まる状況を入力してください。");
    expect(
      validatePluginValue(
        "sudden_event",
        { triggerSituations: ["a".repeat(101)] },
        ctx,
      ),
    ).toBe("状況は100文字以内で入力してください");
  });
});

describe("validatePluginValue: relationship-chart", () => {
  it("accepts a valid row", () => {
    expect(
      validatePluginValue(
        "relationship-chart",
        {
          relationships: [
            { from: "アリス", to: "ボブ", relationship: "LOVERS" },
            { from: "アリス", to: "user", relationship: "UNREQUITED_LOVE" },
          ],
        },
        ctx,
      ),
    ).toBeNull();
  });

  it("validates each row", () => {
    const withRow = (row: Record<string, unknown>) =>
      validatePluginValue(
        "relationship-chart",
        { relationships: [{ from: "a", to: "b", relationship: "LOVERS", ...row }] },
        ctx,
      );
    expect(withRow({ from: "" })).toBe("ラブラインの相手を選んでください");
    expect(withRow({ to: "a" })).toBe("同じ相手どうしは設定できません");
    expect(withRow({ from: "a".repeat(51) })).toBe(
      "名前は50文字以内で入力してください",
    );
    expect(withRow({ relationship: "" })).toBe("関係を選んでください");
    expect(withRow({ relationship: "UNREQUITED_LOVE", bidirectional: true })).toBe(
      "片思いは一方向のみ設定できます",
    );
    expect(withRow({ relationship: "UNREQUITED_LOVE", bidirectional: false })).toBeNull();
  });

  it("limits the row count and distinct participants", () => {
    const rows = (count: number, distinct: number) =>
      Array.from({ length: count }, (_, i) => ({
        from: `p${i % distinct}`,
        to: "user",
        relationship: "LOVERS",
      }));
    expect(
      validatePluginValue(
        "relationship-chart",
        { relationships: rows(20, 15) },
        ctx,
      ),
    ).toBeNull();
    expect(
      validatePluginValue(
        "relationship-chart",
        { relationships: rows(21, 15) },
        ctx,
      ),
    ).toBe("ラブラインは最大20個までです");
    expect(
      validatePluginValue(
        "relationship-chart",
        { relationships: rows(16, 16) },
        ctx,
      ),
    ).toBe("参加者は最大15人までです");
  });
});

describe("validateBgmValue / validateBgmTracks", () => {
  it("treats a disabled value as valid", () => {
    expect(validateBgmValue({ enabled: false }, true)).toBeNull();
    expect(validateBgmValue({}, true)).toBeNull();
    expect(validateBgmValue(null, true)).toBeNull();
  });

  it("requires 1..12 tracks when enabled", () => {
    expect(validateBgmValue({ enabled: true }, false)).toBe(
      "設定が正しくありません",
    );
    expect(validateBgmValue({ enabled: true, tracks: [] }, false)).toBe(
      "曲を1曲以上選んでください",
    );
    const tooMany = Array.from({ length: 13 }, () => ({ assetId: "a" }));
    expect(validateBgmTracks(tooMany, false)).toBe("BGMは最大12曲までです");
  });

  it("requires an assetId and a short usage instruction", () => {
    expect(validateBgmTracks([{}], false)).toBe("曲の設定が正しくありません");
    expect(validateBgmTracks([{ assetId: "" }], false)).toBe(
      "曲の設定が正しくありません",
    );
    expect(
      validateBgmTracks([{ assetId: "a", usageInstruction: "a".repeat(121) }], false),
    ).toBe("再生指示は120文字以内で入力してください");
    expect(
      validateBgmTracks([{ assetId: "a", usageInstruction: "a".repeat(120) }], false),
    ).toBeNull();
  });

  it("requires an intro track when publishing", () => {
    expect(validateBgmTracks([{ assetId: "a" }], true)).toBe(
      "イントロBGMを指定してください。",
    );
    expect(
      validateBgmTracks(
        [{ assetId: "a" }, { assetId: "b", isStarting: true }],
        true,
      ),
    ).toBeNull();
  });
});

describe("hasPhoneWallpaper", () => {
  it("accepts presets and uploaded assets with an id", () => {
    expect(hasPhoneWallpaper({ type: "PRESET", presetId: "sky" })).toBe(true);
    expect(hasPhoneWallpaper({ type: "UPLOAD", assetId: "a1" })).toBe(true);
  });

  it("rejects everything else", () => {
    expect(hasPhoneWallpaper(null)).toBe(false);
    expect(hasPhoneWallpaper({ type: "PRESET", presetId: "" })).toBe(false);
    expect(hasPhoneWallpaper({ type: "UPLOAD", assetId: "" })).toBe(false);
    expect(hasPhoneWallpaper({ type: "OTHER" })).toBe(false);
  });
});

describe("hudSlotsUsed", () => {
  it("sums the HUD slots of the enabled plugins", () => {
    expect(hudSlotsUsed([])).toBe(0);
    expect(
      hudSlotsUsed([
        { pluginId: "clock", value: {} },
        { pluginId: "quest", value: {} },
        { pluginId: "idol-survival", value: {} },
      ]),
    ).toBe(7);
    expect(hudSlotsUsed([{ pluginId: "unknown", value: {} }])).toBe(0);
  });
});

describe("withPluginEntry", () => {
  const base = [
    { pluginId: "bgm", value: { enabled: true } },
    { pluginId: "dice", value: { frequency: "ALWAYS" } },
  ];

  it("replaces a value", () => {
    expect(withPluginEntry(base, "dice", { frequency: "DECISIVE" })).toEqual([
      { pluginId: "bgm", value: { enabled: true } },
      { pluginId: "dice", value: { frequency: "DECISIVE" } },
    ]);
  });

  it("adds a missing entry at the end", () => {
    expect(withPluginEntry(base, "clock", {})).toEqual([
      ...base,
      { pluginId: "clock", value: {} },
    ]);
  });

  it("removes an entry when the value is undefined", () => {
    expect(withPluginEntry(base, "bgm", undefined)).toEqual([
      { pluginId: "dice", value: { frequency: "ALWAYS" } },
    ]);
  });

  it("does not change the input list", () => {
    const copy = [...base];
    withPluginEntry(base, "bgm", undefined);
    expect(base).toEqual(copy);
  });
});
