import { path } from "../core/path.js";
import { normalizeGender } from "../core/state.js";
import type {
  CoinBalanceResponse,
  CreatorStatsResponse,
  MyProfileResponse,
  NotificationTimeResponse,
  ProConversionStatusResponse,
  PromotionEligibilityResponse,
  SessionOverview,
  StoreProductsResponse,
  SubscriptionResponse,
  UserChatProfilesResponse,
} from "../types/index.js";
import { Resource } from "./base.js";

function valueOrNull<T>(result: PromiseSettledResult<T>): T | null {
  return result.status === "fulfilled" ? result.value : null;
}

/** Users, coins, zeta-pass, notifications, store products and the session overview. */
export class AccountResource extends Resource {
  /**
   * Current user's profile. Stores the profile gender on the client (the
   * reference calls `setGender(profile.gender)` after a session refresh).
   *
   * `GET /v1/users/me`
   *
   * @see api.ts:getMyProfile
   */
  async getMe(options: { signal?: AbortSignal } = {}): Promise<MyProfileResponse> {
    const profile = await this.http.request<MyProfileResponse>(
      "GET",
      "/v1/users/me",
      { signal: options.signal },
    );
    if (typeof profile.gender === "string") {
      this.http.state.gender = normalizeGender(profile.gender);
    }
    return profile;
  }

  /**
   * Coin balance (free and paid).
   *
   * `GET /v1/coin/balance`
   *
   * @see api.ts:getCoinBalance
   */
  async getCoinBalance(
    options: { signal?: AbortSignal } = {},
  ): Promise<CoinBalanceResponse> {
    return this.http.request<CoinBalanceResponse>("GET", "/v1/coin/balance", {
      signal: options.signal,
    });
  }

  /**
   * Coin auto-payment settings (raw response; the reference types this `unknown`).
   *
   * `GET /v1/coin/auto-payment/settings`
   *
   * @see api.ts:getCoinAutoPaymentSettings
   */
  async getAutoPaymentSettings(
    options: { signal?: AbortSignal } = {},
  ): Promise<unknown> {
    return this.http.request<unknown>(
      "GET",
      "/v1/coin/auto-payment/settings",
      { signal: options.signal },
    );
  }

  /**
   * Creator statistics for the current user.
   *
   * `GET /v1/creators/me/stats`
   *
   * @see api.ts:getCreatorStats
   */
  async getCreatorStats(
    options: { signal?: AbortSignal } = {},
  ): Promise<CreatorStatsResponse> {
    return this.http.request<CreatorStatsResponse>(
      "GET",
      "/v1/creators/me/stats",
      { signal: options.signal },
    );
  }

  /**
   * Zeta-pass subscription state.
   *
   * `GET /v1/zeta-pass/subscription`
   *
   * @see api.ts:getZetaPassSubscription
   */
  async getSubscription(
    options: { signal?: AbortSignal } = {},
  ): Promise<SubscriptionResponse> {
    return this.http.request<SubscriptionResponse>(
      "GET",
      "/v1/zeta-pass/subscription",
      { signal: options.signal },
    );
  }

  /**
   * Zeta-pass promotion eligibility.
   *
   * `GET /v1/zeta-pass/promotion/eligibility`
   *
   * @see api.ts:getZetaPassPromotionEligibility
   */
  async getPromotionEligibility(
    options: { signal?: AbortSignal } = {},
  ): Promise<PromotionEligibilityResponse> {
    return this.http.request<PromotionEligibilityResponse>(
      "GET",
      "/v1/zeta-pass/promotion/eligibility",
      { signal: options.signal },
    );
  }

  /**
   * Zeta-pass pro-conversion status.
   *
   * `GET /v1/zeta-pass/pro-conversion/status`
   *
   * @see api.ts:getZetaPassProConversionStatus
   */
  async getProConversionStatus(
    options: { signal?: AbortSignal } = {},
  ): Promise<ProConversionStatusResponse> {
    return this.http.request<ProConversionStatusResponse>(
      "GET",
      "/v1/zeta-pass/pro-conversion/status",
      { signal: options.signal },
    );
  }

  /**
   * Timestamp of the latest notification.
   *
   * `GET /v1/notifications/latest-updated-at`
   *
   * @see api.ts:getLatestNotificationTime
   */
  async getLatestNotificationTime(
    options: { signal?: AbortSignal } = {},
  ): Promise<NotificationTimeResponse> {
    return this.http.request<NotificationTimeResponse>(
      "GET",
      "/v1/notifications/latest-updated-at",
      { signal: options.signal },
    );
  }

  /**
   * App-push setting for one notification type (raw response).
   *
   * `GET /v1/app-push/settings/{type}`
   *
   * @see api.ts:getAppPushSetting
   */
  async getAppPushSetting(
    type = "CREATOR_NEW_PLOT",
    options: { signal?: AbortSignal } = {},
  ): Promise<unknown> {
    return this.http.request<unknown>(
      "GET",
      path`/v1/app-push/settings/${type}`,
      { signal: options.signal },
    );
  }

  /**
   * Products available in the Zeta store.
   *
   * `GET /v1/open-stores/ZETA_STORE/products?productType=<type>`
   *
   * @see api.ts:getStoreProducts
   */
  async getStoreProducts(
    productType: string,
    options: { signal?: AbortSignal } = {},
  ): Promise<StoreProductsResponse> {
    return this.http.request<StoreProductsResponse>(
      "GET",
      "/v1/open-stores/ZETA_STORE/products",
      { query: { productType }, signal: options.signal },
    );
  }

  /**
   * Coins, creator stats, zeta-pass state, notifications and chat profiles in one
   * call. Each failing endpoint becomes `null` (composite, no own endpoint).
   *
   * @see api.ts:getSessionOverview
   */
  async getSessionOverview(
    options: { signal?: AbortSignal } = {},
  ): Promise<SessionOverview> {
    const settled = await Promise.allSettled([
      this.getCoinBalance(options),
      this.getCreatorStats(options),
      this.getSubscription(options),
      this.getPromotionEligibility(options),
      this.getLatestNotificationTime(options),
      this.fetchChatProfiles(options),
    ]);

    return {
      coin: valueOrNull(settled[0]),
      creatorStats: valueOrNull(settled[1]),
      subscription: valueOrNull(settled[2]),
      promotion: valueOrNull(settled[3]),
      notifications: valueOrNull(settled[4]),
      profiles: valueOrNull(settled[5]),
    };
  }

  /** The `limit=20` profile page used by {@link getSessionOverview}. */
  private fetchChatProfiles(options: {
    signal?: AbortSignal;
  }): Promise<UserChatProfilesResponse> {
    return this.http.request<UserChatProfilesResponse>(
      "GET",
      "/v1/user-chat-profiles",
      { query: { limit: 20 }, signal: options.signal },
    );
  }
}
