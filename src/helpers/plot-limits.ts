// Per-language limits for plots (source: APK constants, ds-max PHASE3 §6, verified
// live: the server rejects a 21-character plot name at PUT with
// PLOT_NAME_CONSTRAINT_VIOLATION). The language is the plot's `language` field;
// `JAPANESE` is the fallback.
//
// Reference: zeta/src/lib/plot-limits.ts

import type {
  KeywordTestType,
  PlotDraft,
} from "../types/index.js";
import {
  DEDICATED_PLUGIN_IDS,
  HUD_CAPACITY,
  HUD_FULL_MESSAGE,
  hudSlotsUsed,
  validateBgmValue,
  validatePluginValue,
  type PluginRuleContext,
} from "./plugin-rules.js";
import { countChars } from "./text.js";

/**
 * Counts user-perceived characters (Unicode code points), exactly like the
 * reference editor's counters. Re-exported from `./text.ts`.
 *
 * @see zeta/src/lib/plot-limits.ts:countChars
 */
export { countChars };

/** A plot language supported by the per-language limit table. */
export type PlotLanguage = "KOREAN" | "JAPANESE" | "ENGLISH";

/**
 * A limit expressed for each supported plot language.
 *
 * @see zeta/src/lib/plot-limits.ts:PerLanguage
 */
export interface PerLanguageLimit {
  KOREAN: number;
  JAPANESE: number;
  ENGLISH: number;
}

/**
 * Limits that differ per plot language. Exported for consumers that render tables.
 *
 * @see zeta/src/lib/plot-limits.ts:PER_LANGUAGE
 */
export const PER_LANGUAGE_LIMITS = {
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
} as const satisfies Record<string, PerLanguageLimit>;

/**
 * Limits that do not depend on the language.
 *
 * @see zeta/src/lib/plot-limits.ts:FIXED
 */
export const FIXED_LIMITS = {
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
} as const;

/**
 * Every plot limit for one language, language-independent limits included.
 *
 * @see zeta/src/lib/plot-limits.ts:PlotLimits
 */
export interface PlotLimits {
  readonly language: PlotLanguage;
  readonly name: number;
  readonly characterName: number;
  readonly characters: number;
  readonly chatProfiles: number;
  readonly chatProfileName: number;
  readonly chatProfileSummary: number;
  readonly chatProfileDescription: number;
  readonly shortDescription: number;
  readonly longDescription: number;
  readonly creatorComment: number;
  readonly exampleTotal: number;
  readonly introTotal: number;
  readonly introMessages: number;
  readonly about: number;
  readonly hashtags: number;
  readonly hashtagLength: number;
  readonly introImages: number;
  readonly coverImages: number;
  readonly cyoaChoices: number;
  readonly cyoaTitle: number;
  readonly cyoaPreview: number;
  readonly lorebooks: number;
  readonly bgmTracks: number;
  readonly questCount: number;
  readonly questTitle: number;
  readonly anonymousBoardName: number;
  readonly rankCount: number;
  readonly rankMinCount: number;
  readonly rankName: number;
  readonly rankDescription: number;
  readonly rankTitle: number;
  readonly rankMembers: number;
  readonly relationships: number;
  readonly relationshipParticipants: number;
  readonly relationshipNameMax: number;
  readonly suddenEventCount: number;
  readonly suddenEventChars: number;
  readonly liveChatEntries: number;
  readonly liveChatName: number;
  readonly liveChatText: number;
  readonly phoneTargets: number;
  readonly imageMinEdge: number;
}

/**
 * Normalizes a plot's `language` field: anything other than `KOREAN` or `ENGLISH`
 * is treated as `JAPANESE`.
 *
 * @see zeta/src/lib/plot-limits.ts:plotLanguageOf
 */
export function plotLanguageOf(raw: unknown): PlotLanguage {
  return raw === "KOREAN" || raw === "ENGLISH" ? raw : "JAPANESE";
}

