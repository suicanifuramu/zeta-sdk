import { describe, expect, it } from "vitest";
import {
  FIXED_LIMITS,
  LIMIT_TEXT,
  NAME_CHARS_RE,
  PER_LANGUAGE_LIMITS,
  PROFILE_LIMITS,
  PROFILE_NAME_CHARS_RE,
  collectLimitIssues,
  countChars,
  exampleTotalChars,
  getPlotLimits,
  introTotalChars,
  meetsImageMinEdge,
  plotLanguageOf,
  publishIssues,
  publishKeywordTargets,
  validatePlotChatProfileInput,
} from "../../../src/helpers/plot-limits.js";
import type {
  DraftChatProfile,
  DraftCyoaChoice,
  DraftExampleConversation,
  DraftIntro,
  DraftIntroMessage,
  PlotDraft,
} from "../../../src/types/index.js";

function makeDraft(overrides: Partial<PlotDraft> = {}): PlotDraft {
  return {
    name: "テスト",
    imageUrl: null,
    shortDescription: null,
    longDescription: null,
    narrator: null,
    characters: [],
    chatProfiles: [],
    exampleConversations: [],
    intros: [],
    about: null,
    hashtags: [],
    lorebookIds: [],
    creatorComment: null,
    isCreatorCommentPublic: false,
    isAboutPublic: false,
    isExampleConversationPublic: false,
    stylePreset: null,
    infoBoxSetting: null,
    cyoaSetting: null,
    plugins: null,
    ...overrides,
  };
}

function textMessage(content: string): DraftIntroMessage {
  return { type: "text", content, senderType: "BOT", senderId: null };
}

function introWith(
  messages: DraftIntroMessage[],
  choices?: DraftCyoaChoice[],
): DraftIntro {
  return {
    conversation: choices ? { messages, cyoaChoices: { choices } } : { messages },
  };
}

function profile(overrides: Partial<DraftChatProfile> = {}): DraftChatProfile {
  return { id: "p1", name: "プロフィール", ...overrides };
}

/** A draft that passes every input limit and every publish check. */
function validDraft(): PlotDraft {
  return makeDraft({
    name: "テスト",
    characters: [
      { id: "c1", name: "アリス", imageUrl: "https://img.example/a.png" },
    ],
    intros: [introWith([textMessage("こんにちは")])],
    plugins: [],
  });
}

const ja = getPlotLimits("JAPANESE");

describe("limit tables", () => {
  it("matches the per-language table exactly", () => {
    expect(PER_LANGUAGE_LIMITS).toEqual({
      name: { KOREAN: 20, JAPANESE: 20, ENGLISH: 45 },
      characterName: { KOREAN: 10, JAPANESE: 10, ENGLISH: 25 },
      chatProfileName: { KOREAN: 20, JAPANESE: 20, ENGLISH: 50 },
      chatProfileSummary: { KOREAN: 50, JAPANESE: 50, ENGLISH: 100 },
      chatProfileDescription: { KOREAN: 1000, JAPANESE: 1000, ENGLISH: 2000 },
      shortDescription: { KOREAN: 40, JAPANESE: 40, ENGLISH: 85 },
      longDescription: { KOREAN: 2400, JAPANESE: 2400, ENGLISH: 5400 },
      creatorComment: { KOREAN: 150, JAPANESE: 150, ENGLISH: 330 },
      exampleTotal: { KOREAN: 2000, JAPANESE: 2000, ENGLISH: 4500 },
      introTotal: { KOREAN: 1500, JAPANESE: 1500, ENGLISH: 3300 },
      hashtagLength: { KOREAN: 20, JAPANESE: 20, ENGLISH: 45 },
      rankName: { KOREAN: 12, JAPANESE: 12, ENGLISH: 24 },
      liveChatName: { KOREAN: 10, JAPANESE: 10, ENGLISH: 20 },
      liveChatText: { KOREAN: 30, JAPANESE: 30, ENGLISH: 60 },
    });
  });

  it("matches the fixed table exactly", () => {
    expect(FIXED_LIMITS).toEqual({
      characters: 10,
      chatProfiles: 5,
      hashtags: 10,
      introMessages: 30,
      about: 10000,
      lorebooks: 5,
      introImages: 5,
      coverImages: 10,
      cyoaChoices: 5,
      cyoaTitle: 20,
      cyoaPreview: 60,
      bgmTracks: 12,
      questCount: 8,
      questTitle: 80,
      anonymousBoardName: 30,
      rankCount: 5,
      rankMinCount: 2,
      rankDescription: 200,
      rankTitle: 100,
      rankMembers: 5,
      relationships: 20,
      relationshipParticipants: 15,
      relationshipNameMax: 50,
      suddenEventCount: 5,
      suddenEventChars: 100,
      liveChatEntries: 5,
      phoneTargets: 10,
      imageMinEdge: 224,
    });
  });

  it("matches the profile-editor limits", () => {
    expect(PROFILE_LIMITS).toEqual({
      nameMax: 20,
      descriptionMax: 1000,
      plotImageMinEdge: 256,
      userImageMinEdge: 224,
    });
  });
});

