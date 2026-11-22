import { path } from "../../core/path.js";
import type {
  LorebookListResponse,
  LorebookSummary,
} from "../../types/lorebooks.js";
import { Resource } from "../base.js";

/** Parameters of the lorebook recommendation list. */
export interface LorebookRecommendParams {
  /** Defaults to 20. */
  limit?: number;
  cursor?: string | null;
}

/** Options accepted by every lorebook request. */
export interface CreatorLorebooksRequestOptions {
  signal?: AbortSignal;
}

/** Lorebook discovery endpoints (§5.15). */
export class CreatorLorebooksResource extends Resource {
  /**
   * One page of recommended lorebooks.
   *
   * `GET /v1/lorebooks/discovery/recommend?limit=<n>[&cursor]`
   *
   * @see api.ts:getLorebookRecommendations
   */
  recommendations(
    params: LorebookRecommendParams = {},
    options: CreatorLorebooksRequestOptions = {},
  ): Promise<LorebookListResponse> {
    return this.http.request<LorebookListResponse>(
      "GET",
      "/v1/lorebooks/discovery/recommend",
      {
        query: { limit: params.limit ?? 20, cursor: params.cursor || undefined },
        signal: options.signal,
      },
    );
  }

  /**
   * Loads one lorebook.
   *
   * `GET /v1/lorebooks/{lorebookId}`
   *
   * @see api.ts:getLorebookDetail
   */
  detail(
    lorebookId: string,
    options: CreatorLorebooksRequestOptions = {},
  ): Promise<LorebookSummary> {
    return this.http.request<LorebookSummary>(
      "GET",
      path`/v1/lorebooks/${lorebookId}`,
      { signal: options.signal },
    );
  }
}