/**
 * All limits for the given plot language (unknown languages fall back to Japanese).
 *
 * @see zeta/src/lib/plot-limits.ts:getPlotLimits
 */
export function getPlotLimits(rawLanguage: unknown): PlotLimits {
  const language = plotLanguageOf(rawLanguage);
  const pick = (table: PerLanguageLimit): number => table[language];
  return {
    language,
    name: pick(PER_LANGUAGE_LIMITS.name),
    characterName: pick(PER_LANGUAGE_LIMITS.characterName),
    characters: FIXED_LIMITS.characters,
    chatProfiles: FIXED_LIMITS.chatProfiles,
    chatProfileName: pick(PER_LANGUAGE_LIMITS.chatProfileName),
    chatProfileSummary: pick(PER_LANGUAGE_LIMITS.chatProfileSummary),
    chatProfileDescription: pick(PER_LANGUAGE_LIMITS.chatProfileDescription),
    shortDescription: pick(PER_LANGUAGE_LIMITS.shortDescription),
    longDescription: pick(PER_LANGUAGE_LIMITS.longDescription),
    creatorComment: pick(PER_LANGUAGE_LIMITS.creatorComment),
    exampleTotal: pick(PER_LANGUAGE_LIMITS.exampleTotal),
    introTotal: pick(PER_LANGUAGE_LIMITS.introTotal),
    introMessages: FIXED_LIMITS.introMessages,
    about: FIXED_LIMITS.about,
    hashtags: FIXED_LIMITS.hashtags,
    hashtagLength: pick(PER_LANGUAGE_LIMITS.hashtagLength),
    introImages: FIXED_LIMITS.introImages,
    coverImages: FIXED_LIMITS.coverImages,
    cyoaChoices: FIXED_LIMITS.cyoaChoices,
    cyoaTitle: FIXED_LIMITS.cyoaTitle,
    cyoaPreview: FIXED_LIMITS.cyoaPreview,
    lorebooks: FIXED_LIMITS.lorebooks,
    bgmTracks: FIXED_LIMITS.bgmTracks,
    questCount: FIXED_LIMITS.questCount,
    questTitle: FIXED_LIMITS.questTitle,
    anonymousBoardName: FIXED_LIMITS.anonymousBoardName,
    rankCount: FIXED_LIMITS.rankCount,
    rankMinCount: FIXED_LIMITS.rankMinCount,
    rankName: pick(PER_LANGUAGE_LIMITS.rankName),
    rankDescription: FIXED_LIMITS.rankDescription,
    rankTitle: FIXED_LIMITS.rankTitle,
    rankMembers: FIXED_LIMITS.rankMembers,
    relationships: FIXED_LIMITS.relationships,
    relationshipParticipants: FIXED_LIMITS.relationshipParticipants,
    relationshipNameMax: FIXED_LIMITS.relationshipNameMax,
    suddenEventCount: FIXED_LIMITS.suddenEventCount,
    suddenEventChars: FIXED_LIMITS.suddenEventChars,
    liveChatEntries: FIXED_LIMITS.liveChatEntries,
    liveChatName: pick(PER_LANGUAGE_LIMITS.liveChatName),
    liveChatText: pick(PER_LANGUAGE_LIMITS.liveChatText),
    phoneTargets: FIXED_LIMITS.phoneTargets,
    imageMinEdge: FIXED_LIMITS.imageMinEdge,
  };
}

/**
 * Japanese messages for the limits. Every number comes from the tables above, so
 * the text matches the reference app exactly.
 *
 * @see zeta/src/lib/plot-limits.ts:LIMIT_TEXT
 */
