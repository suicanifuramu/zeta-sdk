import type { Plot } from "./plots.js";

export interface PlotSearchItem {
  type: string;
  plot: Plot;
}

export interface PlotSearchResponse {
  items?: PlotSearchItem[];
  nextCursor?: string | null;
  requestId?: string;
}

export type PlotSearchOrder =
  | "RECOMMENDED"
  | "LATEST"
  | "MALE_RECOMMENDED"
  | "FEMALE_RECOMMENDED";

export interface PlotSearchOptions {
  order?: PlotSearchOrder;
  limit?: number;
  cursor?: string;
  /** Tracking hint the web client sends for keyword chips: RECOMMEND / RELATED. */
  source?: string;
}

export interface SearchSuggestion {
  hashtag: string;
  count?: number;
}
