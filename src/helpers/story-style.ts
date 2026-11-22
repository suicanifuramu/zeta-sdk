import { ZetaValidationError } from "../core/errors.js";
import type {
  DraftCyoaSetting,
  DraftInfoBoxSetting,
  DraftStylePreset,
  PlotStorySettings,
} from "../types/creator.js";
import { CHARACTER_ITEM_LABELS, SCENE_LABELS } from "./info-box.js";
import {
  CYOA_TYPE_OPTIONS,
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
  CyoaType,
  InfoBoxCharacterItemType,
  InfoBoxDateFormat,
  InfoBoxSceneType,
  StoryStyleOption,
  StylePresetGroupKey,
} from "../types/story-style.js";

/**
 * Pure label lookups, draft readers and validators for the creator editor's
 * "ストーリー演出" settings. The values and labels themselves live in
 * `src/types/story-style.ts` and `src/helpers/info-box.ts`; this module only
 * pairs them, re-exports the shared lists, and checks outgoing write bodies.
 *
 * @see r4['StorytellingStyle'] etc. in index.android.decompiled.js
 */

export {
  CYOA_TYPE_OPTIONS,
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
  CyoaType,
  InfoBoxCharacterItemType,
  InfoBoxDateFormat,
  InfoBoxSceneType,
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
 * {@link SCENE_LABELS}, in the app's enum order.
 */
export const INFO_BOX_SCENE_OPTIONS: readonly StoryStyleOption<InfoBoxSceneType>[] =
  INFO_BOX_SCENE_TYPES.map((value) => ({
    value,
    label: SCENE_LABELS[value] ?? value,
  }));

/**
 * Info box character item rows (`キャラクターの情報`) with the Japanese labels
 * from {@link CHARACTER_ITEM_LABELS}, in the app's enum order.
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
 * (`undefined` when the value is not in the app's list).
 *
 * @example stylePresetLabel("difficulty", "HARD") // "難しい"
 */
export function stylePresetLabel(
  key: StylePresetGroupKey,
  value: string,
): string | undefined {
  const group = STYLE_PRESET_GROUPS.find((candidate) => candidate.key === key);
  return group ? optionLabel(group.options, value) : undefined;
}

/** Japanese label of one mood value (`undefined` when unknown). */
export function storyMoodLabel(value: string): string | undefined {
  return optionLabel(STORY_MOOD_OPTIONS, value);
}

/** Japanese label of one `storytellingStyle` value (`undefined` when unknown). */
export function storytellingStyleLabel(value: string): string | undefined {
  return optionLabel(STORYTELLING_STYLE_OPTIONS, value);
}

/**
 * Japanese label of one info box scene type (`undefined` when unknown). Falls
 * back to the raw value in {@link INFO_BOX_SCENE_OPTIONS}, like the reference
 * renderer (`SCENE_LABELS[scene.type] ?? scene.type`).
 */
export function infoBoxSceneLabel(value: string): string | undefined {
  return SCENE_LABELS[value];
}

/** Japanese label of one info box character item type (`undefined` when unknown). */
export function infoBoxCharacterItemLabel(value: string): string | undefined {
  return CHARACTER_ITEM_LABELS[value];
}

/** Label of one `DATE` scene display format (`年月日` / `時間経過`). */
export function infoBoxDateFormatLabel(
  value: InfoBoxDateFormat,
): string | undefined {
  return optionLabel(INFO_BOX_DATE_FORMAT_OPTIONS, value);
}

/** Japanese label of one `cyoaSetting.type` value (`undefined` when unknown). */
export function cyoaTypeLabel(value: CyoaType): string | undefined {
  return optionLabel(CYOA_TYPE_OPTIONS, value);
}

// ---------------------------------------------------------------------------
// Write validation
// ---------------------------------------------------------------------------

const STYLE_PRESET_KEYS = [
  ...STYLE_PRESET_GROUPS.map((group) => group.key),
  "moods",
  "storytellingStyle",
] as const;

const SCALAR_STYLE_VALUES: ReadonlyMap<StylePresetGroupKey, ReadonlySet<string>> =
  new Map(
    STYLE_PRESET_GROUPS.map((group) => [
      group.key,
      new Set<string>(group.options.map((option) => option.value)),
    ]),
  );

const MOOD_VALUES: ReadonlySet<string> = new Set(
  STORY_MOOD_OPTIONS.map((option) => option.value),
);
const STORYTELLING_VALUES: ReadonlySet<string> = new Set(
  STORYTELLING_STYLE_OPTIONS.map((option) => option.value),
);
const SCENE_VALUES: ReadonlySet<string> = new Set(INFO_BOX_SCENE_TYPES);
const DATE_FORMAT_VALUES: ReadonlySet<string> = new Set(
  INFO_BOX_DATE_FORMAT_OPTIONS.map((option) => option.value),
);
const CHARACTER_ITEM_VALUES: ReadonlySet<string> = new Set(
  INFO_BOX_CHARACTER_ITEM_TYPES,
);
const CYOA_TYPE_VALUES: ReadonlySet<string> = new Set(
  CYOA_TYPE_OPTIONS.map((option) => option.value),
);

const INFO_BOX_SETTING_KEYS = ["scenes", "characters"] as const;
const INFO_BOX_SCENE_KEYS = ["type", "enabled", "format"] as const;
const INFO_BOX_ITEM_KEYS = ["type", "enabled"] as const;
const CYOA_SETTING_KEYS = ["enabled", "type"] as const;

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function describeValue(value: unknown): string {
  if (typeof value === "string") return JSON.stringify(value);
  if (value === null) return "null";
  if (value === undefined) return "undefined";
  if (Array.isArray(value)) return "array";
  return `${typeof value} ${String(value)}`;
}

function checkUnknownKeys(
  issues: string[],
  field: string,
  value: Record<string, unknown>,
  allowed: readonly string[],
): void {
  const allowedSet = new Set(allowed);
  for (const key of Object.keys(value)) {
    if (!allowedSet.has(key)) {
      issues.push(
        `${field}.${key}: unknown key (expected ${allowed.join(", ")})`,
      );
    }
  }
}

function checkEnumValue(
  issues: string[],
  field: string,
  value: unknown,
  allowed: ReadonlySet<string>,
  kind: string,
): void {
  if (typeof value !== "string" || !allowed.has(value)) {
    issues.push(
      `${field}: unknown ${kind} ${describeValue(value)} ` +
        `(expected ${[...allowed].join(", ")})`,
    );
  }
}

function validateStylePreset(value: unknown, issues: string[]): void {
  if (value === null || value === undefined) return;
  const field = "stylePreset";
  if (!isRecord(value)) {
    issues.push(`${field}: expected an object or null`);
    return;
  }

  checkUnknownKeys(issues, field, value, STYLE_PRESET_KEYS);

  for (const group of STYLE_PRESET_GROUPS) {
    const scalar = value[group.key];
    if (scalar === undefined) continue;
    const allowed = SCALAR_STYLE_VALUES.get(group.key);
    if (allowed) {
      checkEnumValue(issues, `${field}.${group.key}`, scalar, allowed, "value");
    }
  }

  const moods = value.moods;
  if (moods !== undefined) {
    if (!Array.isArray(moods)) {
      issues.push(`${field}.moods: expected an array of mood values`);
    } else {
      moods.forEach((mood, index) => {
        checkEnumValue(
          issues,
          `${field}.moods[${index}]`,
          mood,
          MOOD_VALUES,
          "mood",
        );
      });
    }
  }

  const storytellingStyle = value.storytellingStyle;
  if (storytellingStyle !== undefined && storytellingStyle !== null) {
    checkEnumValue(
      issues,
      `${field}.storytellingStyle`,
      storytellingStyle,
      STORYTELLING_VALUES,
      "value",
    );
  }
}

function validateInfoBoxScene(
  value: unknown,
  index: number,
  issues: string[],
): void {
  const field = `infoBoxSetting.scenes[${index}]`;
  if (!isRecord(value)) {
    issues.push(`${field}: expected an object`);
    return;
  }

  checkUnknownKeys(issues, field, value, INFO_BOX_SCENE_KEYS);

  if (value.type === undefined) {
    issues.push(`${field}.type: missing scene type`);
  } else {
    checkEnumValue(issues, `${field}.type`, value.type, SCENE_VALUES, "scene type");
  }

  if (typeof value.enabled !== "boolean") {
    issues.push(`${field}.enabled: expected a boolean`);
  }

  if (value.format !== undefined && value.format !== null) {
    checkEnumValue(
      issues,
      `${field}.format`,
      value.format,
      DATE_FORMAT_VALUES,
      "date format",
    );
  }
}

function validateInfoBoxItem(
  value: unknown,
  index: number,
  issues: string[],
): void {
  const field = `infoBoxSetting.characters[${index}]`;
  if (!isRecord(value)) {
    issues.push(`${field}: expected an object`);
    return;
  }

  checkUnknownKeys(issues, field, value, INFO_BOX_ITEM_KEYS);

  if (value.type === undefined) {
    issues.push(`${field}.type: missing character item type`);
  } else {
    checkEnumValue(
      issues,
      `${field}.type`,
      value.type,
      CHARACTER_ITEM_VALUES,
      "character item type",
    );
  }

  if (typeof value.enabled !== "boolean") {
    issues.push(`${field}.enabled: expected a boolean`);
  }
}

function validateInfoBoxSetting(value: unknown, issues: string[]): void {
  if (value === null || value === undefined) return;
  const field = "infoBoxSetting";
  if (!isRecord(value)) {
    issues.push(`${field}: expected an object or null`);
    return;
  }

  checkUnknownKeys(issues, field, value, INFO_BOX_SETTING_KEYS);

  if (!Array.isArray(value.scenes)) {
    issues.push(`${field}.scenes: expected an array of scene rows`);
  } else {
    value.scenes.forEach((scene, index) =>
      validateInfoBoxScene(scene, index, issues),
    );
  }

  if (!Array.isArray(value.characters)) {
    issues.push(`${field}.characters: expected an array of character rows`);
  } else {
    value.characters.forEach((item, index) =>
      validateInfoBoxItem(item, index, issues),
    );
  }
}

function validateCyoaSetting(value: unknown, issues: string[]): void {
  if (value === null || value === undefined) return;
  const field = "cyoaSetting";
  if (!isRecord(value)) {
    issues.push(`${field}: expected an object or null`);
    return;
  }

  checkUnknownKeys(issues, field, value, CYOA_SETTING_KEYS);

  if (typeof value.enabled !== "boolean") {
    issues.push(`${field}.enabled: expected a boolean`);
  }

  if (value.type === undefined) {
    issues.push(`${field}.type: missing CYOA type`);
  } else {
    checkEnumValue(
      issues,
      `${field}.type`,
      value.type,
      CYOA_TYPE_VALUES,
      "CYOA type",
    );
  }
}

/**
 * Checks the outgoing `stylePreset` / `infoBoxSetting` / `cyoaSetting` of a
 * plot write against the app's complete enums and key sets. Returns one message
 * per issue (empty when the values are valid); `null`/`undefined` sections are
 * accepted as "設定しない". No request is made.
 *
 * @example
 * validatePlotStorySettings({ stylePreset: { difficulty: "EXPERT" } })
 * // ['stylePreset.difficulty: unknown value "EXPERT" (expected ...)']
 */
export function validatePlotStorySettings(settings: unknown): string[] {
  const issues: string[] = [];
  if (settings === null || settings === undefined) return issues;
  if (!isRecord(settings)) {
    issues.push("settings: expected an object");
    return issues;
  }

  validateStylePreset(settings.stylePreset, issues);
  validateInfoBoxSetting(settings.infoBoxSetting, issues);
  validateCyoaSetting(settings.cyoaSetting, issues);
  return issues;
}

/**
 * Throws a {@link ZetaValidationError} (a {@link ZetaError}) when
 * {@link validatePlotStorySettings} finds an unknown key or enum value.
 */
export function assertPlotStorySettings(settings: unknown): void {
  const issues = validatePlotStorySettings(settings);
  if (issues.length > 0) throw new ZetaValidationError(issues);
}

function asObject<T>(value: unknown): T | null {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as T)
    : null;
}

/**
 * Reads the three "settings" sections from a server draft the same way
 * `normalizeDraft` does: a missing or non-object value becomes `null` (the
 * reference's "設定しない" state for `stylePreset`). The values are returned
 * unchanged; their types assume the app's closed enums.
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
 * Unknown keys are rejected later by {@link validatePlotStorySettings}.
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
