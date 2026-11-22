import type {
  PlotSearchOptions,
  PlotSearchResponse,
  SearchSuggestion,
} from "../types/index.js";
import { Resource } from "./base.js";

/** Keyword search, result count and hashtag autocomplete. */
export class SearchResource extends Resource {
  /**
   * Search plots. `order` defaults to `RECOMMENDED`, `limit` to 18; `cursor` and
   * `source` are omitted while empty.
   *
   * `GET /v2/plots/search?keyword&order&limit[&cursor][&source]`
   *
   * @see api.ts:searchPlots
   */
  async plots(
    keyword: string,
    options: PlotSearchOptions & { signal?: AbortSignal } = {},
  ): Promise<PlotSearchResponse> {
    const {
      order = "RECOMMENDED",
      limit = 18,
      cursor = "",
      source,
      signal,
    } = options;
    return this.http.request<PlotSearchResponse>("GET", "/v2/plots/search", {
      query: {
        keyword,
        order,
        limit,
        cursor: cursor || undefined,
        source: source || undefined,
      },
      signal,
    });
  }

  /**
   * Number of plots matching the keyword. Returns `0` when the response has no
   * `count`.
   *
   * `GET /v2/plots/search/plot-count?keyword=<keyword>`
   *
   * @see api.ts:getPlotSearchCount
   */
  async count(
    keyword: string,
    options: { signal?: AbortSignal } = {},
  ): Promise<number> {
    const data = await this.http.request<{ count?: number }>(
      "GET",
      "/v2/plots/search/plot-count",
      { query: { keyword }, signal: options.signal },
    );
    return data?.count ?? 0;
  }

  /**
   * Hashtag suggestions for the search box, with non-empty hashtags only. Sent as
   * a web client because the android client type gets `APP_UPDATE_REQUIRED` here.
   *
   * `GET /v1/plots/search/autocomplete?keyword=<keyword>`
   *
   * @see api.ts:getSearchSuggestions
   */
  async suggestions(
    keyword: string,
    options: { signal?: AbortSignal } = {},
  ): Promise<SearchSuggestion[]> {
    const data = await this.http.request<{ hashtags?: SearchSuggestion[] }>(
      "GET",
      "/v1/plots/search/autocomplete",
      {
        query: { keyword },
        headers: { "x-client-type": "web", "x-device-type": "pc_web" },
        signal: options.signal,
      },
    );
    return (data.hashtags ?? []).filter((item) => Boolean(item?.hashtag));
  }

  /**
   * Hashtag suggestions for the creator hashtag editor. Same path as
   * {@link suggestions} but with the normal app headers.
   *
   * `GET /v1/plots/search/autocomplete?keyword=<keyword>`
   *
   * @see api.ts:searchHashtagSuggestions
   */
  async hashtags(
    keyword: string,
    options: { signal?: AbortSignal } = {},
  ): Promise<string[]> {
    const data = await this.http.request<{ hashtags?: SearchSuggestion[] }>(
      "GET",
      "/v1/plots/search/autocomplete",
      { query: { keyword }, signal: options.signal },
    );
    return (data.hashtags ?? []).map((item) => item.hashtag);
  }
}
