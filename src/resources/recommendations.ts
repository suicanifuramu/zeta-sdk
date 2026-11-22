import { path } from "../core/path.js";
import type {
  RecommendQuotaResponse,
  RecommendedResponse,
  RefreshRecommendedResponse,
} from "../types/recommendations.js";
import { Resource } from "./base.js";

/** Per-call options shared by the recommendation endpoints. */
export interface RecommendationRequestOptions {
  signal?: AbortSignal;
}

/** Recommended replies panel (api-spec §5.8). */
export class RecommendationsResource extends Resource {
  /**
   * Current recommended replies (`recommendedMessages`, falling back to `messages`).
   *
   * `GET /v1/rooms/{roomId}/recommended-messages`
   *
   * @see api.ts:getRecommended
   */
  get(
    roomId: string,
    options: RecommendationRequestOptions = {},
  ): Promise<RecommendedResponse> {
    return this.http.request<RecommendedResponse>(
      "GET",
      path`/v1/rooms/${roomId}/recommended-messages`,
      { signal: options.signal },
    );
  }

  /**
   * Generates a new batch of recommendations (no body); re-fetch with `get`.
   *
   * `POST /v1/rooms/{roomId}/recommended-messages/multiple`
   *
   * @see api.ts:refreshRecommended
   */
  refresh(
    roomId: string,
    options: RecommendationRequestOptions = {},
  ): Promise<RefreshRecommendedResponse> {
    return this.http.request<RefreshRecommendedResponse>(
      "POST",
      path`/v1/rooms/${roomId}/recommended-messages/multiple`,
      { signal: options.signal },
    );
  }

  /**
   * Remaining recommendation quota (`remainCount` / `remainingCount`).
   *
   * `GET /v1/recommended-messages/quota`
   *
   * @see api.ts:getRecommendQuota
   */
  quota(
    options: RecommendationRequestOptions = {},
  ): Promise<RecommendQuotaResponse> {
    return this.http.request<RecommendQuotaResponse>(
      "GET",
      "/v1/recommended-messages/quota",
      { signal: options.signal },
    );
  }
}
