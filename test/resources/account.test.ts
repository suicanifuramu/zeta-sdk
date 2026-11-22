import { describe, expect, it } from "vitest";
import { AccountResource } from "../../src/resources/account.js";
import { TEST_BASE_URL, createTestHttp } from "../helpers/client.js";
import { makeAccessToken } from "../helpers/jwt.js";
import { createMockFetch } from "../helpers/mock-fetch.js";

const TOKEN = makeAccessToken(60 * 60 * 1000);

function setup(body: unknown) {
  const mock = createMockFetch([{ body: JSON.stringify(body) }]);
  const { http } = createTestHttp({ mock, accessToken: TOKEN });
  return { mock, account: new AccountResource(http), http };
}

function expectRequest(
  mock: ReturnType<typeof createMockFetch>,
  index: number,
  url: string,
): void {
  const call = mock.calls[index]!;
  expect(call.method).toBe("GET");
  expect(call.url).toBe(`${TEST_BASE_URL}${url}`);
  expect(call.body).toBeNull();
  expect(call.headers.Authorization).toBe(`Bearer ${TOKEN}`);
}

describe("AccountResource", () => {
  it("getMe requests the current profile", async () => {
    const profile = { id: "user-1", name: "Tester", gender: "FEMALE" };
    const { mock, account } = setup(profile);

    await expect(account.getMe()).resolves.toEqual(profile);
    expectRequest(mock, 0, "/v1/users/me");
  });

  it("getMe stores the uppercased gender on the client", async () => {
    const profile = { id: "user-1", name: "Tester", gender: " female " };
    const { account, http } = setup(profile);

    await account.getMe();

    expect(http.state.gender).toBe("FEMALE");
    expect(http.tokens.getState().gender).toBe("FEMALE");
  });

  it("getCoinBalance returns the balance", async () => {
    const balance = { balance: 120, freeBalance: 20, paidBalance: 100 };
    const { mock, account } = setup(balance);

    await expect(account.getCoinBalance()).resolves.toEqual(balance);
    expectRequest(mock, 0, "/v1/coin/balance");
  });

  it("getAutoPaymentSettings returns the raw body", async () => {
    const settings = { enabled: true, threshold: 100 };
    const { mock, account } = setup(settings);

    await expect(account.getAutoPaymentSettings()).resolves.toEqual(settings);
    expectRequest(mock, 0, "/v1/coin/auto-payment/settings");
  });

  it("getCreatorStats returns the stats", async () => {
    const stats = {
      followingCount: 3,
      followerCount: 45,
      plotCount: 7,
      totalInteractions: 1234,
    };
    const { mock, account } = setup(stats);

    await expect(account.getCreatorStats()).resolves.toEqual(stats);
    expectRequest(mock, 0, "/v1/creators/me/stats");
  });

  it("getSubscription returns the subscription", async () => {
    const subscription = { type: "PRO", status: "ACTIVE", autoRenew: true };
    const { mock, account } = setup(subscription);

    await expect(account.getSubscription()).resolves.toEqual(subscription);
    expectRequest(mock, 0, "/v1/zeta-pass/subscription");
  });

  it("getPromotionEligibility returns the eligibility", async () => {
    const promotion = { eligible: false, reason: "already_promoted" };
    const { mock, account } = setup(promotion);

    await expect(account.getPromotionEligibility()).resolves.toEqual(promotion);
    expectRequest(mock, 0, "/v1/zeta-pass/promotion/eligibility");
  });

  it("getProConversionStatus returns the status", async () => {
    const status = { status: "IN_PROGRESS", progress: 40 };
    const { mock, account } = setup(status);

    await expect(account.getProConversionStatus()).resolves.toEqual(status);
    expectRequest(mock, 0, "/v1/zeta-pass/pro-conversion/status");
  });

  it("getLatestNotificationTime returns the timestamp", async () => {
    const time = { latestUpdatedAt: "2026-01-02T03:04:05.000Z" };
    const { mock, account } = setup(time);

    await expect(account.getLatestNotificationTime()).resolves.toEqual(time);
    expectRequest(mock, 0, "/v1/notifications/latest-updated-at");
  });

  it("getAppPushSetting defaults to CREATOR_NEW_PLOT", async () => {
    const setting = { enabled: true };
    const { mock, account } = setup(setting);

    await expect(account.getAppPushSetting()).resolves.toEqual(setting);
    expectRequest(mock, 0, "/v1/app-push/settings/CREATOR_NEW_PLOT");
  });

  it("getAppPushSetting URL-encodes the type", async () => {
    const { mock, account } = setup({ enabled: false });

    await account.getAppPushSetting("NEW PLOT");

    expectRequest(mock, 0, "/v1/app-push/settings/NEW%20PLOT");
  });

  it("getStoreProducts sends productType as a query parameter", async () => {
    const products = { products: [{ id: "p1", name: "Coins", price: 5, currency: "JPY" }] };
    const { mock, account } = setup(products);

    await expect(account.getStoreProducts("COIN")).resolves.toEqual(products);
    expectRequest(
      mock,
      0,
      "/v1/open-stores/ZETA_STORE/products?productType=COIN",
    );
  });

  it("getSessionOverview aggregates six calls", async () => {
    const coin = { balance: 10 };
    const stats = { followingCount: 1, followerCount: 2, plotCount: 3 };
    const subscription = { type: "FREE", status: "NONE" };
    const promotion = { eligible: true };
    const notifications = { latestUpdatedAt: "2026-05-06T00:00:00.000Z" };
    const profiles = { userChatProfiles: [{ id: "cp1", name: "Me" }] };
    const mock = createMockFetch(
      [coin, stats, subscription, promotion, notifications, profiles].map(
        (body) => ({ body: JSON.stringify(body) }),
      ),
    );
    const { http } = createTestHttp({ mock, accessToken: TOKEN });

    const overview = await new AccountResource(http).getSessionOverview();

    expect(overview).toEqual({
      coin,
      creatorStats: stats,
      subscription,
      promotion,
      notifications,
      profiles,
    });
    expectRequest(mock, 0, "/v1/coin/balance");
    expectRequest(mock, 1, "/v1/creators/me/stats");
    expectRequest(mock, 2, "/v1/zeta-pass/subscription");
    expectRequest(mock, 3, "/v1/zeta-pass/promotion/eligibility");
    expectRequest(mock, 4, "/v1/notifications/latest-updated-at");
    expectRequest(mock, 5, "/v1/user-chat-profiles?limit=20");
    expect(mock.remaining).toBe(0);
  });

  it("getSessionOverview maps failed calls to null", async () => {
    const mock = createMockFetch([
      { body: JSON.stringify({ balance: 1 }) },
      { body: JSON.stringify({ followingCount: 1, followerCount: 2, plotCount: 3 }) },
      { status: 500, body: "boom" },
      { body: JSON.stringify({ eligible: true }) },
      { body: JSON.stringify({ latestUpdatedAt: "2026-05-06T00:00:00.000Z" }) },
      { body: JSON.stringify({ userChatProfiles: [] }) },
    ]);
    const { http } = createTestHttp({ mock, accessToken: TOKEN });

    const overview = await new AccountResource(http).getSessionOverview();

    expect(overview.coin).toEqual({ balance: 1 });
    expect(overview.subscription).toBeNull();
    expect(overview.promotion).toEqual({ eligible: true });
    expect(mock.calls).toHaveLength(6);
  });
});
