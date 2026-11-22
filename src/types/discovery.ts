import type { Plot } from "./plots.js";

export interface ApiHomeResponse {
  plots?: Plot[];
  cursor?: string;
  nextCursor?: string;
  roomId?: string;
}

export interface ApiRankingResponse {
  rankings?: Plot[];
  roomId?: string;
}

/** Options for `GET /v1/plots/ranking` (`api.ts:getRanking`). */
export interface PlotRankingOptions {
  /** `TREND` is translated to `TRENDING`. Defaults to `"BEST"`. */
  type?: string;
  /** Defaults to 20. */
  limit?: number;
  /** Genre filter values, comma separated. Defaults to `"all"`. */
  filterValues?: string;
  /**
   * Falls back to the gender stored on the client (`account.getMe()` /
   * `zeta.setGender()`), then to `"MALE"`, like `getGender() || "MALE"` in the
   * reference.
   */
  gender?: string;
}

export interface SpecialCurationResponse {
  plots?: Plot[];
  banners?: Banner[];
  specialPlots?: Plot[];
}

export interface Banner {
  id: string;
  imageUrl: string;
  linkUrl?: string;
  title?: string;
  description?: string;
}

export interface Popup {
  id: string;
  title: string;
  message: string;
  imageUrl?: string;
  actionUrl?: string;
  actionText?: string;
}

export interface FeatureFlagResponse {
  enabled: boolean;
  name: string;
  config?: Record<string, unknown>;
}

export interface GenreRankingResponse {
  genres?: Array<{
    id: string;
    name: string;
    rank: number;
    plotCount: number;
  }>;
}