export const LIMIT_TEXT = {
  name: (max: number) => `タイトルは${max}文字以内で入力してください`,
  characterName: (max: number) => `キャラ名は${max}文字まで入力可能です`,
  characters: (max: number) => `キャラクターは最大${max}体まで追加可能です`,
  chatProfiles: (max: number) =>
    `トークプロフィールは最大${max}件まで追加できます`,
  chatProfileName: (max: number) =>
    `トークプロフィール名は${max}文字以内で入力してください`,
  chatProfileSummary: (max: number) => `概要は${max}文字以内で入力してください`,
  chatProfileDescription: (max: number) =>
    `説明は${max}文字以内で入力してください`,
  shortDescription: (max: number) =>
    `簡単な説明文は${max}文字以内で入力してください`,
  longDescription: (max: number) => `説明は${max}文字以内で入力してください`,
  creatorComment: (max: number) =>
    `クリエイターコメントは${max}文字以内で入力してください`,
  exampleTotal: (max: number) => `会話例は全${max}字以内で作成してください`,
  introTotal: (max: number) => `イントロは${max}文字以内で入力してください`,
  introMessages: (max: number) => `イントロの項目は最大${max}件までです`,
  about: (max: number) => `紹介文は${max}文字以内で入力してください`,
  hashtags: (max: number) => `ハッシュタグは最大${max}つまで選択可能です`,
  hashtagLength: (max: number) => `ハッシュタグは${max}文字以内で入力してください`,
  lorebooks: (max: number) =>
    `設定集は1つのプロットに最大${max}つまで連動できます`,
  cyoaChoices: (max: number) => `選択肢は最大${max}個までです`,
  cyoaTitle: (max: number) =>
    `選択肢のタイトルは${max}文字以内で入力してください`,
  cyoaPreview: (max: number) => `選択肢の本文は${max}文字以内で入力してください`,
  nameChars: "使用できない文字が含まれています",
} as const;

/**
 * Characters allowed in a plot name and in character names (api-spec §8.2,
 * `plot-draft.ts:80-81`). Permits spaces, `-`, `.`, digits, ASCII letters, `_`, and
 * the Hangul Jamo / Japanese punctuation and kana / CJK / Hangul syllable / CJK
 * compatibility ideograph / full-width digit / half-width katakana ranges.
 *
 * The reference writes the same ranges as literal characters; this literal spells
 * them as `\u` escapes so the source file stays ASCII-safe. Checked at publish time
 * only (not while typing).
 *
 * @see zeta/src/lib/plot-draft.ts:NAME_CHARS_RE
 */
export const NAME_CHARS_RE =
  /^[ \-.0-9A-Z_a-z\u1100-\u11FF\u3000\u3002\u3005\u3040-\u30FF\u3130-\u318F\u31F0-\u32FF\u3400-\u4DBF\u4E00-\u9FFF\uA960-\uA97F\uAC00-\uD7FF\uF900-\uFAFF\uFF10-\uFF19\uFF66-\uFF9F]+$/;

/**
 * Name pattern of the profile editor (`profile-select-sheet.tsx:59-66`), which the
 * reference defines separately from {@link NAME_CHARS_RE}. The permitted set is the
 * same; the two literals are kept side by side because they come from different
 * schemas and a test asserts they behave identically.
 *
 * @see zeta/src/components/profile-select-sheet.tsx:PLOT_NAME_REGEX
 */
export const PROFILE_NAME_CHARS_RE =
  /^[ \x2D.0-9A-Z_a-z\u1100-\u11FF\u3000\u3002\u3005\u3040-\u30FF\u3130-\u318F\u31F0-\u32FF\u3400-\u4DBF\u4E00-\u9FFF\uA960-\uA97F\uAC00-\uD7FF\uF900-\uFAFF\uFF10-\uFF19\uFF66-\uFF9F]+$/;

/**
 * Profile-editor limits (`profile-select-sheet.tsx:59-66`).
 *
 * @see zeta/src/components/profile-select-sheet.tsx:PLOT_NAME_MAX_LENGTH
 */
