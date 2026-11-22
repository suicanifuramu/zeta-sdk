// ---------------------------------------------------------------------------
// Typed values and Japanese labels of the creator editor's "ストーリー演出"
// (story presentation) tab, plus the info box and CYOA setting enums.
//
// Values and labels are copied verbatim from the reference UI. This module has
// no imports on purpose: `src/types/creator.ts` consumes it, and importing back
// from `creator.ts` would create a cycle. The info box label maps stay in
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
 * @see zeta/src/components/creator/style-section.tsx:SCALAR_GROUPS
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
 * `stylePreset.pacing` (展開の速さ) values.
 *
 * @see zeta/src/components/creator/style-section.tsx:SCALAR_GROUPS
 */
export const STORY_PACING_OPTIONS = [
  { value: "SLOW", label: "遅い" },
  { value: "NATURAL", label: "自然" },
  { value: "FAST", label: "速い" },
] as const satisfies readonly StoryStyleOption[];

export type StoryPacing = (typeof STORY_PACING_OPTIONS)[number]["value"];

/**
 * `stylePreset.pov` (視点) values.
 *
 * @see zeta/src/components/creator/style-section.tsx:SCALAR_GROUPS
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
 * @see zeta/src/components/creator/style-section.tsx:SCALAR_GROUPS
 */
export const STORY_TENSE_OPTIONS = [
  { value: "PAST", label: "過去形" },
  { value: "PRESENT", label: "現在形" },
] as const satisfies readonly StoryStyleOption[];

export type StoryTense = (typeof STORY_TENSE_OPTIONS)[number]["value"];

/**
 * `stylePreset.responseLength` (返答の長さ) values.
 *
 * @see zeta/src/components/creator/style-section.tsx:SCALAR_GROUPS
 */
export const STORY_RESPONSE_LENGTH_OPTIONS = [
  { value: "SHORT", label: "短い" },
  { value: "LONG", label: "長い" },
  { value: "DYNAMIC", label: "自動" },
] as const satisfies readonly StoryStyleOption[];

export type StoryResponseLength =
  (typeof STORY_RESPONSE_LENGTH_OPTIONS)[number]["value"];

/**
 * `stylePreset.developmentStyle` (ストーリー展開) values.
 *
 * @see zeta/src/components/creator/style-section.tsx:SCALAR_GROUPS
 */
export const STORY_DEVELOPMENT_STYLE_OPTIONS = [
  { value: "DEFAULT", label: "基本" },
  { value: "DIALOGUE_FOCUSED", label: "会話多め" },
  { value: "ACTION_FOCUSED", label: "行動多め" },
] as const satisfies readonly StoryStyleOption[];

export type StoryDevelopmentStyle =
  (typeof STORY_DEVELOPMENT_STYLE_OPTIONS)[number]["value"];

/**
 * `stylePreset.moods` (雰囲気) values. Multiple moods can be selected.
 *
 * @see zeta/src/components/creator/style-section.tsx:MOOD_OPTIONS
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
 * `stylePreset.storytellingStyle` (文章スタイル) values observed in the official
 * app's requests.
 *
 * The reference comment says the list is **not confirmed complete**
 * (`style-section.tsx:89`), so the field type keeps an open arm: see
 * {@link StorytellingStyle}.
 *
 * @see zeta/src/components/creator/style-section.tsx:STORYTELLING_OPTIONS
 */
export const STORYTELLING_STYLE_OPTIONS = [
  { value: "JANE_AUSTEN", label: "恋愛心理小説" },
  { value: "DON_WINSLOW", label: "ハードボイルド" },
  { value: "HENRY_MILLER", label: "夜想文学" },
  { value: "LOUISA_MAY_ALCOTT", label: "温かな青春物語" },
  { value: "QUENTIN_TARANTINO", label: "アクション" },
  { value: "NISIO_ISIN", label: "ライトノベル" },
  { value: "STEPHEN_KING", label: "心理ホラー" },
] as const satisfies readonly StoryStyleOption[];

/** Values listed in the reference's select. */
export type KnownStorytellingStyle =
  (typeof STORYTELLING_STYLE_OPTIONS)[number]["value"];

/**
 * `stylePreset.storytellingStyle`. The reference list is explicitly not
 * confirmed complete, so an unlisted server value must stay assignable (the UI
 * sends whatever it received back unchanged) and `string & {}` keeps
 * autocomplete for the known values.
 */
export type StorytellingStyle = KnownStorytellingStyle | (string & {});

/**
 * The scalar groups of the "ストーリー演出" tab, in the reference's order:
 * key, Japanese group label and options.
 *
 * @see zeta/src/components/creator/style-section.tsx:SCALAR_GROUPS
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
 * Info box scene rows, in the order of the reference's `DEFAULT_SCENES`.
 * Japanese labels live in `src/helpers/info-box.ts:SCENE_LABELS`.
 *
 * @see zeta/src/components/creator/intro-section.tsx:DEFAULT_SCENES
 */
export const INFO_BOX_SCENE_TYPES = [
  "DATE",
  "TIME",
  "LOCATION",
  "SITUATION",
  "WEATHER",
] as const;

export type InfoBoxSceneType = (typeof INFO_BOX_SCENE_TYPES)[number];

/**
 * Display format of the `DATE` scene (`日付` or `時間経過`).
 *
 * @see zeta/src/components/creator/intro-section.tsx (scene-date-format select)
 */
export const INFO_BOX_DATE_FORMAT_OPTIONS = [
  { value: "DATE", label: "日付" },
  { value: "DAY_COUNT", label: "時間経過" },
] as const satisfies readonly StoryStyleOption[];

export type InfoBoxDateFormat =
  (typeof INFO_BOX_DATE_FORMAT_OPTIONS)[number]["value"];

/**
 * Info box character item rows, in the order of the reference's
 * `DEFAULT_CHARACTER_ITEMS` (which follows `CHARACTER_ITEM_LABELS`). Japanese
 * labels live in `src/helpers/info-box.ts:CHARACTER_ITEM_LABELS`.
 *
 * @see zeta/src/components/creator/intro-section.tsx:DEFAULT_CHARACTER_ITEMS
 */
export const INFO_BOX_CHARACTER_ITEM_TYPES = [
  "MOOD",
  "CONDITION",
  "OUTFIT",
  "POSE",
  "GOAL",
  "RELATIONSHIP",
  "INVENTORY",
  "INNER_THOUGHT",
] as const;

export type InfoBoxCharacterItemType =
  (typeof INFO_BOX_CHARACTER_ITEM_TYPES)[number];

/**
 * The only CYOA setting `type` value seen in the reference: it is the fallback
 * used when the setting is first created (`cyoaSetting ?? { type: "DIALOGUE" }`).
 * The reference has no picker or label for this field, so no option list is
 * exported and `DraftCyoaSetting.type` stays open-ended.
 *
 * @see zeta/src/components/creator/intro-section.tsx (cyoa-enabled toggle)
 */
export type KnownCyoaSettingType = "DIALOGUE";
