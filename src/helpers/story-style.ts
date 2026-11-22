import type {
  DraftCyoaSetting,
  DraftInfoBoxSetting,
  DraftStylePreset,
  PlotStorySettings,
} from "../types/creator.js";
import { CHARACTER_ITEM_LABELS, SCENE_LABELS } from "./info-box.js";
import {
  INFO_BOX_CHARACTER_ITEM_TYPES,
  INFO_BOX_DATE_FORMAT_OPTIONS,
  INFO_BOX_SCENE_TYPES,
  STORYTELLING_STYLE_OPTIONS,
  STORY_DEVELOPMENT_STYLE_OPTIONS,
  STORY_DIFFICULTY_OPTIONS,
  STORY_MOOD_OPTIONS,
  STORY_PACING_OPTIONS,
  STORY_POV_OPTIONS,
  STORY_RESPONSE_LENGTH_OPTIONS,
  STORY_TENSE_OPTIONS,
  STYLE_PRESET_GROUPS,
} from "../types/story-style.js";
import type {
  InfoBoxCharacterItemType,
  InfoBoxDateFormat,
  InfoBoxSceneType,
  StoryStyleOption,
  StylePresetGroupKey,
} from "../types/story-style.js";

/**
 * Pure label lookups and draft readers for the creator editor's
 * "ストーリー演出" settings. The values and labels themselves live in
 * `src/types/story-style.ts` and `src/helpers/info-box.ts`; this module only
 * pairs them and re-exports the shared lists.
 *
 * @see zeta/src/components/creator/style-section.tsx
 * @see zeta/src/lib/plot-draft.ts:buildSectionBody
 */

export {
  INFO_BOX_CHARACTER_ITEM_TYPES,
  INFO_BOX_DATE_FORMAT_OPTIONS,
  INFO_BOX_SCENE_TYPES,
  STORYTELLING_STYLE_OPTIONS,
  STORY_DEVELOPMENT_STYLE_OPTIONS,
  STORY_DIFFICULTY_OPTIONS,
  STORY_MOOD_OPTIONS,
  STORY_PACING_OPTIONS,
  STORY_POV_OPTIONS,
  STORY_RESPONSE_LENGTH_OPTIONS,
  STORY_TENSE_OPTIONS,
  STYLE_PRESET_GROUPS,
};
export type {
  InfoBoxCharacterItemType,
  InfoBoxDateFormat,
  InfoBoxSceneType,
  KnownCyoaSettingType,
  KnownStorytellingStyle,
  StoryDevelopmentStyle,
  StoryDifficulty,
  StoryMood,
  StoryPacing,
  StoryPov,
  StoryResponseLength,
  StoryStyleOption,
  StoryTense,
  StorytellingStyle,
  StylePresetGroupKey,
} from "../types/story-style.js";

/**
 * Info box scene rows (`情報（場面）`) with the Japanese labels from
 * {@link SCENE_LABELS}, in the reference's default order.
 *
 * @see zeta/src/components/creator/intro-section.tsx:DEFAULT_SCENES
 */
export const INFO_BOX_SCENE_OPTIONS: readonly StoryStyleOption<InfoBoxSceneType>[] =
  INFO_BOX_SCENE_TYPES.map((value) => ({
    value,
    label: SCENE_LABELS[value] ?? value,
  }));

/**
 * Info box character item rows (`キャラクターの情報`) with the Japanese labels
 * from {@link CHARACTER_ITEM_LABELS}.
 *
 * @see zeta/src/components/creator/intro-section.tsx:DEFAULT_CHARACTER_ITEMS
 */
export const INFO_BOX_CHARACTER_ITEM_OPTIONS: readonly StoryStyleOption<InfoBoxCharacterItemType>[] =
  INFO_BOX_CHARACTER_ITEM_TYPES.map((value) => ({
    value,
    label: CHARACTER_ITEM_LABELS[value] ?? value,
  }));