describe("plotLanguageOf", () => {
  it("keeps KOREAN and ENGLISH", () => {
    expect(plotLanguageOf("KOREAN")).toBe("KOREAN");
    expect(plotLanguageOf("ENGLISH")).toBe("ENGLISH");
  });

  it("falls back to JAPANESE for everything else", () => {
    expect(plotLanguageOf("JAPANESE")).toBe("JAPANESE");
    expect(plotLanguageOf("korean")).toBe("JAPANESE");
    expect(plotLanguageOf(undefined)).toBe("JAPANESE");
    expect(plotLanguageOf(null)).toBe("JAPANESE");
    expect(plotLanguageOf(42)).toBe("JAPANESE");
  });
});

describe("getPlotLimits", () => {
  it("picks the per-language values", () => {
    const ko = getPlotLimits("KOREAN");
    const en = getPlotLimits("ENGLISH");
    expect(ko.language).toBe("KOREAN");
    expect(en.language).toBe("ENGLISH");
    expect(ja.name).toBe(20);
    expect(ko.name).toBe(20);
    expect(en.name).toBe(45);
    expect(ja.characterName).toBe(10);
    expect(en.characterName).toBe(25);
    expect(en.chatProfileDescription).toBe(2000);
    expect(en.longDescription).toBe(5400);
    expect(en.exampleTotal).toBe(4500);
    expect(en.introTotal).toBe(3300);
    expect(en.hashtagLength).toBe(45);
    expect(en.rankName).toBe(24);
    expect(en.liveChatName).toBe(20);
    expect(en.liveChatText).toBe(60);
  });

  it("keeps the fixed values for every language", () => {
    for (const raw of ["KOREAN", "JAPANESE", "ENGLISH", "unknown"]) {
      const limits = getPlotLimits(raw);
      expect(limits.characters).toBe(10);
      expect(limits.chatProfiles).toBe(5);
      expect(limits.hashtags).toBe(10);
      expect(limits.introMessages).toBe(30);
      expect(limits.about).toBe(10000);
      expect(limits.lorebooks).toBe(5);
      expect(limits.cyoaChoices).toBe(5);
      expect(limits.cyoaTitle).toBe(20);
      expect(limits.cyoaPreview).toBe(60);
      expect(limits.bgmTracks).toBe(12);
      expect(limits.questCount).toBe(8);
      expect(limits.anonymousBoardName).toBe(30);
      expect(limits.rankCount).toBe(5);
      expect(limits.rankMinCount).toBe(2);
      expect(limits.rankDescription).toBe(200);
      expect(limits.rankTitle).toBe(100);
      expect(limits.rankMembers).toBe(5);
      expect(limits.relationships).toBe(20);
      expect(limits.relationshipParticipants).toBe(15);
      expect(limits.relationshipNameMax).toBe(50);
      expect(limits.suddenEventCount).toBe(5);
      expect(limits.suddenEventChars).toBe(100);
      expect(limits.liveChatEntries).toBe(5);
      expect(limits.phoneTargets).toBe(10);
      expect(limits.imageMinEdge).toBe(224);
    }
  });

  it("returns a fresh object each time", () => {
    expect(getPlotLimits("JAPANESE")).not.toBe(getPlotLimits("JAPANESE"));
  });
});

