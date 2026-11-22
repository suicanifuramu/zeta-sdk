import { path } from "../core/path.js";
import type {
  ApiHomeResponse,
  ApiRankingResponse,
  GenreRankingResponse,
  LikedPlotsResponse,
  PlotRankingOptions,
  SimilarPlotsResponse,
  SpecialCurationResponse,
} from "../types/index.js";
import { Resource } from "./base.js";

/** Home plots, curation, banners/popups, feature flags and rankings. */
export class DiscoveryResource extends Resource {
  /**
   * One page of home plots. The cursor is omitted while empty; `limit` defaults to
   * 16 (the home screen passes 20).
   *
   * `GET /v1/infinite-plots?limit=<n>&cursor=<cursor>`
   *
   * @see api.ts:getHomePlots
   */
  async getHome(
    options: { limit?: number; cursor?: string; signal?: AbortSignal } = {},
  ): Promise<ApiHomeResponse> {
    const { limit = 16, cursor = "", signal } = options;
    return this.http.request<ApiHomeResponse>("GET", "/v1/infinite-plots", {
      query: { limit, cursor: cursor || undefined },
      signal,
    });
  }

  /**
   * Special curation (plots, banners and highlighted plots).
   *
   * `GET /v1/special-curation`
   *
   * @see api.ts:getSpecialCuration
   */
  async getSpecialCuration(
    options: { signal?: AbortSignal } = {},
  ): Promise<SpecialCurationResponse> {
    return this.http.request<SpecialCurationResponse>(
      "GET",
      "/v1/special-curation",
      { signal: options.signal },
    );
  }

  /**
   * Banners (raw response; the reference types this `unknown`).
   *
   * `GET /v1/banners`
   *
   * @see api.ts:getBanners
   */
  async getBanners(options: { signal?: AbortSignal } = {}): Promise<unknown> {
    return this.http.request<unknown>("GET", "/v1/banners", {
      signal: options.signal,
    });
  }

  /**
   * Popups (raw response; the reference types this `unknown`).
   *
   * `GET /v1/popups`
   *
   * @see api.ts:getPopups
   */
  async getPopups(options: { signal?: AbortSignal } = {}): Promise<unknown> {
    return this.http.request<unknown>("GET", "/v1/popups", {
      signal: options.signal,
    });
  }

  /**
   * Feature flag by name (raw response; the reference types this `unknown`).
   *
   * `GET /v1/feature-flags/{name}`
   *
   * @see api.ts:getFeatureFlag
   */
  async getFeatureFlag(
    name: string,
    options: { signal?: AbortSignal } = {},
  ): Promise<unknown> {
    return this.http.request<unknown>(
      "GET",
      path`/v1/feature-flags/${name}`,
      { signal: options.signal },
    );
  }

  /**
   * Genre ranking.
   *
   * `GET /v1/genres/ranking`
   *
   * @see api.ts:getGenresRanking
   */
  async getGenreRanking(
    options: { signal?: AbortSignal } = {},
  ): Promise<GenreRankingResponse> {
    return this.http.request<GenreRankingResponse>(
      "GET",
      "/v1/genres/ranking",
      { signal: options.signal },
    );
  }

  /**
   * Plot ranking. `type` defaults to `BEST` (100 requests it from the UI) and
   * `TREND` is sent as `TRENDING`; `filterType` is always `GENRE`.
   *
   * `GET /v1/plots/ranking?limit&gender&type&filterType=GENRE&filterValues`
   *
   * @see api.ts:getRanking
   */
  async getRanking(
    options: PlotRankingOptions & { signal?: AbortSignal } = {},
  ): Promise<ApiRankingResponse> {
    const {
      type = "BEST",
      limit = 20,
      filterValues = "all",
      signal,
    } = options;
    const gender =
      options.gender ?? (this.http.state.gender || "MALE");
    return this.http.request<ApiRankingResponse>("GET", "/v1/plots/ranking", {
      query: {
        limit,
        gender,
        type: type === "TREND" ? "TRENDING" : type,
        filterType: "GENRE",
        filterValues,
      },
      signal,
    });
  }

  /**
   * Plots the current user liked. `limit` defaults to 30.
   *
   * `GET /v1/plots/liked?limit=<n>`
   *
   * @see api.ts:getLikedPlots
   */
  async getLikedPlots(
    limit = 30,
    options: { signal?: AbortSignal } = {},
  ): Promise<LikedPlotsResponse> {
    return this.http.request<LikedPlotsResponse>("GET", "/v1/plots/liked", {
      query: { limit },
      signal: options.signal,
    });
  }

  /**
   * Plots similar to the given one. `limit` defaults to 12.
   *
   * `GET /v1/plots/{plotId}/similar-plots?limit=<n>`
   *
   * @see api.ts:getSimilarPlots
   */
  async getSimilarPlots(
    plotId: string,
    limit = 12,
    options: { signal?: AbortSignal } = {},
  ): Promise<SimilarPlotsResponse> {
    return this.http.request<SimilarPlotsResponse>(
      "GET",
      path`/v1/plots/${plotId}/similar-plots`,
      { query: { limit }, signal: options.signal },
    );
  }
}
