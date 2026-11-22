/**
 * Plain TypeScript mirrors of the reference `schemas.ts` zod schemas (api-spec
 * §7.3). These describe validated response envelopes that are not already
 * covered by a named interface in the domain files.
 */

import type {
  GalleryImage,
  ImageSetResult,
  ProfileImageStyle,
} from "./images.js";
import type { LorebookListItem } from "./lorebooks.js";
import type { DiceTheme, PlotPluginState, WallpaperPreset } from "./plugins.js";

export interface ImageSetResults {
  results: ImageSetResult[];
}

export interface ImageUrlResponse {
  imageUrl: string;
}

export interface ProfileImageStyleList {
  styles: ProfileImageStyle[];
}

export interface ProfileImageJobIds {
  jobIds: string[];
}

export interface KeywordTest {
  hasAbusingKeyword: boolean;
}

export interface CheckPlotNameResult {
  warnKeywords?: string[] | null;
}

export interface HashtagSuggestion {
  hashtag: string;
  count?: number | null;
}

export interface HashtagAutocomplete {
  hashtags: HashtagSuggestion[];
}

export interface LorebookDetail {
  id: string;
  title: string;
  description?: string | null;
}

export interface LorebookList {
  lorebooks: LorebookListItem[];
  nextCursor?: string | null;
}

export interface PluginCatalog {
  plugins: Array<{
    id: string;
    displayName?: string | null;
    paid?: boolean | null;
  }>;
}

export interface PlotPlugins {
  plugins: PlotPluginState[];
}

export interface DiceThemes {
  items: DiceTheme[];
}

export interface PluginPutResponse {
  pluginId: string;
  value?: unknown;
}

export interface PhoneManifest {
  manifest?: {
    wallpaperPresets?: WallpaperPreset[];
  } | null;
}

export interface CommentSetting {
  windowStatus: string;
}

export interface GalleryList {
  images: GalleryImage[];
}

export interface CreatedRoom {
  id: string;
}