describe("countChars", () => {
  it("counts code points, not UTF-16 units", () => {
    expect(countChars("abc")).toBe(3);
    expect(countChars("😀")).toBe(1);
    expect(countChars("👨‍👩‍👧")).toBe(5);
    expect(countChars("あいう")).toBe(3);
  });

  it("treats nullish and empty text as 0", () => {
    expect(countChars("")).toBe(0);
    expect(countChars(null)).toBe(0);
    expect(countChars(undefined)).toBe(0);
  });
});

describe("LIMIT_TEXT", () => {
  it("builds every message with the given number", () => {
    expect(LIMIT_TEXT.name(20)).toBe("タイトルは20文字以内で入力してください");
    expect(LIMIT_TEXT.characterName(10)).toBe("キャラ名は10文字まで入力可能です");
    expect(LIMIT_TEXT.characters(10)).toBe(
      "キャラクターは最大10体まで追加可能です",
    );
    expect(LIMIT_TEXT.chatProfiles(5)).toBe(
      "トークプロフィールは最大5件まで追加できます",
    );
    expect(LIMIT_TEXT.chatProfileName(20)).toBe(
      "トークプロフィール名は20文字以内で入力してください",
    );
    expect(LIMIT_TEXT.chatProfileSummary(50)).toBe(
      "概要は50文字以内で入力してください",
    );
    expect(LIMIT_TEXT.chatProfileDescription(1000)).toBe(
      "説明は1000文字以内で入力してください",
    );
    expect(LIMIT_TEXT.shortDescription(40)).toBe(
      "簡単な説明文は40文字以内で入力してください",
    );
    expect(LIMIT_TEXT.longDescription(2400)).toBe(
      "説明は2400文字以内で入力してください",
    );
    expect(LIMIT_TEXT.creatorComment(150)).toBe(
      "クリエイターコメントは150文字以内で入力してください",
    );
    expect(LIMIT_TEXT.exampleTotal(2000)).toBe(
      "会話例は全2000字以内で作成してください",
    );
    expect(LIMIT_TEXT.introTotal(1500)).toBe(
      "イントロは1500文字以内で入力してください",
    );
    expect(LIMIT_TEXT.introMessages(30)).toBe("イントロの項目は最大30件までです");
    expect(LIMIT_TEXT.about(10000)).toBe(
      "紹介文は10000文字以内で入力してください",
    );
    expect(LIMIT_TEXT.hashtags(10)).toBe(
      "ハッシュタグは最大10つまで選択可能です",
    );
    expect(LIMIT_TEXT.hashtagLength(20)).toBe(
      "ハッシュタグは20文字以内で入力してください",
    );
    expect(LIMIT_TEXT.lorebooks(5)).toBe(
      "設定集は1つのプロットに最大5つまで連動できます",
    );
    expect(LIMIT_TEXT.cyoaChoices(5)).toBe("選択肢は最大5個までです");
    expect(LIMIT_TEXT.cyoaTitle(20)).toBe(
      "選択肢のタイトルは20文字以内で入力してください",
    );
    expect(LIMIT_TEXT.cyoaPreview(60)).toBe(
      "選択肢の本文は60文字以内で入力してください",
    );
    expect(LIMIT_TEXT.nameChars).toBe("使用できない文字が含まれています");
  });
});

describe("name character rules", () => {
  it("accepts the permitted characters", () => {
    for (const name of [
      "abc",
      "a-b.c_d 1",
      "あいう",
      "カタカナ",
      "한글",
      "漢字",
      "１２３",
      "ｱｲｳ",
      "々",
      "。",
    ]) {
      expect(NAME_CHARS_RE.test(name)).toBe(true);
      expect(PROFILE_NAME_CHARS_RE.test(name)).toBe(true);
    }
  });

  it("rejects everything else", () => {
    for (const name of ["a!", "a/b", "a@b", 'a"b', "a<b", "a\nb", "a😀b", ""]) {
      expect(NAME_CHARS_RE.test(name)).toBe(false);
      expect(PROFILE_NAME_CHARS_RE.test(name)).toBe(false);
    }
  });

  it("keeps the two reference regexes behaviourally identical", () => {
    const samples = [
      ...Array.from({ length: 0x1100 }, (_, i) => String.fromCodePoint(i)),
      "a",
      "-",
      ".",
      "_",
      " ",
      "０",
      "ｦ",
      "ﾟ",
      "😀",
    ];
    for (const sample of samples) {
      expect(PROFILE_NAME_CHARS_RE.test(sample)).toBe(
        NAME_CHARS_RE.test(sample),
      );
    }
  });
});