export const PROFILE_LIMITS = {
  /** Plot profile name, in UTF-16 code units (the reference uses `String.length`). */
  nameMax: 20,
  /** Plot profile description, in UTF-16 code units. */
  descriptionMax: 1000,
  /** Minimum edge of a user plot chat profile image. */
  plotImageMinEdge: 256,
  /** Minimum edge of a user profile image. */
  userImageMinEdge: 224,
} as const;

/**
 * One problem found by a validator. `target` is the reference editor's field id.
 *
 * @see zeta/src/lib/plot-draft.ts:LimitIssue
 */
export interface LimitIssue {
  section: SectionKey;
  /** DOM id of the field the reference editor focuses (see the plot editor tabs). */
  target: string;
  message: string;
}

/**
 * Draft keys owned by each autosave section, in editor order.
 *
 * @see zeta/src/lib/plot-draft.ts:SectionKey
 */
export type SectionKey =
  | "basic"
  | "characters"
  | "chatProfiles"
  | "examples"
  | "lorebooks"
  | "intros"
  | "settings"
  | "publicity"
  | "plugins";

/**
 * Total number of characters across every example conversation.
 *
 * @see zeta/src/lib/plot-draft.ts:exampleTotalChars
 */
export function exampleTotalChars(draft: PlotDraft): number {
  return draft.exampleConversations.reduce(
    (sum, conversation) =>
      sum +
      conversation.messages.reduce(
        (inner, message) => inner + countChars(message.content),
        0,
      ),
    0,
  );
}

/**
 * Total number of characters in every `text` message of every intro.
 *
 * @see zeta/src/lib/plot-draft.ts:introTotalChars
 */
export function introTotalChars(draft: PlotDraft): number {
  return draft.intros.reduce(
    (sum, intro) =>
      sum +
      intro.conversation.messages.reduce(
        (inner, message) =>
          inner +
          (message.type === "text"
            ? countChars(
                typeof message.content === "string" ? message.content : "",
              )
            : 0),
        0,
      ),
    0,
  );
}

function pluginContext(
  draft: PlotDraft,
  limits: PlotLimits,
): PluginRuleContext {
  return {
    limits,
    characters: draft.characters,
    chatProfileIds: draft.chatProfiles.map((profile) => profile.id),
  };
}

/**
 * Limits checked while the user types. A section with an issue is not autosaved
 * until it is fixed; data is never dropped.
 *
 * Returns every issue found, in editor-tab order. An empty array means the draft is
 * within every limit.
 *
 * @see zeta/src/lib/plot-draft.ts:collectLimitIssues
 */
