// ---------------------------------------------------------------------------
// Typed values and Japanese labels of the creator editor's "ストーリー演出"
// (story presentation) tab, plus the info box and CYOA setting enums.
//
// Source of truth: the official Android app's GraphQL enum map in
// `index.android.decompiled.js` (`r4['Difficulty']`, `r4['StorytellingStyle']`,
// `r4['SceneInfoBoxItemType']`, `r4['CyoaType']`, ...) and its ja/en/ko label
// table. The lists below are complete: every enum member the app knows is
// present, in the app's declaration order. This module has no imports on
// purpose: `src/types/creator.ts` consumes it, and importing back from
// `creator.ts` would create a cycle. The info box label maps stay in
// `src/helpers/info-box.ts`; `src/helpers/story-style.ts` pairs them with the
// value lists below.
// ---------------------------------------------------------------------------

/** One `<value, Japanese label>` pair of a button row or a select. */
export interface StoryStyleOption<Value extends string = string> {
  readonly value: Value;
  readonly label: string;
}

/**
 * `stylePreset.difficulty` (難易度) values.
 *
 * @see r4['Difficulty'] in index.android.decompiled.js
 */
export const STORY_DIFFICULTY_OPTIONS = [
  { value: "EASY", label: "簡単" },
  { value: "NORMAL", label: "普通" },
  { value: "HARD", label: "難しい" },
  { value: "NIGHTMARE", label: "極限" },
] as const satisfies readonly StoryStyleOption[];

export type StoryDifficulty =
  (typeof STORY_DIFFICULTY_OPTIONS)[number]["value"];

/**
 * `stylePreset.pacing` (展開速度) values.
 *
 * @see r4['Pacing'] in index.android.decompiled.js
 */
export const STORY_PACING_OPTIONS = [
  { value: "FAST", label: "速い" },
  { value: "NATURAL", label: "自然" },
  { value: "SLOW", label: "遅い" },
] as const satisfies readonly StoryStyleOption[];

export type StoryPacing = (typeof STORY_PACING_OPTIONS)[number]["value"];

/**
 * `stylePreset.pov` (ナレーション視点) values.
 *
 * @see r4['PointOfView'] in index.android.decompiled.js
 */
export const STORY_POV_OPTIONS = [
  { value: "FIRST_PERSON", label: "一人称" },
  { value: "SECOND_PERSON", label: "二人称" },
  { value: "THIRD_PERSON", label: "三人称" },
] as const satisfies readonly StoryStyleOption[];

export type StoryPov = (typeof STORY_POV_OPTIONS)[number]["value"];

/**
 * `stylePreset.tense` (時制) values.
 *
 * @see r4['Tense'] in index.android.decompiled.js
 */
export const STORY_TENSE_OPTIONS = [
  { value: "PAST", label: "過去形" },
  { value: "PRESENT", label: "現在形" },
] as const satisfies readonly StoryStyleOption[];

export type StoryTense = (typeof STORY_TENSE_OPTIONS)[number]["value"];

/**
 * `stylePreset.responseLength` (応答の長さ) values. `MEDIUM` is part of the
 * app's enum (it was missing from the earlier reference-derived list).
 *
 * @see r4['ResponseLength'] in index.android.decompiled.js
 */
export const STORY_RESPONSE_LENGTH_OPTIONS = [
  { value: "SHORT", label: "短い" },
  { value: "MEDIUM", label: "中間" },
  { value: "LONG", label: "長い" },
  { value: "DYNAMIC", label: "自動" },
] as const satisfies readonly StoryStyleOption[];

export type StoryResponseLength =
  (typeof STORY_RESPONSE_LENGTH_OPTIONS)[number]["value"];

/**
 * `stylePreset.developmentStyle` (表現方式) values.
 *
 * @see r4['DevelopmentStyle'] in index.android.decompiled.js
 */
export const STORY_DEVELOPMENT_STYLE_OPTIONS = [
  { value: "DIALOGUE_FOCUSED", label: "会話多め" },
  { value: "DEFAULT", label: "基本" },
  { value: "ACTION_FOCUSED", label: "行動多め" },
] as const satisfies readonly StoryStyleOption[];

export type StoryDevelopmentStyle =
  (typeof STORY_DEVELOPMENT_STYLE_OPTIONS)[number]["value"];

/**
 * `stylePreset.moods` (雰囲気) values. Multiple moods can be selected (the app
 * allows up to two).
 *
 * @see r4['Mood'] in index.android.decompiled.js
 */
export const STORY_MOOD_OPTIONS = [
  { value: "ROMANCE", label: "ロマンス" },
  { value: "HEALING", label: "癒し" },
  { value: "ANGST", label: "シリアス" },
  { value: "YANDERE", label: "ヤンデレ" },
  { value: "FANTASY", label: "ファンタジー" },
  { value: "ACTION", label: "アクション" },
  { value: "MYSTERY", label: "ミステリー" },
  { value: "HORROR", label: "ホラー" },
] as const satisfies readonly StoryStyleOption[];