describe("validatePlotChatProfileInput", () => {
  it("accepts a filled form", () => {
    expect(
      validatePlotChatProfileInput({ name: "アリス", description: "説明" }),
    ).toEqual([]);
  });

  it("requires a trimmed name", () => {
    expect(validatePlotChatProfileInput({ name: "   " })).toEqual([
      { field: "name", message: "名前を入力してください" },
    ]);
    expect(validatePlotChatProfileInput({})).toEqual([
      { field: "name", message: "名前を入力してください" },
    ]);
  });

  it("uses UTF-16 length for the name limit", () => {
    expect(validatePlotChatProfileInput({ name: "a".repeat(20) })).toEqual([]);
    expect(validatePlotChatProfileInput({ name: "a".repeat(21) })).toEqual([
      { field: "name", message: "名前は20文字以内で入力してください" },
    ]);
  });

  it("rejects forbidden name characters", () => {
    expect(validatePlotChatProfileInput({ name: "a!" })).toEqual([
      { field: "name", message: "名前に使用できない文字が含まれています" },
    ]);
  });

  it("checks the description limit", () => {
    expect(
      validatePlotChatProfileInput({ name: "a", description: "a".repeat(1000) }),
    ).toEqual([]);
    expect(
      validatePlotChatProfileInput({ name: "a", description: "a".repeat(1001) }),
    ).toEqual([
      { field: "description", message: "説明は1000文字以内で入力してください" },
    ]);
  });

  it("reports every problem at once", () => {
    expect(
      validatePlotChatProfileInput({
        name: `${"a".repeat(21)}!`,
        description: "a".repeat(1001),
      }),
    ).toEqual([
      { field: "name", message: "名前は20文字以内で入力してください" },
      { field: "name", message: "名前に使用できない文字が含まれています" },
      { field: "description", message: "説明は1000文字以内で入力してください" },
    ]);
  });
});

describe("meetsImageMinEdge", () => {
  it("uses the default 224 px minimum", () => {
    expect(meetsImageMinEdge(224, 224)).toBe(true);
    expect(meetsImageMinEdge(223, 224)).toBe(false);
    expect(meetsImageMinEdge(224, 223)).toBe(false);
  });

  it("accepts an explicit minimum", () => {
    expect(meetsImageMinEdge(256, 256, PROFILE_LIMITS.plotImageMinEdge)).toBe(true);
    expect(meetsImageMinEdge(255, 256, PROFILE_LIMITS.plotImageMinEdge)).toBe(
      false,
    );
  });

  it("rejects non-finite sizes", () => {
    expect(meetsImageMinEdge(Number.NaN, 300)).toBe(false);
    expect(meetsImageMinEdge(300, Number.POSITIVE_INFINITY)).toBe(false);
  });
});

describe("character totals", () => {
  it("sums example message content", () => {
    const conversations: DraftExampleConversation[] = [
      { messages: [{ content: "abc" }, { content: "de" }] },
      { messages: [{ content: null }, { content: "あ" }] },
    ];
    expect(
      exampleTotalChars(makeDraft({ exampleConversations: conversations })),
    ).toBe(6);
  });

  it("sums only text intro messages", () => {
    const messages: DraftIntroMessage[] = [
      textMessage("12345"),
      { type: "image", url: "https://example.com/a.png", caption: "ignored" },
      textMessage("12"),
    ];
    expect(introTotalChars(makeDraft({ intros: [introWith(messages)] }))).toBe(7);
  });

  it("is 0 without content", () => {
    expect(exampleTotalChars(makeDraft())).toBe(0);
    expect(introTotalChars(makeDraft())).toBe(0);
  });
});