export function collectLimitIssues(
  draft: PlotDraft,
  limits: PlotLimits,
): LimitIssue[] {
  const issues: LimitIssue[] = [];
  const add = (section: SectionKey, target: string, message: string) => {
    issues.push({ section, target, message });
  };

  if (countChars(draft.name) > limits.name) {
    add("basic", "plot-name", LIMIT_TEXT.name(limits.name));
  }
  if (countChars(draft.longDescription) > limits.longDescription) {
    add(
      "basic",
      "plot-description",
      LIMIT_TEXT.longDescription(limits.longDescription),
    );
  }
  if (countChars(draft.narrator) > limits.longDescription) {
    add(
      "basic",
      "plot-narrator",
      LIMIT_TEXT.longDescription(limits.longDescription),
    );
  }

  if (draft.characters.length > limits.characters) {
    add("characters", "char-add", LIMIT_TEXT.characters(limits.characters));
  }
  draft.characters.forEach((character, index) => {
    if (countChars(character.name) > limits.characterName) {
      add(
        "characters",
        `char-name-${index}`,
        LIMIT_TEXT.characterName(limits.characterName),
      );
    }
  });

  if (draft.chatProfiles.length > limits.chatProfiles) {
    add("chatProfiles", "cp-add", LIMIT_TEXT.chatProfiles(limits.chatProfiles));
  }
  draft.chatProfiles.forEach((profile, index) => {
    if (countChars(profile.name) > limits.chatProfileName) {
      add(
        "chatProfiles",
        `cp-name-${index}`,
        LIMIT_TEXT.chatProfileName(limits.chatProfileName),
      );
    }
    if (countChars(profile.summary) > limits.chatProfileSummary) {
      add(
        "chatProfiles",
        `cp-summary-${index}`,
        LIMIT_TEXT.chatProfileSummary(limits.chatProfileSummary),
      );
    }
    if (countChars(profile.description) > limits.chatProfileDescription) {
      add(
        "chatProfiles",
        `cp-desc-${index}`,
        LIMIT_TEXT.chatProfileDescription(limits.chatProfileDescription),
      );
    }
  });

  if (exampleTotalChars(draft) > limits.exampleTotal) {
    add("examples", "ex-total", LIMIT_TEXT.exampleTotal(limits.exampleTotal));
  }

  if (
    draft.intros.some(
      (intro) => intro.conversation.messages.length > limits.introMessages,
    )
  ) {
    add("intros", "intro-add", LIMIT_TEXT.introMessages(limits.introMessages));
  }
  if (introTotalChars(draft) > limits.introTotal) {
    add("intros", "intro-total", LIMIT_TEXT.introTotal(limits.introTotal));
  }
  for (const intro of draft.intros) {
    const choices = intro.conversation.cyoaChoices?.choices ?? [];
    if (choices.length > limits.cyoaChoices) {
      add("intros", "intro-cyoa", LIMIT_TEXT.cyoaChoices(limits.cyoaChoices));
    }
    if (choices.some((choice) => countChars(choice.title) > limits.cyoaTitle)) {
      add("intros", "intro-cyoa", LIMIT_TEXT.cyoaTitle(limits.cyoaTitle));
    }
    if (choices.some((choice) => countChars(choice.text) > limits.cyoaPreview)) {
      add("intros", "intro-cyoa", LIMIT_TEXT.cyoaPreview(limits.cyoaPreview));
    }
  }

  if (countChars(draft.shortDescription) > limits.shortDescription) {
    add(
      "publicity",
      "pub-short-input",
      LIMIT_TEXT.shortDescription(limits.shortDescription),
    );
  }
  if (countChars(draft.creatorComment) > limits.creatorComment) {
    add(
      "publicity",
      "pub-comment-input",
      LIMIT_TEXT.creatorComment(limits.creatorComment),
    );
  }
  const aboutText =
    draft.about?.contents?.map((block) => block.content ?? "").join("") ?? "";
  if (countChars(aboutText) > limits.about) {
    add("publicity", "pub-about-input", LIMIT_TEXT.about(limits.about));
  }
  if (draft.hashtags.length > limits.hashtags) {
    add("publicity", "pub-tag-input", LIMIT_TEXT.hashtags(limits.hashtags));
  }
  if (draft.hashtags.some((tag) => countChars(tag) > limits.hashtagLength)) {
    add(
      "publicity",
      "pub-tag-input",
      LIMIT_TEXT.hashtagLength(limits.hashtagLength),
    );
  }

  if (draft.lorebookIds.length > limits.lorebooks) {
    add("lorebooks", "lb-open", LIMIT_TEXT.lorebooks(limits.lorebooks));
  }

  const ctx = pluginContext(draft, limits);
  const entries = draft.plugins ?? [];
  for (const entry of entries) {
    if (DEDICATED_PLUGIN_IDS.includes(entry.pluginId)) continue;
    const error = validatePluginValue(entry.pluginId, entry.value, ctx);
    if (error) add("plugins", `plugin-${entry.pluginId}`, error);
  }
  if (hudSlotsUsed(entries) > HUD_CAPACITY) {
    add("plugins", "plugins-hud", HUD_FULL_MESSAGE);
  }

  return issues;
}