export type StoryMood = (typeof STORY_MOOD_OPTIONS)[number]["value"];

/**
 * `stylePreset.storytellingStyle` (文章スタイル) values. The list is complete:
 * `JK_ROWLING` was missing from the earlier reference-derived list.
 *
 * @see r4['StorytellingStyle'] in index.android.decompiled.js
 */
export const STORYTELLING_STYLE_OPTIONS = [
  { value: "JANE_AUSTEN", label: "恋愛心理小説" },
  { value: "DON_WINSLOW", label: "ハードボイルド" },
  { value: "HENRY_MILLER", label: "夜想文学" },
  { value: "LOUISA_MAY_ALCOTT", label: "温かな青春物語" },
  { value: "QUENTIN_TARANTINO", label: "アクション" },
  { value: "JK_ROWLING", label: "王道ファンタジー" },
  { value: "NISIO_ISIN", label: "ライトノベル" },
  { value: "STEPHEN_KING", label: "心理ホラー" },
] as const satisfies readonly StoryStyleOption[];

/** `stylePreset.storytellingStyle` (a closed union of every app enum member). */
export type StorytellingStyle =
  (typeof STORYTELLING_STYLE_OPTIONS)[number]["value"];

/**
 * The scalar groups of the "ストーリー演出" tab: key, Japanese group label and
 * options. Group order follows the reference editor; each option list follows
 * the app's enum order.
 */
export const STYLE_PRESET_GROUPS = [
  {
    key: "difficulty",
    label: "難易度",
    options: STORY_DIFFICULTY_OPTIONS,
  },
  { key: "pacing", label: "展開の速さ", options: STORY_PACING_OPTIONS },
  { key: "pov", label: "視点", options: STORY_POV_OPTIONS },
  { key: "tense", label: "時制", options: STORY_TENSE_OPTIONS },
  {
    key: "responseLength",
    label: "返答の長さ",
    options: STORY_RESPONSE_LENGTH_OPTIONS,
  },
  {
    key: "developmentStyle",
    label: "ストーリー展開",
    options: STORY_DEVELOPMENT_STYLE_OPTIONS,
  },
] as const;

export type StylePresetGroupKey =
  (typeof STYLE_PRESET_GROUPS)[number]["key"];

/**
 * Info box scene rows (`情報（場面）`), in the app's enum order. Japanese labels
 * live in `src/helpers/info-box.ts:SCENE_LABELS`.
 *
 * @see r4['SceneInfoBoxItemType'] in index.android.decompiled.js
 */
export const INFO_BOX_SCENE_TYPES = [
  "DATE",
  "TIME",
  "LOCATION",
  "WEATHER",
  "SITUATION",
] as const;

export type InfoBoxSceneType = (typeof INFO_BOX_SCENE_TYPES)[number];

/**
 * Display format of the `DATE` scene (`年月日` or `時間経過`).
 *
 * @see r4['InfoBoxDateFormat'] in index.android.decompiled.js
 */
export const INFO_BOX_DATE_FORMAT_OPTIONS = [
  { value: "DATE", label: "年月日" },
  { value: "DAY_COUNT", label: "時間経過" },
] as const satisfies readonly StoryStyleOption[];

export type InfoBoxDateFormat =
  (typeof INFO_BOX_DATE_FORMAT_OPTIONS)[number]["value"];

/**
 * Info box character item rows (`キャラクターの情報`), in the app's enum order.
 * Japanese labels live in `src/helpers/info-box.ts:CHARACTER_ITEM_LABELS`.
 *
 * @see r4['CharacterInfoBoxItemType'] in index.android.decompiled.js
 */
export const INFO_BOX_CHARACTER_ITEM_TYPES = [
  "MOOD",
  "CONDITION",
  "OUTFIT",
  "POSE",
  "GOAL",
  "RELATIONSHIP",
  "INNER_THOUGHT",
  "INVENTORY",
] as const;

export type InfoBoxCharacterItemType =
  (typeof INFO_BOX_CHARACTER_ITEM_TYPES)[number];

/**
 * `cyoaSetting.type` values: the user-turn choices are written as sentences
 * (`DIALOGUE`, 文章型) or summarized as keywords (`KEYWORD`, キーワード型).
 *
 * @see r4['CyoaType'] in index.android.decompiled.js
 */
export const CYOA_TYPE_OPTIONS = [
  { value: "DIALOGUE", label: "文章型" },
  { value: "KEYWORD", label: "キーワード型" },
] as const satisfies readonly StoryStyleOption[];

export type CyoaType = (typeof CYOA_TYPE_OPTIONS)[number]["value"];