describe("collectLimitIssues", () => {
  it("returns [] for a draft within the limits", () => {
    expect(collectLimitIssues(makeDraft(), ja)).toEqual([]);
  });

  it("checks the basic section", () => {
    expect(collectLimitIssues(makeDraft({ name: "a".repeat(21) }), ja)).toEqual([
      {
        section: "basic",
        target: "plot-name",
        message: "タイトルは20文字以内で入力してください",
      },
    ]);
    expect(collectLimitIssues(makeDraft({ name: "a".repeat(20) }), ja)).toEqual(
      [],
    );
    expect(
      collectLimitIssues(makeDraft({ longDescription: "a".repeat(2401) }), ja),
    ).toEqual([
      {
        section: "basic",
        target: "plot-description",
        message: "説明は2400文字以内で入力してください",
      },
    ]);
    expect(
      collectLimitIssues(makeDraft({ narrator: "a".repeat(2401) }), ja),
    ).toEqual([
      {
        section: "basic",
        target: "plot-narrator",
        message: "説明は2400文字以内で入力してください",
      },
    ]);
  });

  it("counts code points for the name", () => {
    expect(collectLimitIssues(makeDraft({ name: "😀".repeat(20) }), ja)).toEqual(
      [],
    );
    expect(collectLimitIssues(makeDraft({ name: "😀".repeat(21) }), ja)).toEqual([
      {
        section: "basic",
        target: "plot-name",
        message: "タイトルは20文字以内で入力してください",
      },
    ]);
  });

  it("checks characters", () => {
    const characters = Array.from({ length: 11 }, (_, i) => ({
      id: `c${i}`,
      name: "a",
    }));
    expect(
      collectLimitIssues(makeDraft({ characters }), ja).map((i) => i.target),
    ).toEqual(["char-add"]);
    expect(
      collectLimitIssues(
        makeDraft({ characters: [{ id: "c1", name: "a".repeat(11) }] }),
        ja,
      ),
    ).toEqual([
      {
        section: "characters",
        target: "char-name-0",
        message: "キャラ名は10文字まで入力可能です",
      },
    ]);
  });

  it("checks chat profiles", () => {
    const profiles = Array.from({ length: 6 }, (_, i) => profile({ id: `p${i}` }));
    expect(
      collectLimitIssues(makeDraft({ chatProfiles: profiles }), ja).map(
        (i) => i.target,
      ),
    ).toEqual(["cp-add"]);

    expect(
      collectLimitIssues(
        makeDraft({
          chatProfiles: [
            profile({ name: "a".repeat(21), summary: "a".repeat(51), description: "a".repeat(1001) }),
          ],
        }),
        ja,
      ),
    ).toEqual([
      {
        section: "chatProfiles",
        target: "cp-name-0",
        message: "トークプロフィール名は20文字以内で入力してください",
      },
      {
        section: "chatProfiles",
        target: "cp-summary-0",
        message: "概要は50文字以内で入力してください",
      },
      {
        section: "chatProfiles",
        target: "cp-desc-0",
        message: "説明は1000文字以内で入力してください",
      },
    ]);
  });

  it("checks the example total", () => {
    const conversation: DraftExampleConversation = {
      messages: [{ content: "a".repeat(2001) }],
    };
    expect(
      collectLimitIssues(
        makeDraft({ exampleConversations: [conversation] }),
        ja,
      ),
    ).toEqual([
      {
        section: "examples",
        target: "ex-total",
        message: "会話例は全2000字以内で作成してください",
      },
    ]);
  });

  it("checks intros", () => {
    const tooMany = Array.from({ length: 31 }, () => textMessage("a"));
    expect(
      collectLimitIssues(
        makeDraft({ intros: [introWith(tooMany)] }),
        ja,
      ).map((i) => i.target),
    ).toContain("intro-add");

    expect(
      collectLimitIssues(
        makeDraft({ intros: [introWith([textMessage("a".repeat(1501))])] }),
        ja,
      ),
    ).toEqual([
      {
        section: "intros",
        target: "intro-total",
        message: "イントロは1500文字以内で入力してください",
      },
    ]);
  });

  it("checks CYOA choices", () => {
    const choice = (overrides: Partial<DraftCyoaChoice> = {}): DraftCyoaChoice => ({
      title: "t",
      text: "x",
      ...overrides,
    });
    const withChoices = (choices: DraftCyoaChoice[]) =>
      collectLimitIssues(
        makeDraft({ intros: [introWith([], choices)] }),
        ja,
      );
    expect(withChoices([choice()])).toEqual([]);
    expect(withChoices(Array.from({ length: 6 }, () => choice()))).toEqual([
      {
        section: "intros",
        target: "intro-cyoa",
        message: "選択肢は最大5個までです",
      },
    ]);
    expect(withChoices([choice({ title: "a".repeat(21) })])).toEqual([
      {
        section: "intros",
        target: "intro-cyoa",
        message: "選択肢のタイトルは20文字以内で入力してください",
      },
    ]);
    expect(withChoices([choice({ text: "a".repeat(61) })])).toEqual([
      {
        section: "intros",
        target: "intro-cyoa",
        message: "選択肢の本文は60文字以内で入力してください",
      },
    ]);
  });

  it("checks publicity", () => {
    expect(
      collectLimitIssues(makeDraft({ shortDescription: "a".repeat(41) }), ja),
    ).toEqual([
      {
        section: "publicity",
        target: "pub-short-input",
        message: "簡単な説明文は40文字以内で入力してください",
      },
    ]);
    expect(
      collectLimitIssues(makeDraft({ creatorComment: "a".repeat(151) }), ja),
    ).toEqual([
      {
        section: "publicity",
        target: "pub-comment-input",
        message: "クリエイターコメントは150文字以内で入力してください",
      },
    ]);
    expect(
      collectLimitIssues(
        makeDraft({
          about: {
            contents: [{ content: "a".repeat(10001) }],
            characters: [],
          },
        }),
        ja,
      ),
    ).toEqual([
      {
        section: "publicity",
        target: "pub-about-input",
        message: "紹介文は10000文字以内で入力してください",
      },
    ]);
    expect(
      collectLimitIssues(
        makeDraft({ hashtags: Array.from({ length: 11 }, (_, i) => `t${i}`) }),
        ja,
      ),
    ).toEqual([
      {
        section: "publicity",
        target: "pub-tag-input",
        message: "ハッシュタグは最大10つまで選択可能です",
      },
    ]);
    expect(
      collectLimitIssues(makeDraft({ hashtags: ["a".repeat(21)] }), ja),
    ).toEqual([
      {
        section: "publicity",
        target: "pub-tag-input",
        message: "ハッシュタグは20文字以内で入力してください",
      },
    ]);
    // The about total is counted across blocks.
    expect(
      collectLimitIssues(
        makeDraft({
          about: {
            contents: [{ content: "a".repeat(6000) }, { content: "b".repeat(4001) }],
            characters: [],
          },
        }),
        ja,
      ).map((i) => i.target),
    ).toEqual(["pub-about-input"]);
  });

  it("checks lorebooks", () => {
    expect(
      collectLimitIssues(
        makeDraft({ lorebookIds: Array.from({ length: 6 }, (_, i) => `l${i}`) }),
        ja,
      ),
    ).toEqual([
      {
        section: "lorebooks",
        target: "lb-open",
        message: "設定集は1つのプロットに最大5つまで連動できます",
      },
    ]);
  });

  it("checks plugin values and HUD capacity", () => {
    expect(
      collectLimitIssues(
        makeDraft({ plugins: [{ pluginId: "dice", value: { frequency: "X" } }] }),
        ja,
      ),
    ).toEqual([
      {
        section: "plugins",
        target: "plugin-dice",
        message: "頻度を選択してください",
      },
    ]);

    // Dedicated plugins are written through their own endpoint and skipped here.
    expect(
      collectLimitIssues(
        makeDraft({ plugins: [{ pluginId: "bgm", value: { enabled: true } }] }),
        ja,
      ),
    ).toEqual([]);

    expect(
      collectLimitIssues(
        makeDraft({
          plugins: [
            { pluginId: "clock", value: { showTime: true, initialDate: "2026-01-01", initialTime: "09:00" } },
            { pluginId: "quest", value: { initialQuests: [] } },
            { pluginId: "idol-survival", value: {} },
          ],
        }),
        ja,
      ),
    ).toEqual([
      {
        section: "plugins",
        target: "plugins-hud",
        message: "画面上部の枠は最大4つです。ほかのプラグインをオフにするとオンにできます。",
      },
    ]);
  });

  it("uses the language's limits", () => {
    const en = getPlotLimits("ENGLISH");
    expect(collectLimitIssues(makeDraft({ name: "a".repeat(21) }), en)).toEqual(
      [],
    );
    expect(
      collectLimitIssues(makeDraft({ name: "a".repeat(46) }), en),
    ).toEqual([
      {
        section: "basic",
        target: "plot-name",
        message: "タイトルは45文字以内で入力してください",
      },
    ]);
  });
});