/**
 * Checks run before publishing, in the order of the editor's tabs. They mirror the
 * server's publish rules (PHASE5-LIVE §1–§4): the input limits seen by
 * {@link collectLimitIssues}, the name pattern, a non-empty character name, the
 * first character's image only, every chat profile's image and summary (and its
 * name unless it uses the default name), at least one intro with one message, and
 * the BGM gate.
 *
 * `target` identifies the field the reference editor reveals; consumers can map it
 * to their own UI or ignore it and show {@link LimitIssue.message}.
 *
 * @see zeta/src/lib/plot-draft.ts:publishIssues
 */
export function publishIssues(
  draft: PlotDraft,
  limits: PlotLimits,
): LimitIssue[] {
  const issues = collectLimitIssues(draft, limits);
  const push = (section: SectionKey, target: string, message: string) => {
    issues.push({ section, target, message });
  };

  if (!draft.name || !draft.name.trim()) {
    push("basic", "plot-name", "タイトルを入力してください");
  } else if (!NAME_CHARS_RE.test(draft.name)) {
    push("basic", "plot-name", LIMIT_TEXT.nameChars);
  }

  if (draft.characters.length === 0) {
    push("characters", "char-add", "キャラクターを追加してください");
  }
  draft.characters.forEach((character, index) => {
    if (!character.name || !character.name.trim()) {
      push(
        "characters",
        `char-name-${index}`,
        "キャラクターの名前を入力してください",
      );
    } else if (!NAME_CHARS_RE.test(character.name)) {
      push("characters", `char-name-${index}`, LIMIT_TEXT.nameChars);
    }
  });
  // Only characters[0] needs an image on the server (LIVE: a second character
  // without one publishes).
  const firstCharacter = draft.characters[0];
  if (firstCharacter && !firstCharacter.imageUrl) {
    push("characters", "char-image-0", "プロフィール画像を設定してください");
  }

  draft.chatProfiles.forEach((profile, index) => {
    if (!profile.imageUrl) {
      push("chatProfiles", `cp-image-${index}`, "プロフィール画像を設定してください");
    }
    if (!profile.isUsingDefaultName && !(profile.name ?? "").trim()) {
      push(
        "chatProfiles",
        `cp-name-${index}`,
        "トークプロフィール名を入力してください",
      );
    }
    if (!(profile.summary ?? "").trim()) {
      push(
        "chatProfiles",
        `cp-summary-${index}`,
        "トークプロフィール紹介を入力してください",
      );
    }
  });

  // The server needs an intro with at least one message
  // (PLOT_INTRO_CONSTRAINT_VIOLATION). Not a BGM rule.
  const firstIntro = draft.intros[0];
  if (!firstIntro) {
    push("intros", "intro-create", "イントロを入力してください");
  } else if (firstIntro.conversation.messages.length === 0) {
    push("intros", "intro-add", "イントロを入力してください");
  }

  // BGM is a dedicated plugin (PUT only), so it never blocks autosave. Publishing
  // needs 1..12 tracks and an intro track.
  const bgm = (draft.plugins ?? []).find((entry) => entry.pluginId === "bgm");
  const bgmError = bgm ? validateBgmValue(bgm.value, true) : null;
  if (bgmError) push("plugins", "plugin-bgm", bgmError);

  return issues;
}

/**
 * One text that the publish flow re-checks through `POST /v1/keywords/test`.
 *
 * @see zeta/src/lib/plot-draft.ts:KeywordTarget
 */
export interface KeywordTarget {
  type: KeywordTestType;
  text: string;
  label: string;
}

/**
 * Every non-empty text the official app re-checks before publishing
 * (api-spec §8.13). Hashtags use `ABUSING_PLOT_HASHTAG`; everything else uses
 * `ABUSING_PLOT_PROMPT`.
 *
 * @see zeta/src/lib/plot-draft.ts:publishKeywordTargets
 */