function optionLabel(
  options: readonly StoryStyleOption[],
  value: string,
): string | undefined {
  return options.find((option) => option.value === value)?.label;
}

/**
 * Japanese label of one scalar `stylePreset` group value
 * (`undefined` when the value is not in the reference list).
 *
 * @example stylePresetLabel("difficulty", "HARD") // "難しい"
 *
 * @see zeta/src/components/creator/style-section.tsx:SCALAR_GROUPS
 */
export function stylePresetLabel(
  key: StylePresetGroupKey,
  value: string,
): string | undefined {
  const group = STYLE_PRESET_GROUPS.find((candidate) => candidate.key === key);
  return group ? optionLabel(group.options, value) : undefined;
}

/**
 * Japanese label of one mood value (`undefined` when unknown).
 *
 * @see zeta/src/components/creator/style-section.tsx:MOOD_OPTIONS
 */
export function storyMoodLabel(value: string): string | undefined {
  return optionLabel(STORY_MOOD_OPTIONS, value);
}

/**
 * Japanese label of one `storytellingStyle` value (`undefined` when unknown;
 * unlisted values are expected to exist).
 *
 * @see zeta/src/components/creator/style-section.tsx:STORYTELLING_OPTIONS
 */
export function storytellingStyleLabel(value: string): string | undefined {
  return optionLabel(STORYTELLING_STYLE_OPTIONS, value);
}

/**
 * Japanese label of one info box scene type (`undefined` when unknown). Falls
 * back to the raw value in {@link INFO_BOX_SCENE_OPTIONS}, like the reference
 * renderer (`SCENE_LABELS[scene.type] ?? scene.type`).
 *
 * @see zeta/src/lib/plot-draft.ts:SCENE_LABELS
 */
export function infoBoxSceneLabel(value: string): string | undefined {
  return SCENE_LABELS[value];
}

/**
 * Japanese label of one info box character item type (`undefined` when unknown).
 *
 * @see zeta/src/lib/plot-draft.ts:CHARACTER_ITEM_LABELS
 */
export function infoBoxCharacterItemLabel(value: string): string | undefined {
  return CHARACTER_ITEM_LABELS[value];
}

/**
 * Label of one `DATE` scene display format (`日付` / `時間経過`).
 *
 * @see zeta/src/components/creator/intro-section.tsx (scene-date-format select)
 */
export function infoBoxDateFormatLabel(
  value: InfoBoxDateFormat | (string & {}),
): string | undefined {
  return optionLabel(INFO_BOX_DATE_FORMAT_OPTIONS, value);
}

function asObject<T>(value: unknown): T | null {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as T)
    : null;
}

/**
 * Reads the three "settings" sections from a server draft the same way
 * `normalizeDraft` does: a missing or non-object value becomes `null` (the
 * reference's "設定しない" state for `stylePreset`).
 *
 * @see zeta/src/lib/plot-draft.ts:normalizeDraft
 */
export function storySettingsFromDraft(
  draft: Record<string, unknown> | null | undefined,
): PlotStorySettings {
  if (!draft) {
    return { stylePreset: null, infoBoxSetting: null, cyoaSetting: null };
  }
  return {
    stylePreset: asObject<DraftStylePreset>(draft.stylePreset),
    infoBoxSetting: asObject<DraftInfoBoxSetting>(draft.infoBoxSetting),
    cyoaSetting: asObject<DraftCyoaSetting>(draft.cyoaSetting),
  };
}

/**
 * Drops top-level keys whose value is `undefined`. The reference deletes an
 * unset scalar key instead of sending `null` (`style-section.tsx:setScalar`),
 * so a preset built from optional fields round-trips without `undefined` keys.
 * Unknown keys are kept.
 *
 * @see zeta/src/components/creator/style-section.tsx:patch
 */
export function compactStylePreset(preset: DraftStylePreset): DraftStylePreset {
  const compacted: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(preset)) {
    if (value !== undefined) compacted[key] = value;
  }
  return compacted as DraftStylePreset;
}