describe("publishIssues", () => {
  it("returns [] for a valid draft", () => {
    expect(publishIssues(validDraft(), ja)).toEqual([]);
  });

  it("includes the input limit issues", () => {
    expect(publishIssues(makeDraft({ ...validDraft(), name: "a".repeat(21) }), ja).map(
      (issue) => issue.target,
    )).toContain("plot-name");
  });

  it("requires a name with permitted characters", () => {
    expect(
      publishIssues(makeDraft({ ...validDraft(), name: null }), ja),
    ).toContainEqual({
      section: "basic",
      target: "plot-name",
      message: "タイトルを入力してください",
    });
    expect(
      publishIssues(makeDraft({ ...validDraft(), name: "   " }), ja),
    ).toContainEqual({
      section: "basic",
      target: "plot-name",
      message: "タイトルを入力してください",
    });
    expect(
      publishIssues(makeDraft({ ...validDraft(), name: "タイトル!" }), ja),
    ).toContainEqual({
      section: "basic",
      target: "plot-name",
      message: "使用できない文字が含まれています",
    });
  });

  it("requires at least one character with a name", () => {
    expect(
      publishIssues(makeDraft({ ...validDraft(), characters: [] }), ja),
    ).toContainEqual({
      section: "characters",
      target: "char-add",
      message: "キャラクターを追加してください",
    });
    expect(
      publishIssues(
        makeDraft({
          ...validDraft(),
          characters: [{ id: "c1", imageUrl: "u" }],
        }),
        ja,
      ),
    ).toContainEqual({
      section: "characters",
      target: "char-name-0",
      message: "キャラクターの名前を入力してください",
    });
    expect(
      publishIssues(
        makeDraft({
          ...validDraft(),
          characters: [{ id: "c1", name: "アリス!", imageUrl: "u" }],
        }),
        ja,
      ),
    ).toContainEqual({
      section: "characters",
      target: "char-name-0",
      message: "使用できない文字が含まれています",
    });
  });

  it("requires an image for the first character only", () => {
    expect(
      publishIssues(
        makeDraft({
          ...validDraft(),
          characters: [{ id: "c1", name: "アリス" }],
        }),
        ja,
      ),
    ).toContainEqual({
      section: "characters",
      target: "char-image-0",
      message: "プロフィール画像を設定してください",
    });
    expect(
      publishIssues(
        makeDraft({
          ...validDraft(),
          characters: [
            { id: "c1", name: "アリス", imageUrl: "u" },
            { id: "c2", name: "ボブ" },
          ],
        }),
        ja,
      ),
    ).toEqual([]);
  });

  it("checks chat profiles", () => {
    expect(
      publishIssues(
        makeDraft({ ...validDraft(), chatProfiles: [profile({ summary: "s" })] }),
        ja,
      ),
    ).toContainEqual({
      section: "chatProfiles",
      target: "cp-image-0",
      message: "プロフィール画像を設定してください",
    });
    expect(
      publishIssues(
        makeDraft({
          ...validDraft(),
          chatProfiles: [profile({ imageUrl: "u" })],
        }),
        ja,
      ),
    ).toContainEqual({
      section: "chatProfiles",
      target: "cp-summary-0",
      message: "トークプロフィール紹介を入力してください",
    });
    expect(
      publishIssues(
        makeDraft({
          ...validDraft(),
          chatProfiles: [profile({ imageUrl: "u", summary: "s", name: null })],
        }),
        ja,
      ),
    ).toContainEqual({
      section: "chatProfiles",
      target: "cp-name-0",
      message: "トークプロフィール名を入力してください",
    });
    expect(
      publishIssues(
        makeDraft({
          ...validDraft(),
          chatProfiles: [
            profile({
              imageUrl: "u",
              summary: "s",
              name: null,
              isUsingDefaultName: true,
            }),
          ],
        }),
        ja,
      ),
    ).toEqual([]);
  });

  it("requires an intro with at least one message", () => {
    expect(
      publishIssues(makeDraft({ ...validDraft(), intros: [] }), ja),
    ).toContainEqual({
      section: "intros",
      target: "intro-create",
      message: "イントロを入力してください",
    });
    expect(
      publishIssues(
        makeDraft({ ...validDraft(), intros: [introWith([])] }),
        ja,
      ),
    ).toContainEqual({
      section: "intros",
      target: "intro-add",
      message: "イントロを入力してください",
    });
  });

  it("checks BGM at publish time", () => {
    expect(
      publishIssues(
        makeDraft({
          ...validDraft(),
          plugins: [{ pluginId: "bgm", value: { enabled: true, tracks: [] } }],
        }),
        ja,
      ),
    ).toContainEqual({
      section: "plugins",
      target: "plugin-bgm",
      message: "曲を1曲以上選んでください",
    });
    expect(
      publishIssues(
        makeDraft({
          ...validDraft(),
          plugins: [
            {
              pluginId: "bgm",
              value: { enabled: true, tracks: [{ assetId: "a", isStarting: true }] },
            },
          ],
        }),
        ja,
      ),
    ).toEqual([]);
  });

  it("reports a whole draft in editor order", () => {
    const issues = publishIssues(
      makeDraft({ name: null, characters: [], intros: [] }),
      ja,
    );
    expect(issues.map((issue) => issue.target)).toEqual([
      "plot-name",
      "char-add",
      "intro-create",
    ]);
  });
});

