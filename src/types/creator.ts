// ---------------------------------------------------------------------------
// Creator (plot authoring). Wire shapes are taken from the official app's HAR.
// Every object is open-ended (`[key: string]: unknown`) so fields the editor does
// not touch survive a round trip through PATCH/PUT.
// ---------------------------------------------------------------------------

import type {
  InfoBoxCharacterItemType,
  InfoBoxDateFormat,
  InfoBoxSceneType,
  KnownCyoaSettingType,
  StoryDevelopmentStyle,
  StoryDifficulty,
  StoryMood,
  StoryPacing,
  StoryPov,
  StoryResponseLength,
  StoryTense,
  StorytellingStyle,
} from "./story-style.js";

export type CreatorPlotStatus =
  | "PRERELEASE"
  | "RELEASE"
  | "FILTERED"
  | "DELETED"
  | "HARD_DELETED"
  | (string & {});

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
 * `stylePreset` of the "ストーリー演出" tab. The scalar values are the reference
 * UI's exact enums; `storytellingStyle` keeps an open arm because the reference
 * list is not confirmed complete. Unknown keys survive a PATCH/PUT round trip.
 *
 * @see zeta/src/components/creator/style-section.tsx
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
  [key: string]: unknown;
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

export interface DraftInfoBoxScene {
  /** Known values are {@link InfoBoxSceneType}; unknown ones are kept as-is. */
  type: InfoBoxSceneType | (string & {});
  enabled: boolean;
  /** Only used by `DATE` scenes: `DATE` (日付) or `DAY_COUNT` (時間経過). */
  format?: InfoBoxDateFormat | (string & {}) | null;
  [key: string]: unknown;
}

export interface DraftInfoBoxItem {
  /** Known values are {@link InfoBoxCharacterItemType}; unknown ones are kept as-is. */
  type: InfoBoxCharacterItemType | (string & {});
  enabled: boolean;
  [key: string]: unknown;
}

export interface DraftInfoBoxSetting {
  scenes: DraftInfoBoxScene[];
  characters: DraftInfoBoxItem[];
  [key: string]: unknown;
}

export interface DraftCyoaSetting {
  enabled: boolean;
  /**
   * Only `"DIALOGUE"` is observed (the reference's default when the setting is
   * created); the field stays open-ended for future server values.
   */
  type: KnownCyoaSettingType | (string & {});
  [key: string]: unknown;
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

export interface CropCoordinates {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

export type KeywordTestType =
  | "ABUSING_PLOT_PROMPT"
  | "ABUSING_PLOT_HASHTAG";
