// ---------------------------------------------------------------------------
// Creator (plot authoring). Wire shapes are taken from the official app's HAR.
// Every object is open-ended (`[key: string]: unknown`) so fields the editor does
// not touch survive a round trip through PATCH/PUT.
// ---------------------------------------------------------------------------

import type {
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
  StoryTense,
  StorytellingStyle,
} from "./story-style.js";

/**
 * Every plot status of the app's `PlotStatus` enum (`RELEASE`, `PRERELEASE`,
 * `FILTERED`, `DELETED`, `HARD_DELETED`), in its declaration order.
 *
 * @see r4['PlotStatus'] in index.android.decompiled.js
 */
export type CreatorPlotStatus =
  | "RELEASE"
  | "PRERELEASE"
  | "FILTERED"
  | "DELETED"
  | "HARD_DELETED";

/** Character entry. A newly added character is sent as `{}` and gets its id from the server. */
export interface DraftCharacter {
  id?: string;
  name?: string | null;
  description?: string | null;
  imageUrl?: string | null;
  [key: string]: unknown;
}

export interface DraftChatProfile {
  id: string;
  name?: string | null;
  imageUrl?: string | null;
  summary?: string | null;
  description?: string | null;
  isUsingDefaultName?: boolean;
  [key: string]: unknown;
}

export interface DraftExampleMessage {
  content?: string | null;
  sender?: string | null;
  senderName?: string | null;
  [key: string]: unknown;
}

export interface DraftExampleConversation {
  messages: DraftExampleMessage[];
  randomUsername?: string | null;
  [key: string]: unknown;
}

export interface DraftCyoaChoice {
  title?: string;
  text?: string;
  [key: string]: unknown;
}

export interface DraftIntroConversation {
  /** Text, infoBox and image messages. Only text messages are edited in the UI. */
  messages: DraftIntroMessage[];
  cyoaChoices?: { choices: DraftCyoaChoice[] } | null;
  [key: string]: unknown;
}

export interface DraftIntro {
  conversation: DraftIntroConversation;
  publicConversationMessageCount?: number | null;
  playerCharacterSelectionIndex?: number | null;
  backgroundAudioUrl?: string | null;
  backgroundAudioDurationSeconds?: number | null;
  [key: string]: unknown;
}

export interface DraftIntroTextMessage {
  type: "text";
  content: string;
  /** "BOT" or "USER" */
  senderType: string;
  /** "_NARRATOR_" for the narrator, a character id for a character, null for the user. */
  senderId: string | null;
  tempId?: string;
  [key: string]: unknown;
}

export interface DraftIntroMessage {
  type?: string;
  [key: string]: unknown;
}

export interface DraftAboutBlock {
  type?: string;
  content?: string | null;
  [key: string]: unknown;
}

export interface DraftAboutCharacter {
  characterId?: string;
  name?: string | null;
  description?: string | null;
  [key: string]: unknown;
}

export interface DraftAbout {
  contents: DraftAboutBlock[];
  characters: DraftAboutCharacter[];
  [key: string]: unknown;
}

/**
 * `stylePreset` of the "ストーリー演出" tab. The key set and every scalar value
 * are the app's full enums, so this interface has no index signature: unknown
 * keys are rejected by `validatePlotStorySettings` / `assertPlotStorySettings`
 * before a write request is sent.
 *
 * @see r4['StorytellingStyle'] etc. in index.android.decompiled.js
 */
export interface DraftStylePreset {
  difficulty?: StoryDifficulty;
  pacing?: StoryPacing;
  pov?: StoryPov;
  tense?: StoryTense;
  responseLength?: StoryResponseLength;
  developmentStyle?: StoryDevelopmentStyle;
  moods?: StoryMood[];
  storytellingStyle?: StorytellingStyle | null;
}

/** Alias of {@link DraftStylePreset}. */
export type StylePreset = DraftStylePreset;

/**
 * The three draft keys saved together by the editor's "settings" section.
 * `null` means the feature is off ("設定しない" for `stylePreset`).
 *
 * @see zeta/src/lib/plot-draft.ts:buildSectionBody
 */
export type PlotStorySettings = {
  stylePreset: DraftStylePreset | null;
  infoBoxSetting: DraftInfoBoxSetting | null;
  cyoaSetting: DraftCyoaSetting | null;
};

/**
 * One info box scene row. The shape is exact: the app's `SceneInfoBoxItem`
 * base class declares `type` + `enabled`, and only `DATE` adds `format`.
 *
 * @see r4['SceneInfoBoxItemType'] in index.android.decompiled.js
 */
export interface DraftInfoBoxScene {
  type: InfoBoxSceneType;
  enabled: boolean;
  /** Only used by `DATE` scenes: `DATE` (年月日) or `DAY_COUNT` (時間経過). */
  format?: InfoBoxDateFormat | null;
}

/**
 * One info box character row (`type` + `enabled`).
 *
 * @see r4['CharacterInfoBoxItemType'] in index.android.decompiled.js
 */
export interface DraftInfoBoxItem {
  type: InfoBoxCharacterItemType;
  enabled: boolean;
}

/** `infoBoxSetting` of the editor: scene rows and character item rows. */
export interface DraftInfoBoxSetting {
  scenes: DraftInfoBoxScene[];
  characters: DraftInfoBoxItem[];
}