export function publishKeywordTargets(draft: PlotDraft): KeywordTarget[] {
  const targets: KeywordTarget[] = [];
  const add = (
    type: KeywordTestType,
    text: string | null | undefined,
    label: string,
  ) => {
    if (text && text.trim()) targets.push({ type, text, label });
  };
  add("ABUSING_PLOT_PROMPT", draft.name, "タイトル");
  add("ABUSING_PLOT_PROMPT", draft.shortDescription, "簡単な説明文");
  add("ABUSING_PLOT_PROMPT", draft.longDescription, "説明");
  add("ABUSING_PLOT_PROMPT", draft.narrator, "ナレーター");
  add("ABUSING_PLOT_PROMPT", draft.creatorComment, "クリエイターコメント");
  for (const block of draft.about?.contents ?? []) {
    add("ABUSING_PLOT_PROMPT", block.content ?? null, "紹介文");
  }
  for (const character of draft.characters) {
    add("ABUSING_PLOT_PROMPT", character.name ?? null, "キャラ名");
    add("ABUSING_PLOT_PROMPT", character.description ?? null, "キャラ説明");
  }
  for (const profile of draft.chatProfiles) {
    add("ABUSING_PLOT_PROMPT", profile.name ?? null, "トークプロフィール名");
    add(
      "ABUSING_PLOT_PROMPT",
      profile.summary ?? null,
      "トークプロフィールの概要",
    );
    add(
      "ABUSING_PLOT_PROMPT",
      profile.description ?? null,
      "トークプロフィールの説明",
    );
  }
  for (const tag of draft.hashtags) {
    add("ABUSING_PLOT_HASHTAG", tag, "ハッシュタグ");
  }
  return targets;
}

/**
 * One problem found in the profile editor's plot chat profile form.
 *
 * @see zeta/src/components/profile-select-sheet.tsx:PLOT_NAME_REGEX
 */
export interface ProfileInputIssue {
  field: "name" | "description";
  message: string;
}

/**
 * Validates the plot chat profile form of the reference profile editor
 * (`profile-select-sheet.tsx:181-204`): trimmed name required, name ≤ 20 code
 * units, name must match {@link PROFILE_NAME_CHARS_RE}, description ≤ 1000 code
 * units.
 *
 * The reference shows the first failure as a toast; this returns every problem so
 * a form can highlight each field.
 *
 * @see zeta/src/components/profile-select-sheet.tsx:handleSave
 */
export function validatePlotChatProfileInput(input: {
  name?: string | null;
  description?: string | null;
}): ProfileInputIssue[] {
  const issues: ProfileInputIssue[] = [];
  const name = (input.name ?? "").trim();
  if (!name) {
    issues.push({ field: "name", message: "名前を入力してください" });
  } else {
    if (name.length > PROFILE_LIMITS.nameMax) {
      issues.push({
        field: "name",
        message: `名前は${PROFILE_LIMITS.nameMax}文字以内で入力してください`,
      });
    }
    if (!PROFILE_NAME_CHARS_RE.test(name)) {
      issues.push({
        field: "name",
        message: "名前に使用できない文字が含まれています",
      });
    }
  }
  if ((input.description ?? "").length > PROFILE_LIMITS.descriptionMax) {
    issues.push({
      field: "description",
      message: `説明は${PROFILE_LIMITS.descriptionMax}文字以内で入力してください`,
    });
  }
  return issues;
}

/**
 * True when an image of the given pixel size meets a minimum edge on both sides.
 *
 * The reference checks this from `Image` dimensions after cropping: 224 px for user
 * profile images, 256 px for user plot chat profile images.
 *
 * @see zeta/src/components/profile-select-sheet.tsx:validateImageDimensions
 */
export function meetsImageMinEdge(
  width: number,
  height: number,
  minEdge: number = FIXED_LIMITS.imageMinEdge,
): boolean {
  return (
    Number.isFinite(width) &&
    Number.isFinite(height) &&
    width >= minEdge &&
    height >= minEdge
  );
}