describe("publishKeywordTargets", () => {
  it("collects every non-empty text in reference order", () => {
    const draft = makeDraft({
      name: "タイトル",
      shortDescription: "   ",
      longDescription: "説明",
      narrator: null,
      creatorComment: "コメント",
      about: {
        contents: [{ content: "紹介" }, { content: " " }, { content: null }],
        characters: [],
      },
      characters: [{ id: "c1", name: "アリス", description: "キャラ説明" }],
      chatProfiles: [
        profile({
          name: "プロフ",
          summary: "概要",
          description: "詳細",
        }),
      ],
      hashtags: ["tag1", "tag2"],
    });
    expect(publishKeywordTargets(draft)).toEqual([
      { type: "ABUSING_PLOT_PROMPT", text: "タイトル", label: "タイトル" },
      { type: "ABUSING_PLOT_PROMPT", text: "説明", label: "説明" },
      { type: "ABUSING_PLOT_PROMPT", text: "コメント", label: "クリエイターコメント" },
      { type: "ABUSING_PLOT_PROMPT", text: "紹介", label: "紹介文" },
      { type: "ABUSING_PLOT_PROMPT", text: "アリス", label: "キャラ名" },
      { type: "ABUSING_PLOT_PROMPT", text: "キャラ説明", label: "キャラ説明" },
      { type: "ABUSING_PLOT_PROMPT", text: "プロフ", label: "トークプロフィール名" },
      { type: "ABUSING_PLOT_PROMPT", text: "概要", label: "トークプロフィールの概要" },
      { type: "ABUSING_PLOT_PROMPT", text: "詳細", label: "トークプロフィールの説明" },
      { type: "ABUSING_PLOT_HASHTAG", text: "tag1", label: "ハッシュタグ" },
      { type: "ABUSING_PLOT_HASHTAG", text: "tag2", label: "ハッシュタグ" },
    ]);
  });

  it("returns [] for an empty draft", () => {
    expect(publishKeywordTargets(makeDraft({ name: null }))).toEqual([]);
  });
});