/** `cyoaSetting` of the editor: whether choices are offered, and their format. */
export interface DraftCyoaSetting {
  enabled: boolean;
  type: CyoaType;
}

export interface DraftPluginEntry {
  pluginId: string;
  value: unknown;
  [key: string]: unknown;
}

/** Editable draft of a plot. Unknown keys are kept in the index signature. */
export interface PlotDraft {
  name: string | null;
  imageUrl: string | null;
  shortDescription: string | null;
  longDescription: string | null;
  narrator: string | null;
  characters: DraftCharacter[];
  chatProfiles: DraftChatProfile[];
  exampleConversations: DraftExampleConversation[];
  intros: DraftIntro[];
  about: DraftAbout | null;
  hashtags: string[];
  lorebookIds: string[];
  creatorComment: string | null;
  isCreatorCommentPublic: boolean;
  isAboutPublic: boolean;
  isExampleConversationPublic: boolean;
  stylePreset: DraftStylePreset | null;
  infoBoxSetting: DraftInfoBoxSetting | null;
  cyoaSetting: DraftCyoaSetting | null;
  plugins: DraftPluginEntry[] | null;
  [key: string]: unknown;
}

/**
 * Server draft of a plot, as returned in `CreatorPlot.draft`. Mostly
 * {@link PlotDraft}, except that the server spells the example conversations
 * with the singular key `exampleConversation`; `normalizeDraft` maps it to
 * `exampleConversations` (and accepts the plural key as a fallback).
 */
export type CreatorPlotDraft = Partial<PlotDraft> & {
  exampleConversation?: DraftExampleConversation[] | null;
};

/** Plot as returned by `GET /v1/plots/{plotId}/creator` (and by POST/PATCH/PUT). */
export interface CreatorPlot {
  id: string;
  status: CreatorPlotStatus;
  isPrivate?: boolean | null;
  name?: string | null;
  imageUrl?: string | null;
  updatedAt?: string | null;
  releasedAt?: string | null;
  /** Non-null while the plot can still be edited; may also be returned after publishing. */
  draft?: CreatorPlotDraft | null;
  [key: string]: unknown;
}

export interface CreatorPlotListResponse {
  plots: CreatorPlot[];
  nextCursor?: string | null;
}

/**
 * Period of `GET /v1/creators/dashboard/plots/{plotId}/stats`.
 *
 * The official app's `StatDuration` enum contains only these two values:
 * `WEEK` = last 7 days (the dashboard's default) and `MONTH` = last 30 days.
 *
 * @see resolveDurationParam / StatDuration in index.android.decompiled.js
 */
export type CreatorPlotStatsDuration = "WEEK" | "MONTH";

/**
 * Five-step evaluation level of a creator dashboard metric
 * (`EvaluationLevel` in the app).
 */
export type CreatorPlotStatsLevel =
  | "EXCELLENT"
  | "ABOVE_AVERAGE"
  | "AVERAGE"
  | "BELOW_AVERAGE"
  | "POOR";

/** One evaluated metric: value, benchmark average and the app's evaluation level. */
export interface CreatorPlotStatsMetric {
  value: number;
  average: number;
  level: CreatorPlotStatsLevel;
}

/** One point of a daily chart (`CreatorDashboardPlotStatsApiDtoChartDateEntry`). */
export interface CreatorPlotStatsDailyPoint {
  date: string;
  count: number;
}

/**
 * Stats block shared by the top level, `total` and every `byLanguage[].stats`.
 *
 * `showUserCount` is the dashboard's "impressions" metric (unique users who saw
 * the plot). `showToPress` is the click rate from impressions, `pressToPlay` is
 * the talk conversion rate, and `playToSuccess` is the 10-minute talk
 * conversion rate. Metric objects are `null` until the server has data.
 */
export interface CreatorPlotStatsScope {
  interactionCount: number;
  /** Null in `total` / `byLanguage[].stats` for some periods (e.g. MONTH). */
  interactionCountIncrease: number | null;
  interactionCountPercentRank: number | null;
  interactionCountDaily: CreatorPlotStatsDailyPoint[];
  showUserCount: CreatorPlotStatsMetric | null;
  showUserCountPercentRank: number | null;
  /** Null in a per-language block when that language has no impression data. */
  showUserCountDaily: CreatorPlotStatsDailyPoint[] | null;
  showToPress: CreatorPlotStatsMetric | null;
  pressToPlay: CreatorPlotStatsMetric | null;
  playToSuccess: CreatorPlotStatsMetric | null;
}

export interface CreatorPlotStatsLanguageScope {
  language: string;
  stats: CreatorPlotStatsScope;
}

/**
 * Response of `GET /v1/creators/dashboard/plots/{plotId}/stats`.
 *
 * The top-level fields match `total` (all languages combined); `byLanguage`
 * contains one block per language with data.
 */
export interface CreatorPlotStatsResponse extends CreatorPlotStatsScope {
  plotId: string;
  total: CreatorPlotStatsScope;
  byLanguage: CreatorPlotStatsLanguageScope[];
}

export interface CropCoordinates {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

export type KeywordTestType =
  | "ABUSING_PLOT_PROMPT"
  | "ABUSING_PLOT_HASHTAG";
